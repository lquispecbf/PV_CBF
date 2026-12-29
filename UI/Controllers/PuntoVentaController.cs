using BE.PuntoVenta;
using BE.Seguridad;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json;
using System.Text;
using UI.Filters;
using UI.Services;

namespace UI.Controllers
{
    [RequiereSesion]
    public class PuntoVentaController : Controller
    {
        private readonly IPuntoVentaApiClient _apiClient;
        private readonly ILogger<PuntoVentaController> _logger;

        public PuntoVentaController(
            IPuntoVentaApiClient apiClient,
            ILogger<PuntoVentaController> logger)
        {
            _apiClient = apiClient;
            _logger = logger;
        }

        private bool EsUsuarioMantenerSesion()
        {
            return HttpContext.Session.GetString("SESSION_MANTENER_SESION") == "1";
        }

        private bool EsUsuarioAutorizadoAnularEnviadoWms()
        {
            return HttpContext.Session.GetString("SESSION_PUEDE_ANULAR_WMS") == "1";
        }

        private string? ObtenerRolCondicionPagoUsuario()
        {
            var rol = HttpContext.Session.GetString("SESSION_ROL_CONDICION_PAGO")?.Trim();
            return string.IsNullOrEmpty(rol) ? null : rol;
        }

        #region Helpers Proxy a la API
        private async Task<IActionResult> ProxyGetAsync(string relativeUrl)
        {
            try
            {
                var response = await _apiClient.GetAsync(relativeUrl);
                var content = await response.Content.ReadAsStringAsync();
                return new ContentResult
                {
                    Content = content,
                    ContentType = "application/json; charset=utf-8",
                    StatusCode = (int)response.StatusCode
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error en proxy GET {Url}", relativeUrl);
                return StatusCode(500, new { error = "No se pudo comunicar con el servicio central. Intente nuevamente en unos momentos." });
            }
        }

        private async Task<IActionResult> ProxyPostAsync(string relativeUrl, object? body = null)
        {
            try
            {
                var response = await _apiClient.PostAsync(relativeUrl, body);
                var content = await response.Content.ReadAsStringAsync();
                return new ContentResult
                {
                    Content = content,
                    ContentType = "application/json; charset=utf-8",
                    StatusCode = (int)response.StatusCode
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error en proxy POST {Url}", relativeUrl);
                return StatusCode(500, new { error = "No se pudo comunicar con el servicio central. Intente nuevamente en unos momentos." });
            }
        }

        private async Task<IActionResult> ProxyFilePostAsync(string relativeUrl, object? body = null)
        {
            try
            {
                var response = await _apiClient.PostAsync(relativeUrl, body);
                if (!response.IsSuccessStatusCode)
                {
                    var err = await response.Content.ReadAsStringAsync();
                    return StatusCode((int)response.StatusCode, JsonConvert.DeserializeObject(err));
                }

                var bytes = await response.Content.ReadAsByteArrayAsync();
                var contentType = response.Content.Headers.ContentType?.ToString() ?? "application/octet-stream";
                var fileName = response.Content.Headers.ContentDisposition?.FileNameStar 
                               ?? response.Content.Headers.ContentDisposition?.FileName 
                               ?? "archivo.xlsx";

                return File(bytes, contentType, fileName.Trim('"'));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error en proxy File POST {Url}", relativeUrl);
                return StatusCode(500, new { error = "No se pudo generar el archivo. Intente nuevamente en unos momentos." });
            }
        }

        private async Task<IActionResult> ProxyFileGetAsync(string relativeUrl, string? fallbackFileName = null)
        {
            try
            {
                var response = await _apiClient.GetAsync(relativeUrl);
                if (!response.IsSuccessStatusCode)
                {
                    var err = await response.Content.ReadAsStringAsync();
                    _logger.LogError("Error en API al generar archivo {Url}: {Error}", relativeUrl, err);
                    try
                    {
                        return StatusCode((int)response.StatusCode, JsonConvert.DeserializeObject(err));
                    }
                    catch
                    {
                        return StatusCode((int)response.StatusCode, new { error = err });
                    }
                }

                var bytes = await response.Content.ReadAsByteArrayAsync();
                var contentType = response.Content.Headers.ContentType?.MediaType ?? "application/pdf";

                string? fileName = response.Content.Headers.ContentDisposition?.FileNameStar 
                                   ?? response.Content.Headers.ContentDisposition?.FileName;

                if (string.IsNullOrWhiteSpace(fileName))
                {
                    if (response.Headers.TryGetValues("Content-Disposition", out var values))
                    {
                        var raw = string.Join("; ", values);
                        var match = System.Text.RegularExpressions.Regex.Match(raw, @"filename\*?=['""]?([^'"";]+)['""]?", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                        if (match.Success)
                        {
                            fileName = match.Groups[1].Value.Trim();
                        }
                    }
                }

                if (string.IsNullOrWhiteSpace(fileName))
                {
                    fileName = !string.IsNullOrWhiteSpace(fallbackFileName) ? fallbackFileName : "reporte.pdf";
                }

                fileName = fileName.Trim('\"');

                Response.Headers["Content-Disposition"] = $"inline; filename=\"{fileName}\"";
                Response.Headers["Access-Control-Expose-Headers"] = "Content-Disposition";

                return File(bytes, contentType);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error en proxy File GET {Url}", relativeUrl);
                return StatusCode(500, new { error = "No se pudo generar el reporte. Intente nuevamente en unos momentos." });
            }
        }
        #endregion

        [HttpGet]
        public async Task<IActionResult> KeepAlive()
        {
            var idUsuario = HttpContext.Session.GetString("SESSION_ID_USUARIO");
            if (string.IsNullOrEmpty(idUsuario))
            {
                return Unauthorized();
            }

            if (EsUsuarioMantenerSesion())
            {
                HttpContext.Session.SetString("SESSION_LAST_KEEPALIVE", DateTime.UtcNow.Ticks.ToString());

                // Verificar si el token está próximo a expirar (menos de 60 minutos restantes)
                bool debeRenovar = false;
                var expStr = HttpContext.Session.GetString("SESSION_TOKEN_EXPIRATION");
                if (!string.IsNullOrWhiteSpace(expStr) && DateTime.TryParse(expStr, out DateTime expirationTime))
                {
                    if (expirationTime <= DateTime.UtcNow.AddMinutes(60))
                    {
                        debeRenovar = true;
                    }
                }
                else
                {
                    var token = HttpContext.Session.GetString("SESSION_JWT_TOKEN");
                    if (!string.IsNullOrWhiteSpace(token))
                    {
                        try
                        {
                            var parts = token.Split('.');
                            if (parts.Length >= 2)
                            {
                                string payloadBase64 = parts[1];
                                payloadBase64 = payloadBase64.PadRight(payloadBase64.Length + (4 - payloadBase64.Length % 4) % 4, '=')
                                                             .Replace('_', '/').Replace('-', '+');
                                var jsonPayload = System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(payloadBase64));
                                var tokenData = Newtonsoft.Json.Linq.JObject.Parse(jsonPayload);
                                if (tokenData["exp"] != null)
                                {
                                    long expSeconds = tokenData.Value<long>("exp");
                                    var expirationTimeUtc = DateTimeOffset.FromUnixTimeSeconds(expSeconds).UtcDateTime;
                                    if (expirationTimeUtc <= DateTime.UtcNow.AddMinutes(60))
                                    {
                                        debeRenovar = true;
                                    }
                                }
                            }
                        }
                        catch
                        {
                            debeRenovar = true;
                        }
                    }
                }

                bool tokenRenovado = false;
                if (debeRenovar)
                {
                    tokenRenovado = await _apiClient.RenovarTokenSesionAsync();
                }

                return Ok(new { success = true, keepAlive = true, tokenRenovado });
            }

            return Ok(new { success = true, keepAlive = false });
        }

        private async Task<PermisosPuntoVentaDTO> ObtenerPermisosPvActualesAsync()
        {
            try
            {
                var response = await _apiClient.GetAsync("api/Auth/mis-permisos-pv");
                if (response.IsSuccessStatusCode)
                {
                    var content = await response.Content.ReadAsStringAsync();
                    var permisosActualizados = JsonConvert.DeserializeObject<PermisosPuntoVentaDTO>(content);
                    if (permisosActualizados != null)
                    {
                        HttpContext.Session.SetString("SESSION_PERMISOS_PV_JSON", JsonConvert.SerializeObject(permisosActualizados));
                        HttpContext.Session.SetString("SESSION_ROL_PV", permisosActualizados.CodigoRolPv ?? "");
                        HttpContext.Session.SetString("SESSION_ES_ADMIN_PV", permisosActualizados.EsAdministrador ? "1" : "0");
                        return permisosActualizados;
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "No se pudo sincronizar permisos en tiempo real desde la API, usando respaldo de sesión.");
            }

            return ObtenerPermisosPvSession();
        }

        private PermisosPuntoVentaDTO ObtenerPermisosPvSession()
        {
            var permisosJson = HttpContext.Session.GetString("SESSION_PERMISOS_PV_JSON");
            PermisosPuntoVentaDTO? permisosPv = null;
            if (!string.IsNullOrWhiteSpace(permisosJson))
            {
                try
                {
                    permisosPv = JsonConvert.DeserializeObject<PermisosPuntoVentaDTO>(permisosJson);
                }
                catch { }
            }

            if (permisosPv == null)
            {
                var accionesDefault = new List<string>
                {
                    AccionesPvConstantes.VentaVer,
                    AccionesPvConstantes.VentaCrear,
                    AccionesPvConstantes.VentaGuardarBorrador,
                    AccionesPvConstantes.VentaAnular,
                    AccionesPvConstantes.VentaEnviarWms,
                    AccionesPvConstantes.VentaReabrir,
                    AccionesPvConstantes.VentaImprimir,
                    AccionesPvConstantes.VentaExportarExcel,
                    AccionesPvConstantes.ClienteBloqueadoVer,
                    AccionesPvConstantes.ClienteBloqueadoGestionar,
                    AccionesPvConstantes.ArticuloFraccionadoVer,
                    AccionesPvConstantes.ArticuloFraccionadoGestionar,
                    AccionesPvConstantes.StockAlmacenVer,
                    AccionesPvConstantes.StockAlmacenExportar
                };
                if (!string.IsNullOrEmpty(ObtenerRolCondicionPagoUsuario()))
                {
                    accionesDefault.Add(AccionesPvConstantes.VentaModificarCondPago);
                }
                if (EsUsuarioAutorizadoAnularEnviadoWms())
                {
                    accionesDefault.Add(AccionesPvConstantes.VentaAnularEnviadoWms);
                }
                if (EsUsuarioMantenerSesion())
                {
                    accionesDefault.Add(AccionesPvConstantes.VentaMantenerSesion);
                }

                permisosPv = new PermisosPuntoVentaDTO
                {
                    CodigoRolPv = HttpContext.Session.GetString("SESSION_ROL_PV") ?? RolesPvConstantes.Vendedor,
                    Acciones = accionesDefault
                };
            }

            return permisosPv;
        }

        private void CargarViewBagPermisos(PermisosPuntoVentaDTO permisosPv)
        {
            ViewBag.PermisosPv = permisosPv;
            ViewBag.PermisosPvJson = JsonConvert.SerializeObject(permisosPv, new JsonSerializerSettings
            {
                ContractResolver = new Newtonsoft.Json.Serialization.CamelCasePropertyNamesContractResolver()
            });
            ViewBag.MantenerSesionPuntoVenta = permisosPv.MantenerSesion;
            ViewBag.PuedeAnularEnviadoWms = permisosPv.PuedeAnularEnviadoWms;
            ViewBag.PuedeModificarCondicionPago = permisosPv.PuedeModificarCondicionPago;
            ViewBag.PuedeActivarInactivarNc = permisosPv.PuedeActivarInactivarNc;
        }

        #region Vistas Razor
        [RequierePermisoVista]
        public async Task<IActionResult> Venta()
        {
            var permisosPv = await ObtenerPermisosPvActualesAsync();
            CargarViewBagPermisos(permisosPv);
            ViewBag.UsuarioSapCode = HttpContext.Session.GetInt32("SESSION_CODIGO_VENDEDOR_SAP") ?? 0;
            return View();
        }

        [RequierePermisoVista]
        public async Task<IActionResult> StockPorAlmacen()
        {
            var permisosPv = await ObtenerPermisosPvActualesAsync();
            CargarViewBagPermisos(permisosPv);
            return View();
        }

        [RequierePermisoVista]
        public async Task<IActionResult> ClienteBloqueado()
        {
            var permisosPv = await ObtenerPermisosPvActualesAsync();
            CargarViewBagPermisos(permisosPv);
            return View();
        }

        [RequierePermisoVista]
        public async Task<IActionResult> ArticuloFraccionado()
        {
            var permisosPv = await ObtenerPermisosPvActualesAsync();
            CargarViewBagPermisos(permisosPv);
            return View();
        }

        [RequierePermisoVista]
        public async Task<IActionResult> ProductoVentaContado()
        {
            var permisosPv = await ObtenerPermisosPvActualesAsync();
            CargarViewBagPermisos(permisosPv);
            return View();
        }
        #endregion


        #region Operaciones Punto de Venta (Proxy a la Web API con JWT)

        [RequierePermisoModulo("PuntoVenta:StockPorAlmacen")]
        [HttpPost]
        public async Task<IActionResult> Buscar_StockPorAlmacen([FromBody] StockPorAlmacenFiltroDTO filtro)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_StockPorAlmacen", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:StockPorAlmacen")]
        [HttpPost]
        public async Task<IActionResult> ExportarExcel_StockPorAlmacen([FromBody] StockPorAlmacenFiltroDTO filtro)
        {
            return await ProxyFilePostAsync("api/PuntoVenta/ExportarExcel_StockPorAlmacen", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_Cliente(string criterioBusqueda)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_Cliente?criterioBusqueda={Uri.EscapeDataString(criterioBusqueda ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_ListaPrecios(string? nombreBusqueda)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_ListaPrecios?nombreBusqueda={Uri.EscapeDataString(nombreBusqueda ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_Vendedores()
        {
            return await ProxyGetAsync("api/PuntoVenta/Buscar_Vendedores");
        }

        [RequierePermisoModulo("PuntoVenta:Venta", "PuntoVenta:StockPorAlmacen")]
        public async Task<IActionResult> Buscar_Almacenes(string? nombreBusqueda)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_Almacenes?nombreBusqueda={Uri.EscapeDataString(nombreBusqueda ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_DireccionesCliente(string codigoCliente)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_DireccionesCliente?codigoCliente={Uri.EscapeDataString(codigoCliente ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_TiposEmbalaje()
        {
            return await ProxyGetAsync("api/PuntoVenta/Buscar_TiposEmbalaje");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_LugaresEntrega()
        {
            return await ProxyGetAsync("api/PuntoVenta/Buscar_LugaresEntrega");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_HorasEntrega()
        {
            return await ProxyGetAsync("api/PuntoVenta/Buscar_HorasEntrega");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_ModosEnvio()
        {
            return await ProxyGetAsync("api/PuntoVenta/Buscar_ModosEnvio");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_FormasPago(string? condicionPago)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_FormasPago?condicionPago={Uri.EscapeDataString(condicionPago ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_TiposComprobante(string? nombreBusqueda)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_TiposComprobante?nombreBusqueda={Uri.EscapeDataString(nombreBusqueda ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_NotasCreditoCliente(string codigoCliente, int? docEntryPv = null, bool validarEnUso = true)
        {
            string url = $"api/PuntoVenta/Buscar_NotasCreditoCliente?codigoCliente={Uri.EscapeDataString(codigoCliente ?? "")}&validarEnUso={validarEnUso}";
            if (docEntryPv.HasValue && docEntryPv.Value > 0) url += $"&docEntryPv={docEntryPv.Value}";
            return await ProxyGetAsync(url);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_DesgloseCreditoCliente(string codigoCliente, int? docEntrySap = null)
        {
            string url = $"api/PuntoVenta/Buscar_DesgloseCreditoCliente?codigoCliente={Uri.EscapeDataString(codigoCliente ?? "")}";
            if (docEntrySap.HasValue) url += $"&docEntrySap={docEntrySap.Value}";
            return await ProxyGetAsync(url);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_ArticulosPorCodigo(string codigoArticulo, int codigoListaPrecio, string codigoAlmacen)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_ArticulosPorCodigo?codigoArticulo={Uri.EscapeDataString(codigoArticulo ?? "")}&codigoListaPrecio={codigoListaPrecio}&codigoAlmacen={Uri.EscapeDataString(codigoAlmacen ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_DetalleArticuloVenta(string codigoArticulo, int codigoListaPrecio, string codigoAlmacen, string? codigoCliente, int? codigoUmd)
        {
            string url = $"api/PuntoVenta/Buscar_DetalleArticuloVenta?codigoArticulo={Uri.EscapeDataString(codigoArticulo ?? "")}&codigoListaPrecio={codigoListaPrecio}&codigoAlmacen={Uri.EscapeDataString(codigoAlmacen ?? "")}&codigoCliente={Uri.EscapeDataString(codigoCliente ?? "")}";
            if (codigoUmd.HasValue) url += $"&codigoUmd={codigoUmd.Value}";
            return await ProxyGetAsync(url);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Buscar_DetalleArticulosVentaBatch([FromBody] ArticuloDetalleVentaBatchRequestDTO request)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_DetalleArticulosVentaBatch", request);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Calcular_PreciosBatch([FromBody] PreciosBatchRequestDTO request)
        {
            return await ProxyPostAsync("api/PuntoVenta/Calcular_PreciosBatch", request);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_ArticulosAutocomplete(string? textoBusqueda, int codigoListaPrecio, string codigoAlmacen)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_ArticulosAutocomplete?textoBusqueda={Uri.EscapeDataString(textoBusqueda ?? "")}&codigoListaPrecio={codigoListaPrecio}&codigoAlmacen={Uri.EscapeDataString(codigoAlmacen ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_ArticulosDescripcion(string? textoBusqueda, int codigoListaPrecio, string codigoAlmacen)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_ArticulosDescripcion?textoBusqueda={Uri.EscapeDataString(textoBusqueda ?? "")}&codigoListaPrecio={codigoListaPrecio}&codigoAlmacen={Uri.EscapeDataString(codigoAlmacen ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_UmdArticulo(string codigoArticulo)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_UmdArticulo?codigoArticulo={Uri.EscapeDataString(codigoArticulo ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_PromoArticulo(string codigoArticulo, string codigoCliente, int codigoListaPrecio, int codigoUmd)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_PromoArticulo?codigoArticulo={Uri.EscapeDataString(codigoArticulo ?? "")}&codigoCliente={Uri.EscapeDataString(codigoCliente ?? "")}&codigoListaPrecio={codigoListaPrecio}&codigoUmd={codigoUmd}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        public async Task<IActionResult> Buscar_LotesArticulo(string codigoArticulo, string codigoAlmacen)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_LotesArticulo?codigoArticulo={Uri.EscapeDataString(codigoArticulo ?? "")}&codigoAlmacen={Uri.EscapeDataString(codigoAlmacen ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Buscar_LotesArticulosBatch([FromBody] LotesBatchRequestDTO request)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_LotesArticulosBatch", request);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> Buscar_ArticulosAvanzado(
            string? descripcion,
            string? codigo,
            string? laboratorio,
            string? principioActivo,
            string? titularRs,
            int codigoListaPrecio,
            string codigoAlmacen)
        {
            var sb = new StringBuilder("api/PuntoVenta/Buscar_ArticulosAvanzado?");
            sb.Append($"descripcion={Uri.EscapeDataString(descripcion ?? "")}");
            sb.Append($"&codigo={Uri.EscapeDataString(codigo ?? "")}");
            sb.Append($"&laboratorio={Uri.EscapeDataString(laboratorio ?? "")}");
            sb.Append($"&principioActivo={Uri.EscapeDataString(principioActivo ?? "")}");
            sb.Append($"&titularRs={Uri.EscapeDataString(titularRs ?? "")}");
            sb.Append($"&codigoListaPrecio={codigoListaPrecio}");
            sb.Append($"&codigoAlmacen={Uri.EscapeDataString(codigoAlmacen ?? "")}");

            return await ProxyGetAsync(sb.ToString());
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> Buscar_TitularesRs()
        {
            return await ProxyGetAsync("api/PuntoVenta/Buscar_TitularesRs");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Guardar_Venta([FromBody] VentaGuardarRequestDTO request)
        {
            var esBorrador = string.Equals(request?.DOCSTATUS?.Trim(), "E", StringComparison.OrdinalIgnoreCase);
            var tieneArticuloSap = request?.DETALLE != null && request.DETALLE.Any(d => !d.ES_MERCH && (esBorrador ? !string.IsNullOrWhiteSpace(d.ITEMCODE) : d.QUANTITY > 0));

            if (!tieneArticuloSap)
            {
                return BadRequest(new
                {
                    error = "La venta debe incluir al menos un artículo de SAP. No está permitido registrar una orden únicamente con artículos de Merchandising."
                });
            }

            bool esLugarCentro = string.Equals(request?.DELIVERY_POINT?.Trim(), "CENTRO", StringComparison.OrdinalIgnoreCase);
            if (!esLugarCentro && string.IsNullOrWhiteSpace(request?.SEND_PHONE))
            {
                return BadRequest(new
                {
                    error = "Debe ingresar el teléfono en la pestaña Logística."
                });
            }

            return await ProxyPostAsync("api/PuntoVenta/Guardar_Venta", request);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> ExportarExcel_Ventas([FromBody] VentaBusquedaFiltroDTO filtro)
        {
            return await ProxyFilePostAsync("api/PuntoVenta/ExportarExcel_Ventas", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Buscar_Ventas([FromBody] VentaBusquedaFiltroDTO filtro)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_Ventas", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Buscar_LogImportador([FromBody] CargarVentaRequestDTO data)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_LogImportador", data);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Cargar_Venta([FromBody] CargarVentaRequestDTO data)
        {
            return await ProxyPostAsync("api/PuntoVenta/Cargar_Venta", data);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Ver_Venta([FromBody] CargarVentaRequestDTO data)
        {
            return await ProxyPostAsync("api/PuntoVenta/Ver_Venta", data);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> Obtener_ImagenArticulo(string codigoArticulo)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Obtener_ImagenArticulo?codigoArticulo={Uri.EscapeDataString(codigoArticulo ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> Ver_ImagenArticulo(string codigoArticulo)
        {
            try
            {
                var response = await _apiClient.GetAsync($"api/PuntoVenta/Ver_ImagenArticulo?codigoArticulo={Uri.EscapeDataString(codigoArticulo ?? "")}");
                if (!response.IsSuccessStatusCode)
                {
                    return NotFound();
                }

                var stream = await response.Content.ReadAsStreamAsync();
                var contentType = response.Content.Headers.ContentType?.ToString() ?? "image/jpeg";
                return File(stream, contentType);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error al transmitir imagen del artículo {Codigo}", codigoArticulo);
                return NotFound();
            }
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Anular_Venta([FromBody] CargarVentaRequestDTO data)
        {
            return await ProxyPostAsync("api/PuntoVenta/Anular_Venta", data);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Reabrir_Venta([FromBody] ReabrirVentaRequestDTO data)
        {
            return await ProxyPostAsync("api/PuntoVenta/Reabrir_Venta", data);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> Trasladar_Venta([FromBody] CargarVentaRequestDTO data)
        {
            return await ProxyPostAsync("api/PuntoVenta/Trasladar_Venta", data);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> EnviarWMS_Venta([FromBody] CargarVentaRequestDTO data)
        {
            return await ProxyPostAsync("api/PuntoVenta/EnviarWMS_Venta", data);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost, HttpGet]
        [IgnoreAntiforgeryToken]
        public async Task<IActionResult> Imprimir_Venta(VentaReporteParamDTO dto)
        {
            var docNum = !string.IsNullOrWhiteSpace(dto.NroSap) ? dto.NroSap.Trim() : (dto.DocEntrySap > 0 ? dto.DocEntrySap.ToString() : dto.DocEntry.ToString());
            string fallback = $"Impreso_{docNum}.pdf";
            string url = $"api/PuntoVenta/Imprimir_Venta?DocEntry={dto.DocEntry}&DocEntrySap={dto.DocEntrySap}&DocEntryOwtr={dto.DocEntryOwtr}&Whs={Uri.EscapeDataString(dto.Whs ?? "")}&NroSap={Uri.EscapeDataString(dto.NroSap ?? "")}";
            return await ProxyFileGetAsync(url, fallback);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost, HttpGet]
        [IgnoreAntiforgeryToken]
        public async Task<IActionResult> Ticket_Venta(VentaReporteParamDTO dto)
        {
            var docNum = !string.IsNullOrWhiteSpace(dto.NroSap) ? dto.NroSap.Trim() : (dto.DocEntrySap > 0 ? dto.DocEntrySap.ToString() : dto.DocEntry.ToString());
            string fallback = $"Ticket_{docNum}.pdf";
            string url = $"api/PuntoVenta/Ticket_Venta?DocEntry={dto.DocEntry}&DocEntrySap={dto.DocEntrySap}&DocEntryOwtr={dto.DocEntryOwtr}&Whs={Uri.EscapeDataString(dto.Whs ?? "")}&NroSap={Uri.EscapeDataString(dto.NroSap ?? "")}";
            return await ProxyFileGetAsync(url, fallback);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost, HttpGet]
        [IgnoreAntiforgeryToken]
        public async Task<IActionResult> PreliminarSap_Venta(VentaReporteParamDTO dto)
        {
            var docNum = !string.IsNullOrWhiteSpace(dto.NroSap) ? dto.NroSap.Trim() : (dto.DocEntrySap > 0 ? dto.DocEntrySap.ToString() : dto.DocEntry.ToString());
            string fallback = $"PreliminarSap_{docNum}.pdf";
            string url = $"api/PuntoVenta/PreliminarSap_Venta?DocEntry={dto.DocEntry}&DocEntrySap={dto.DocEntrySap}&DocEntryOwtr={dto.DocEntryOwtr}&Whs={Uri.EscapeDataString(dto.Whs ?? "")}&NroSap={Uri.EscapeDataString(dto.NroSap ?? "")}";
            return await ProxyFileGetAsync(url, fallback);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost, HttpGet]
        [IgnoreAntiforgeryToken]
        public async Task<IActionResult> PreliminarPv_Venta(VentaReporteParamDTO dto)
        {
            string fallback = $"PreliminarPv_{dto.DocEntry}.pdf";
            string url = $"api/PuntoVenta/PreliminarPv_Venta?DocEntry={dto.DocEntry}&DocEntrySap={dto.DocEntrySap}&DocEntryOwtr={dto.DocEntryOwtr}&Whs={Uri.EscapeDataString(dto.Whs ?? "")}&NroSap={Uri.EscapeDataString(dto.NroSap ?? "")}";
            return await ProxyFileGetAsync(url, fallback);
        }

        // ========== CLIENTES BLOQUEADOS ==========

        [RequierePermisoModulo("PuntoVenta:ClienteBloqueado")]
        [HttpPost]
        public async Task<IActionResult> Buscar_ClientesBloqueados([FromBody] ClienteBloqueadoFiltroDTO filtro)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_ClientesBloqueados", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:ClienteBloqueado")]
        [HttpPost]
        public async Task<IActionResult> Obtener_ClienteBloqueado([FromBody] ClienteBloqueadoIdDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Obtener_ClienteBloqueado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ClienteBloqueado")]
        [HttpPost]
        public async Task<IActionResult> Insertar_ClienteBloqueado([FromBody] ClienteBloqueadoGuardarDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Insertar_ClienteBloqueado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ClienteBloqueado")]
        [HttpPost]
        public async Task<IActionResult> Actualizar_ClienteBloqueado([FromBody] ClienteBloqueadoGuardarDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Actualizar_ClienteBloqueado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ClienteBloqueado")]
        [HttpPost]
        public async Task<IActionResult> Eliminar_ClienteBloqueado([FromBody] ClienteBloqueadoIdDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Eliminar_ClienteBloqueado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:Venta", "PuntoVenta:ClienteBloqueado")]
        [HttpGet]
        public async Task<IActionResult> Validar_ClienteBloqueado(string carcode)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Validar_ClienteBloqueado?carcode={Uri.EscapeDataString(carcode ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta", "PuntoVenta:ClienteBloqueado")]
        [HttpGet]
        public async Task<IActionResult> Buscar_ClienteSap(string? criterioBusqueda)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_ClienteSap?criterioBusqueda={Uri.EscapeDataString(criterioBusqueda ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:ClienteBloqueado")]
        [HttpPost]
        public async Task<IActionResult> Exportar_ClientesBloqueados([FromBody] ClienteBloqueadoFiltroDTO filtro)
        {
            return await ProxyFilePostAsync("api/PuntoVenta/Exportar_ClientesBloqueados", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:ClienteBloqueado")]
        [HttpPost]
        public async Task<IActionResult> Importar_ClientesBloqueados([FromBody] List<ClienteBloqueadoImportarDTO> registros)
        {
            return await ProxyPostAsync("api/PuntoVenta/Importar_ClientesBloqueados", registros);
        }

        // ========== ARTICULOS FRACCIONADOS ==========

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> Buscar_ArticulosFraccionados([FromBody] ArticuloFraccionadoFiltroDTO filtro)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_ArticulosFraccionados", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> Obtener_ArticuloFraccionado([FromBody] ArticuloFraccionadoIdDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Obtener_ArticuloFraccionado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> Insertar_ArticuloFraccionado([FromBody] ArticuloFraccionadoGuardarDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Insertar_ArticuloFraccionado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> Actualizar_ArticuloFraccionado([FromBody] ArticuloFraccionadoGuardarDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Actualizar_ArticuloFraccionado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> Eliminar_ArticuloFraccionado([FromBody] ArticuloFraccionadoIdDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Eliminar_ArticuloFraccionado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> EliminarTodos_ArticulosFraccionados()
        {
            return await ProxyPostAsync("api/PuntoVenta/EliminarTodos_ArticulosFraccionados");
        }

        [RequierePermisoModulo("PuntoVenta:Venta", "PuntoVenta:ArticuloFraccionado")]
        [HttpGet]
        public async Task<IActionResult> Validar_ArticuloFraccionado(string itemcode)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Validar_ArticuloFraccionado?itemcode={Uri.EscapeDataString(itemcode ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpGet]
        public async Task<IActionResult> Buscar_ArticuloSap(string? criterioBusqueda)
        {
            return await ProxyGetAsync($"api/PuntoVenta/Buscar_ArticuloSap?criterioBusqueda={Uri.EscapeDataString(criterioBusqueda ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> Exportar_ArticulosFraccionados([FromBody] ArticuloFraccionadoFiltroDTO filtro)
        {
            return await ProxyFilePostAsync("api/PuntoVenta/Exportar_ArticulosFraccionados", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:ArticuloFraccionado")]
        [HttpPost]
        public async Task<IActionResult> Importar_ArticulosFraccionados([FromBody] List<ArticuloFraccionadoImportarDTO> registros)
        {
            return await ProxyPostAsync("api/PuntoVenta/Importar_ArticulosFraccionados", registros);
        }

        // ========== MODIFICAR CONDICIÓN DE PAGO ==========

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> ObtenerDatosModificarCondicionPago(int docEntry, int docEntrySap)
        {
            return await ProxyGetAsync($"api/PuntoVenta/ObtenerDatosModificarCondicionPago?docEntry={docEntry}&docEntrySap={docEntrySap}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> ActualizarCondicionPago([FromBody] ActualizarCondicionPagoRequestDTO request)
        {
            return await ProxyPostAsync("api/PuntoVenta/ActualizarCondicionPago", request);
        }

        // ========== LISTA DE PRECIOS CLIENTE (EXCEL) ==========

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> ExportarListaPreciosCliente(
            [FromQuery] int priceList = 1,
            [FromQuery] string? nombreLista = null,
            [FromQuery] string? itemCode = null,
            [FromQuery] int incluirStockCero = 0)
        {
            var queryParams = new List<string> { $"priceList={priceList}", $"incluirStockCero={incluirStockCero}" };
            if (!string.IsNullOrWhiteSpace(nombreLista))
            {
                queryParams.Add($"nombreLista={Uri.EscapeDataString(nombreLista.Trim())}");
            }
            if (!string.IsNullOrWhiteSpace(itemCode))
            {
                queryParams.Add($"itemCode={Uri.EscapeDataString(itemCode.Trim())}");
            }
            var query = "?" + string.Join("&", queryParams);
            string sufijo = string.IsNullOrWhiteSpace(nombreLista) ? "CBF" : nombreLista.Trim();
            return await ProxyFileGetAsync($"api/PuntoVenta/ExportarListaPreciosCliente{query}", $"LISTA DE PRECIOS {sufijo} {DateTime.Now:dd-MM-yyyy}.xlsx");
        }

        // ========== CONSULTA OFICIAL DIGEMID ==========

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> ConsultarDigemid([FromQuery] string ruc)
        {
            return await ProxyGetAsync($"api/PuntoVenta/ConsultarDigemid?ruc={Uri.EscapeDataString(ruc ?? "")}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> ObtenerDigemidPorDocEntry([FromQuery] int docEntry)
        {
            return await ProxyGetAsync($"api/PuntoVenta/ObtenerDigemidPorDocEntry?docEntry={docEntry}");
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> RegularizarDigemid([FromBody] VentaDigemidRegularizarRequestDTO request)
        {
            return await ProxyPostAsync("api/PuntoVenta/RegularizarDigemid", request);
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> Ver_ImagenDigemid([FromQuery] string nombreArchivo)
        {
            try
            {
                var response = await _apiClient.GetAsync($"api/PuntoVenta/Ver_ImagenDigemid?nombreArchivo={Uri.EscapeDataString(nombreArchivo ?? "")}");
                if (!response.IsSuccessStatusCode)
                {
                    return NotFound();
                }

                var stream = await response.Content.ReadAsStreamAsync();
                var contentType = response.Content.Headers.ContentType?.ToString() ?? "image/png";
                return File(stream, contentType);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error al transmitir imagen DIGEMID {Archivo}", nombreArchivo);
                return NotFound();
            }
        }

        // ========== ACTIVAR / INACTIVAR NOTAS DE CRÉDITO ==========

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpGet]
        public async Task<IActionResult> ObtenerNotasCreditoOrden([FromQuery] int docEntry)
        {
            try
            {
                var response = await _apiClient.GetAsync($"api/PuntoVenta/ObtenerNotasCreditoOrden?docEntry={docEntry}");
                var content = await response.Content.ReadAsStringAsync();

                if (response.StatusCode == System.Net.HttpStatusCode.Forbidden)
                {
                    string mensajeError = "No cuenta con autorización para gestionar notas de crédito de esta orden de venta.";
                    try
                    {
                        var token = Newtonsoft.Json.Linq.JObject.Parse(content);
                        var err = token["error"]?.ToString() ?? token["Error"]?.ToString();
                        if (!string.IsNullOrWhiteSpace(err)) mensajeError = err;
                    }
                    catch { }

                    return Ok(new
                    {
                        success = false,
                        esAccesoDenegado = true,
                        statusCode = 403,
                        error = mensajeError
                    });
                }

                if (!response.IsSuccessStatusCode)
                {
                    string mensajeError = $"Error en servicio central (HTTP {(int)response.StatusCode})";
                    try
                    {
                        var token = Newtonsoft.Json.Linq.JObject.Parse(content);
                        var err = token["error"]?.ToString() ?? token["Error"]?.ToString() ?? token["message"]?.ToString();
                        if (!string.IsNullOrWhiteSpace(err)) mensajeError = err;
                    }
                    catch
                    {
                        if (!string.IsNullOrWhiteSpace(content) && content.Length < 200)
                            mensajeError = content;
                    }

                    return StatusCode((int)response.StatusCode, new { success = false, error = mensajeError });
                }

                return new ContentResult
                {
                    Content = content,
                    ContentType = "application/json; charset=utf-8",
                    StatusCode = (int)response.StatusCode
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error al consultar notas de crédito en API para docEntry {DocEntry}", docEntry);
                return StatusCode(500, new { success = false, error = $"No se pudo comunicar con el servicio central API: {ex.Message}" });
            }
        }

        [RequierePermisoModulo("PuntoVenta:Venta")]
        [HttpPost]
        public async Task<IActionResult> ActualizarEstadoNotasCredito([FromBody] ActualizarEstadoNcRequestDTO request)
        {
            try
            {
                var response = await _apiClient.PostAsync("api/PuntoVenta/ActualizarEstadoNotasCredito", request);
                var content = await response.Content.ReadAsStringAsync();

                if (response.StatusCode == System.Net.HttpStatusCode.Forbidden)
                {
                    string mensajeError = "No cuenta con autorización para actualizar notas de crédito de esta orden de venta.";
                    try
                    {
                        var token = Newtonsoft.Json.Linq.JObject.Parse(content);
                        var err = token["error"]?.ToString() ?? token["Error"]?.ToString();
                        if (!string.IsNullOrWhiteSpace(err)) mensajeError = err;
                    }
                    catch { }

                    return Ok(new
                    {
                        success = false,
                        esAccesoDenegado = true,
                        statusCode = 403,
                        error = mensajeError
                    });
                }

                if (!response.IsSuccessStatusCode)
                {
                    string mensajeError = $"Error al actualizar en servicio central (HTTP {(int)response.StatusCode})";
                    try
                    {
                        var token = Newtonsoft.Json.Linq.JObject.Parse(content);
                        var err = token["error"]?.ToString() ?? token["Error"]?.ToString() ?? token["message"]?.ToString();
                        if (!string.IsNullOrWhiteSpace(err)) mensajeError = err;
                    }
                    catch
                    {
                        if (!string.IsNullOrWhiteSpace(content) && content.Length < 200)
                            mensajeError = content;
                    }

                    return StatusCode((int)response.StatusCode, new { success = false, error = mensajeError });
                }

                return new ContentResult
                {
                    Content = content,
                    ContentType = "application/json; charset=utf-8",
                    StatusCode = (int)response.StatusCode
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error al actualizar notas de crédito en API para docEntry {DocEntry}", request?.DocEntry);
                return StatusCode(500, new { success = false, error = $"No se pudo comunicar con el servicio central API: {ex.Message}" });
            }
        }

        #region Merchandising PVD (Modal de Venta - Proxy)

        [HttpPost]
        public async Task<IActionResult> Buscar_ArticulosMerch([FromBody] MerchBusquedaFiltroDTO? filtro)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_ArticulosMerch", filtro);
        }

        #endregion

        #region Productos Ventas Contado (Proxy)

        [RequierePermisoModulo("PuntoVenta:ProductoVentaContado")]
        [HttpPost]
        public async Task<IActionResult> Buscar_ProductosVentaContado([FromBody] ProductoVentaContadoFiltroDTO filtro)
        {
            return await ProxyPostAsync("api/PuntoVenta/Buscar_ProductosVentaContado", filtro);
        }

        [RequierePermisoModulo("PuntoVenta:ProductoVentaContado")]
        [HttpPost]
        public async Task<IActionResult> Obtener_ProductoVentaContado([FromBody] ProductoVentaContadoIdDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Obtener_ProductoVentaContado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ProductoVentaContado")]
        [HttpPost]
        public async Task<IActionResult> Insertar_ProductoVentaContado([FromBody] ProductoVentaContadoGuardarDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Insertar_ProductoVentaContado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ProductoVentaContado")]
        [HttpPost]
        public async Task<IActionResult> Actualizar_ProductoVentaContado([FromBody] ProductoVentaContadoGuardarDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Actualizar_ProductoVentaContado", dto);
        }

        [RequierePermisoModulo("PuntoVenta:ProductoVentaContado")]
        [HttpPost]
        public async Task<IActionResult> Eliminar_ProductoVentaContado([FromBody] ProductoVentaContadoIdDTO dto)
        {
            return await ProxyPostAsync("api/PuntoVenta/Eliminar_ProductoVentaContado", dto);
        }

        #endregion

        #endregion
    }
}

