window.PV = window.PV || {};

PV.Validaciones = (function () {

    function inicializar() {
        $("#btnVentaGuardar").on("click", function (e) {
            e.preventDefault();
            $(this).blur();
            guardarVenta();
        });

        $("#btnVentaBorrador").on("click", function (e) {
            e.preventDefault();
            $(this).blur();
            guardarBorrador();
        });

        $("#btnVentaImportarArticulo").on("click", function (e) {
            e.preventDefault();
            abrirModalImportarExcel();
        });

        $("#fileImportarExcel").on("change", function () {
            procesarArchivoExcel(this);
        });

        $("#ddlImportarHoja").on("change", function () {
            cargarHojaExcel();
        });

        $("#btnCargarExcel").on("click", function () {
            importarArticulosExcel();
        });

        $("#btnVentaLimpiar").on("click", function () {
            $(this).blur();
            Swal.fire({
                title: "¿Limpiar formulario?",
                text: "Se iniciará una nueva venta en blanco (el borrador actual se conserva en la lista de borradores).",
                type: "question",
                showCancelButton: true,
                confirmButtonText: "Sí, limpiar",
                cancelButtonText: "Cancelar"
            }).then(function (result) {
                if (!result.value) return;
                limpiarFormulario(false);
                enfocarCliente();
                $("#btnBusquedaBuscar").trigger("click");
            });
        });

        $(document).on("change", "#ddlLogisticaLugarEntrega, #ddlFinancieroFormaPago", function () {
            validarCompatibilidadLugarEntregaYFormaPago(true);
        });
    }

    function validarCompatibilidadLugarEntregaYFormaPago(mostrarAlerta = true) {
        if (PV.Detalle && typeof PV.Detalle.isReadOnly === "function" && PV.Detalle.isReadOnly()) {
            return true; // En modo VER (Solo Lectura) se omite la validación
        }

        const lugarEntregaText = ($("#ddlLogisticaLugarEntrega option:selected").text() || "").trim().toUpperCase();
        const formaPagoText = ($("#ddlFinancieroFormaPago option:selected").text() || "").trim().toUpperCase();

        if (lugarEntregaText === "AGENCIA" && (formaPagoText.indexOf("CONTRA ENTREGA") !== -1 || formaPagoText.indexOf("CONTRAENTREGA") !== -1)) {
            if (mostrarAlerta) {
                Swal.fire({
                    title: "Incompatibilidad Comercial",
                    text: "Cuando el Lugar de Entrega es AGENCIA, no se permite la forma de pago CONTRA ENTREGA. Por favor seleccione otra condición de pago o cambie el lugar de entrega.",
                    icon: "warning",
                    type: "warning",
                    confirmButtonColor: "#1ab394",
                    confirmButtonText: "Entendido"
                });
            }
            return false;
        }

        return true;
    }

    function validarCabeceraVenta() {
        const errores = [];

        if (PV._clienteBloqueado) {
            errores.push("El cliente se encuentra bloqueado. Motivo: " + (PV._motivoBloqueo || ""));
            return errores;
        }

        if (!$("#txtClienteCodigo").val()) errores.push("Debe seleccionar un cliente.");
        if (!$("#txtClienteNombre").val()) errores.push("Debe ingresar el nombre del cliente.");
        if (!$("#txtClienteRuc").val()) errores.push("Debe ingresar el DNI/RUC del cliente.");
        if (!$("#ddlClienteListaPrecio").val()) errores.push("Debe seleccionar una lista de precios.");
        const valVendedor = ($("#ddlVentaVendedor").val() || "").toString().trim();
        const codVendedor = parseInt(valVendedor, 10);
        if (!valVendedor || isNaN(codVendedor) || codVendedor <= 0) errores.push("Debe seleccionar un vendedor.");
        if (!$("#ddlVentaAlmacen").val()) errores.push("Debe seleccionar un almacén.");
        const fechaAtencion = ($("#txtVentaFechaAtencion").val() || "").trim();
        const fechaEntrega = ($("#txtLogisticaFechaEntrega").val() || "").trim();

        if (!fechaAtencion) errores.push("Debe ingresar la fecha de atención.");
        if (!$("#ddlClienteDireccionEnvioId").val()) errores.push("Debe seleccionar una dirección de envío.");
        if (!$("#ddlClienteDireccionFacturaId").val()) errores.push("Debe seleccionar una dirección fiscal.");
        if (!$("#ddlLogisticaTipoEmbalaje").val()) errores.push("Debe seleccionar un tipo de embalaje.");
        if (!$("#ddlLogisticaLugarEntrega").val()) errores.push("Debe seleccionar un lugar de entrega.");
        if (!fechaEntrega) errores.push("Debe ingresar una fecha de entrega.");
        const horaEntregaVal = ($("#ddlLogisticaHoraEntrega").val() || "").trim();
        const horaEntregaTxt = ($("#ddlLogisticaHoraEntrega option:selected").text() || "").trim();
        const lugarEntregaHoraVal = ($("#ddlLogisticaLugarEntrega").val() || "").trim().toUpperCase();
        const lugarEntregaHoraTxt = ($("#ddlLogisticaLugarEntrega option:selected").text() || "").trim().toUpperCase();
        const esLugarRestringidoHora = ["AGENCIA", "CENTRO", "DOMICILIO"].includes(lugarEntregaHoraVal) || ["AGENCIA", "CENTRO", "DOMICILIO"].includes(lugarEntregaHoraTxt);

        if (!horaEntregaVal) {
            errores.push("Debe seleccionar una hora de entrega.");
        } else if ($("#ddlLogisticaHoraEntrega option:selected").is(":disabled")) {
            errores.push("La hora de entrega seleccionada ya no se encuentra disponible para la fecha seleccionada.");
        } else if (esLugarRestringidoHora) {
            const ahoraCheck = new Date();
            const hoyDdMm = String(ahoraCheck.getDate()).padStart(2, "0") + "/" + String(ahoraCheck.getMonth() + 1).padStart(2, "0") + "/" + ahoraCheck.getFullYear();
            const fechaEntCheck = ($("#txtLogisticaFechaEntrega").val() || "").trim();
            const esHora1Pm = /(^|\D)13(:|\b)/.test(horaEntregaVal) || /1\s*:\s*00\s*(p\.?\s*m\.?|pm)/i.test(horaEntregaTxt) || /1\s*:\s*00\s*(p\.?\s*m\.?|pm)/i.test(horaEntregaVal);
            if (fechaEntCheck === hoyDdMm && ahoraCheck.getHours() >= 12 && esHora1Pm) {
                errores.push("A partir de las 12:00 p.m. no se puede seleccionar el horario de entrega 1:00 p.m.");
            }
        }
        if (!$("#ddlLogisticaModoEnvio").val()) errores.push("Debe seleccionar un modo de envío.");

        if (fechaAtencion && fechaEntrega) {
            const parsearFecha = function (str) {
                if (!str) return null;
                if (str.indexOf("/") !== -1) {
                    const partes = str.split("/");
                    if (partes.length === 3) {
                        return new Date(parseInt(partes[2], 10), parseInt(partes[1], 10) - 1, parseInt(partes[0], 10));
                    }
                } else if (str.indexOf("-") !== -1) {
                    const partes = str.split("-");
                    if (partes.length === 3) {
                        return new Date(parseInt(partes[0], 10), parseInt(partes[1], 10) - 1, parseInt(partes[2], 10));
                    }
                }
                const d = new Date(str);
                return isNaN(d.getTime()) ? null : d;
            };

            const dAtencion = parsearFecha(fechaAtencion);
            const dEntrega = parsearFecha(fechaEntrega);

            if (dAtencion && dEntrega && dEntrega < dAtencion) {
                errores.push("La fecha de entrega no puede ser menor a la fecha de atención.");
            }
        }

        const lugarEntregaText = ($("#ddlLogisticaLugarEntrega option:selected").text() || "").trim().toUpperCase();
        const lugarEntregaVal = ($("#ddlLogisticaLugarEntrega").val() || "").trim().toUpperCase();
        const formaPagoText = ($("#ddlFinancieroFormaPago option:selected").text() || "").trim().toUpperCase();

        const esLugarEntregaCentro = (lugarEntregaVal === "CENTRO" || lugarEntregaText === "CENTRO");
        const telLogistica = ($("#txtLogisticaTelefono").val() || "").trim();
        if (!esLugarEntregaCentro && !telLogistica) {
            errores.push("Debe ingresar el teléfono en la pestaña Logística.");
        }

        if (lugarEntregaText === "AGENCIA") {
            if (!$("#txtLogisticaAgencia").val()) errores.push("Debe ingresar la agencia.");
            if (!$("#txtLogisticaRuc").val()) errores.push("Debe ingresar el DNI/RUC.");
            if (!$("#txtLogisticaContactoNombre").val()) errores.push("Debe ingresar el nombre de contacto.");
            if (!$("#txtLogisticaLugarEnvio").val()) errores.push("Debe ingresar el lugar de envío.");

            if (formaPagoText.indexOf("CONTRA ENTREGA") !== -1 || formaPagoText.indexOf("CONTRAENTREGA") !== -1) {
                errores.push("Incompatibilidad comercial: Cuando el Lugar de Entrega es AGENCIA, no se permite la forma de pago CONTRA ENTREGA.");
            }
        }

        if (!$("#ddlFinancieroFormaPago").val()) errores.push("Debe seleccionar una forma de pago.");
        if (!$("#ddlFinancieroTipoComprobante").val()) errores.push("Debe seleccionar un tipo de comprobante.");

        return errores;
    }

    function validarCreditoVenta() {
        const limite = parseFloat($("#txtVentaLimiteCredito").val()) || 0;
        const total = parseFloat($("#txtVentaNeto").val()) || 0;
        const formaPago = ($("#ddlFinancieroFormaPago option:selected").text() || "").toUpperCase();

        if (formaPago.indexOf("CREDITO") !== -1 && total > limite) {
            return "La orden no puede superar la línea de crédito del cliente.";
        }

        return "";
    }

    function validarDetalleLotes() {
        const errores = [];

        $("#tblVentaDetalle tbody tr").each(function () {
            const esMerch = !!($(this).data("esmerch") || $(this).attr("data-esmerch"));
            if (esMerch) return; // Las líneas de Merchandising se gestionan de forma desacoplada y no usan lotes SAP

            const codigo = $(this).find(".txtDetalleCodigo").val();
            if (!codigo) return;


            const descripcion = $(this).find(".txtDetalleDescripcion").val() || codigo;
            const cantidad = parseFloat(PV.Detalle.leerCantidadFila($(this)));

            if (!cantidad || cantidad <= 0) {
                errores.push(`El producto "${descripcion}" tiene cantidad 0.`);
                return;
            }

            const lotes = $(this).data("lotes");
            if (!lotes || !Array.isArray(lotes) || lotes.length === 0) {
                errores.push(`El producto "${descripcion}" no tiene lotes asignados.`);
                return;
            }

            const factor = parseFloat($(this).find(".ddlDetalleUmd :selected").data("factor")) || 1;
            const baseQty = cantidad * factor;
            const sumaLotes = lotes.reduce(function (s, l) { return s + (parseFloat(l.QUANTITY) || 0); }, 0);

            if (Math.abs(sumaLotes - baseQty) > 0.01) {
                errores.push(`El producto "${descripcion}" tiene ${sumaLotes} unidades en lotes, pero la cantidad es ${baseQty}.`);
            }

            if (PV.Detalle && typeof PV.Detalle.tieneUmdPzaHabilitada === "function" && PV.Detalle.tieneUmdPzaHabilitada($(this))) {
                const lotesDistintos = {};
                lotes.forEach(function (l) {
                    const key = String(l.SYSNUMBER || l.DISTNUMBER || "").trim();
                    if (key) lotesDistintos[key] = true;
                });
                if (Object.keys(lotesDistintos).length > 1) {
                    errores.push(`El producto "${descripcion}" tiene habilitada la UMD PZA y no permite asignar múltiples lotes. Debe asignar todo de un solo lote.`);
                }
            }
        });

        return errores;
    }

    function validarFraccionadoDetalle() {
        const errores = [];

        // 1. Filas que perdieron permiso de fraccionado al reabrir (fondo amarillo)
        $("#tblVentaDetalle tbody tr.fila-error-fraccionado").each(function () {
            const $fila = $(this);
            const codigo = $fila.find(".txtDetalleCodigo").val() || "";
            const descripcion = $fila.find(".txtDetalleDescripcion").val() || codigo;
            errores.push(
                `El producto "${descripcion}" (${codigo}) no permite venta fraccionada y la línea está marcada en amarillo. Cambie su UMD o retire la línea.`
            );
        });

        // 2. Validación de reglas fraccionadas solo para UMD = PZA / PIEZA
        $("#tblVentaDetalle tbody tr").each(function () {
            const $fila = $(this);
            const codigo = $fila.find(".txtDetalleCodigo").val();
            if (!codigo || $fila.hasClass("fila-error-fraccionado")) return;

            const umdTexto = ($fila.find(".ddlDetalleUmd :selected").text() || "").trim().toUpperCase();
            const esPza = umdTexto === "PZA" || umdTexto === "PIEZA";
            if (!esPza) return;

            const fraccionado = $fila.data("fraccionado");
            const descripcion = $fila.find(".txtDetalleDescripcion").val() || codigo;
            const cantidad = parseFloat(PV.Detalle.leerCantidadFila($fila)) || 0;

            if (!fraccionado) {
                errores.push(`El producto "${descripcion}" no permite venta fraccionada y su UMD es PZA.`);
                return;
            }

            if (cantidad > 0) {
                const montoMinimo = $fila.data("montominimo") || fraccionado;
                if (cantidad < montoMinimo) {
                    errores.push(`El producto "${descripcion}" tiene una cantidad mínima de ${montoMinimo} para venta fraccionada.`);
                    return;
                }
                if (cantidad % fraccionado !== 0) {
                    errores.push(`El producto "${descripcion}" cantidad ${cantidad} no es múltiplo de ${fraccionado}.`);
                    return;
                }
            }
        });

        return errores;
    }

    function validarClienteSeleccionadoParaDetalle() {
        var cliente = ($("#txtClienteCodigo").val() || "").trim();
        var dirEnvio = ($("#ddlClienteDireccionEnvioId").val() || "").trim();

        if (!cliente) {
            Swal.fire({
                type: "warning",
                title: "Seleccione un Cliente",
                text: "Primero debe seleccionar un cliente para elegir una dirección de envío válida antes de ingresar artículos.",
                confirmButtonText: "Entendido",
                confirmButtonColor: "#1ab394"
            }).then(function () {
                enfocarCliente();
            });
            return false;
        }

        if (!dirEnvio) {
            Swal.fire({
                type: "warning",
                title: "Dirección de Envío Requerida",
                text: "El cliente seleccionado no cuenta con una dirección de envío válida seleccionada.",
                confirmButtonText: "Entendido",
                confirmButtonColor: "#1ab394"
            });
            return false;
        }

        return true;
    }

    function _obtenerNombreTipoControlado(tipo) {
        tipo = (tipo || "").toString().trim();
        if (tipo === "02" || tipo === "2") return "Precursores";
        if (tipo === "03" || tipo === "3") return "Psicotrópicos";
        if (tipo === "04" || tipo === "4") return "Estupefacientes";
        if (tipo === "05" || tipo === "5") return "Psicotrópicos IV B";
        if (tipo === "06" || tipo === "6") return "Alcohol";
        return "Controlado";
    }

    function validarArticuloControlado(tipoControlado) {
        var tipo = (tipoControlado || "01").toString().trim();
        if (tipo === "01" || tipo === "1" || !tipo) {
            return { autorizado: true, tipo: "01", tipoNombre: "Normal" };
        }

        var $optEnvio = $("#ddlClienteDireccionEnvioId option:selected");
        if ($optEnvio.length === 0 || !$("#ddlClienteDireccionEnvioId").val()) {
            return { autorizado: false, tipo: tipo, tipoNombre: _obtenerNombreTipoControlado(tipo) };
        }

        var prec = ($optEnvio.data("prec") || "NO").toString().toUpperCase();
        var psi = ($optEnvio.data("psi") || "NO").toString().toUpperCase();
        var estu = ($optEnvio.data("estu") || "NO").toString().toUpperCase();
        var psiIv = ($optEnvio.data("psi-iv") || $optEnvio.data("psiIv") || "NO").toString().toUpperCase();
        var alco = ($optEnvio.data("alco") || "NO").toString().toUpperCase();

        var autorizado = false;
        var tipoNombre = _obtenerNombreTipoControlado(tipo);

        if (tipo === "02" || tipo === "2") {
            autorizado = (prec === "SI" || prec === "Y" || prec === "1");
        } else if (tipo === "03" || tipo === "3") {
            autorizado = (psi === "SI" || psi === "Y" || psi === "1");
        } else if (tipo === "04" || tipo === "4") {
            autorizado = (estu === "SI" || estu === "Y" || estu === "1");
        } else if (tipo === "05" || tipo === "5") {
            autorizado = (psiIv === "SI" || psiIv === "Y" || psiIv === "1");
        } else if (tipo === "06" || tipo === "6") {
            autorizado = (alco === "SI" || alco === "Y" || alco === "1");
        }

        return {
            autorizado: autorizado,
            tipo: tipo,
            tipoNombre: tipoNombre
        };
    }

    function mostrarAlertaControladosNoAutorizados(listaErrores, titulo, mensajeSubtitulo) {
        if (!listaErrores || listaErrores.length === 0) return;

        var textoSubtitulo = mensajeSubtitulo ||
            'Los siguientes artículos <strong>NO están autorizados</strong> para ser comercializados en el local / dirección de envío seleccionada:';

        var htmlTabla = '<div style="max-height:300px; overflow-y:auto; margin-top:10px; text-align:left;">';
        htmlTabla += '<p class="text-danger font-weight-bold" style="font-size:13px; margin-bottom:8px;">' +
            textoSubtitulo + '</p>';
        htmlTabla += '<table class="table table-bordered table-striped table-hover mb-0" style="font-size:12px; width:100%;">';
        htmlTabla += '<thead>' +
            '<tr style="background-color:#1ab394; color:white;">' +
            '<th style="background-color:#1ab394; color:white; border-color:#16987e; text-align:center; width:90px;">Código</th>' +
            '<th style="background-color:#1ab394; color:white; border-color:#16987e; text-align:left;">Descripción</th>' +
            '<th style="background-color:#1ab394; color:white; border-color:#16987e; text-align:center; width:130px;">Categoría</th>' +
            '</tr>' +
            '</thead>' +
            '<tbody>';

        listaErrores.forEach(function (e) {
            htmlTabla += '<tr>' +
                '<td class="text-center font-weight-bold" style="vertical-align:middle;">' + (e.codigo || "-") + '</td>' +
                '<td style="vertical-align:middle;">' + (e.descripcion || "-") + '</td>' +
                '<td class="text-center" style="vertical-align:middle;"><span class="label label-danger">' + (e.tipo || "Controlado") + '</span></td>' +
                '</tr>';
        });

        htmlTabla += '</tbody></table></div>';

        Swal.fire({
            type: "error",
            title: titulo || "Productos Controlados No Autorizados",
            html: htmlTabla,
            confirmButtonText: "Entendido",
            confirmButtonColor: "#1ab394",
            width: 650
        });
    }

    function validarArticulosDuplicadosEnDetalle() {
        const vistos = {};
        const duplicados = [];
        $("#tblVentaDetalle tbody tr").each(function () {
            const codigo = ($(this).attr("data-itemcode") || $(this).find(".txtDetalleCodigo").val() || "").trim().toUpperCase();
            if (!codigo) return;
            if (vistos[codigo]) {
                if (duplicados.indexOf(codigo) === -1) duplicados.push(codigo);
            } else {
                vistos[codigo] = true;
            }
        });
        return {
            valido: duplicados.length === 0,
            codigos: duplicados
        };
    }

    function validarControladosEnDetalle() {
        const errores = [];
        $("#tblVentaDetalle tbody tr").each(function () {
            const $fila = $(this);
            const codigo = ($fila.find(".txtDetalleCodigo").val() || "").trim();
            if (!codigo) return;

            const descripcion = ($fila.find(".txtDetalleDescripcion").val() || codigo).trim();
            const tipoControlado = ($fila.data("tipocontrolado") || $fila.attr("data-tipocontrolado") || "01").toString().trim();

            const res = validarArticuloControlado(tipoControlado);
            if (!res.autorizado) {
                errores.push({
                    codigo: codigo,
                    descripcion: descripcion,
                    tipo: res.tipoNombre
                });
            }
        });
        return errores;
    }

    function validarDireccionFacturaControlados() {
        const $optFactura = $("#ddlClienteDireccionFacturaId option:selected");
        const idFactura = ($("#ddlClienteDireccionFacturaId").val() || "").toString().trim();

        if (($optFactura.attr("data-predeterminada") || "").toString().trim().toUpperCase() === "Y") {
            return { valido: true, errores: [] };
        }

        const prec = ($optFactura.data("prec") || $optFactura.attr("data-prec") || "NO").toString().toUpperCase();
        const psi = ($optFactura.data("psi") || $optFactura.attr("data-psi") || "NO").toString().toUpperCase();
        const estu = ($optFactura.data("estu") || $optFactura.attr("data-estu") || "NO").toString().toUpperCase();
        const psiIv = ($optFactura.data("psi-iv") || $optFactura.data("psiIv") || $optFactura.attr("data-psi-iv") || "NO").toString().toUpperCase();
        const alco = ($optFactura.data("alco") || $optFactura.attr("data-alco") || "NO").toString().toUpperCase();

        const esAut = function (val) {
            return val === "SI" || val === "Y" || val === "1";
        };

        const errores = [];
        $("#tblVentaDetalle tbody tr").each(function () {
            const $fila = $(this);
            const codigo = ($fila.find(".txtDetalleCodigo").val() || "").trim();
            if (!codigo) return;

            const tipo = ($fila.data("tipocontrolado") || $fila.attr("data-tipocontrolado") || "01").toString().trim();
            if (tipo === "01" || tipo === "1" || !tipo) return;

            let autorizado = false;
            if ($optFactura.length > 0 && idFactura) {
                if (tipo === "02" || tipo === "2") autorizado = esAut(prec);
                else if (tipo === "03" || tipo === "3") autorizado = esAut(psi);
                else if (tipo === "04" || tipo === "4") autorizado = esAut(estu);
                else if (tipo === "05" || tipo === "5") autorizado = esAut(psiIv);
                else if (tipo === "06" || tipo === "6") autorizado = esAut(alco);
            }

            if (!autorizado) {
                const descripcion = ($fila.find(".txtDetalleDescripcion").val() || codigo).trim();
                errores.push({
                    codigo: codigo,
                    descripcion: descripcion,
                    tipo: _obtenerNombreTipoControlado(tipo)
                });
            }
        });

        return {
            valido: errores.length === 0,
            errores: errores
        };
    }

    function revalidarControladosEnDetalle() {
        if (PV.Detalle && typeof PV.Detalle.isReadOnly === "function" && PV.Detalle.isReadOnly()) {
            return [];
        }

        const errores = [];

        $("#tblVentaDetalle tbody tr").each(function () {
            const $fila = $(this);
            const codigo = ($fila.find(".txtDetalleCodigo").val() || "").trim();
            if (!codigo) return;

            const descripcion = ($fila.find(".txtDetalleDescripcion").val() || codigo).trim();
            const tipoControlado = ($fila.data("tipocontrolado") || $fila.attr("data-tipocontrolado") || "01").toString().trim();

            const res = validarArticuloControlado(tipoControlado);
            const $txtDesc = $fila.find(".txtDetalleDescripcion");

            if (!res.autorizado) {
                $fila.addClass("fila-error-controlado");
                $txtDesc.css({
                    "background-color": "#ed5565",
                    "color": "#ffffff"
                }).attr("title", "Artículo no autorizado para la dirección de envío seleccionada (" + res.tipoNombre + ")");

                errores.push({
                    codigo: codigo,
                    descripcion: descripcion,
                    tipo: res.tipoNombre
                });
            } else {
                $fila.removeClass("fila-error-controlado");
                $txtDesc.css({
                    "background-color": "",
                    "color": ""
                }).removeAttr("title");
            }
        });

        if (errores.length > 0) {
            mostrarAlertaControladosNoAutorizados(errores, "Artículos no autorizados en dirección de envío");
        }

        return errores;
    }

    function validarArticulosSapEnDetalle(docstatus) {
        const detalle = recolectarDetalle(docstatus);
        if (detalle.length === 0) return { valido: false, motivo: "vacio" };

        const esBorrador = docstatus === "E";
        const tieneSap = detalle.some(function (d) {
            return !d.ES_MERCH && (esBorrador ? !!d.ITEMCODE : (parseFloat(d.QUANTITY) || 0) > 0);
        });

        if (!tieneSap) return { valido: false, motivo: "solo_merch" };
        return { valido: true };
    }

    function recolectarDetalle(docstatus) {
        const items = [];
        const esBorrador = docstatus === "E";

        $("#tblVentaDetalle tbody tr").each(function () {
            const $fila = $(this);
            const codigo = $fila.find(".txtDetalleCodigo").val();
            if (!codigo) return;

            let cantidad = parseFloat(PV.Detalle.leerCantidadFila($fila));
            if (isNaN(cantidad)) cantidad = 0;

            if (!esBorrador && (!cantidad || cantidad <= 0)) return;

            const stock = parseFloat($fila.find(".txtDetallePorVender").val()) || 0;
            const $ddlUmd = $fila.find(".ddlDetalleUmd");
            const umdEntry = parseInt($ddlUmd.val()) || 0;
            const umdFactor = parseFloat($ddlUmd.find(":selected").data("factor")) || 1;
            const ugpEntry = parseInt($fila.data("ugpentry")) || 0;
            const baseQuantity = cantidad * umdFactor;
            const descuento = parseFloat($fila.find(".txtDetalleDescuento").val()) || 0;
            const regalo = $fila.find(".txtDetalleRegalo").val() || "NO";
            const precioBase = parseFloat($fila.find(".txtDetallePrecio").data("preciobase")) || 0;
            const precioFinal = parseFloat($fila.find(".txtDetallePrecio").val()) || 0;

            const esMerch = !!($fila.data("esmerch") || $fila.attr("data-esmerch"));
            const idArticuloMerch = parseInt($fila.data("idarticulomerch") || $fila.attr("data-idarticulomerch")) || null;
            const observacionMerch = ($fila.data("observacionmerch") || $fila.attr("data-observacionmerch") || "").toString();

            const item = {
                ITEMCODE: codigo,
                ITEMNAME: $fila.find(".txtDetalleDescripcion").val() || "",
                CODEBARS: "-",
                QUANTITY: cantidad,
                PRICE: esMerch ? 0 : (umdFactor ? precioFinal / umdFactor : precioFinal),
                DSCT_PERCENT: (esMerch || cantidad === 0 || !precioBase) ? 0 : (descuento / (baseQuantity * precioBase)) * 100,
                IGV_AFECT: esMerch ? "EXO" : ($fila.data("igvafect") || $fila.attr("data-igvafect") || "IGV").toString().trim(),
                LINE_TOTAL: esMerch ? 0 : (cantidad === 0 ? 0 : cantidad * precioFinal - descuento),
                FORSALE: stock,
                UOMENTRY: umdEntry,
                UMD_NOMBRE: ($ddlUmd.find(":selected").text() || "UND").trim(),
                QUANTITY_UOM: umdFactor,
                TOTAL_UOM: baseQuantity,
                PRICE_UOM: esMerch ? 0 : precioFinal,
                UGPENTRY: ugpEntry,
                PRICE_BEF: esMerch ? 0 : precioFinal,
                PRICE_LIST: $("#ddlClienteListaPrecio").val() || "",
                WMS_GIF: esMerch ? "S" : regalo,
                WMS_DSC: esMerch ? 0 : descuento,
                ES_MERCH: esMerch,
                ID_ARTICULO_MERCH: idArticuloMerch,
                OBSERVACION_MERCH: observacionMerch,
                LOTES: []
            };

            const lotes = $fila.data("lotes");
            if (!esMerch && lotes && Array.isArray(lotes) && lotes.length > 0) {
                item.LOTES = lotes;
            }

            items.push(item);

        });

        return items;
    }

    function recolectarNotasCredito() {
        const notas = [];

        $(".chk-nota-credito:checked").each(function () {
            notas.push(parseInt($(this).val()));
        });

        return notas;
    }

    function recolectarRequest(docstatus) {
        const detalle = recolectarDetalle(docstatus);

        if (detalle.length === 0) {
            Swal.fire({
                type: "warning",
                title: "Sin productos",
                text: "Debe agregar al menos un producto al detalle."
            });
            return null;
        }

        const esBorradorReq = docstatus === "E";
        const tieneArticuloSap = detalle.some(function (d) {
            return !d.ES_MERCH && (esBorradorReq ? !!d.ITEMCODE : (parseFloat(d.QUANTITY) || 0) > 0);
        });

        if (!tieneArticuloSap) {
            Swal.fire({
                type: "warning",
                title: "Artículos SAP requeridos",
                text: "La venta debe incluir al menos un artículo de SAP. No está permitido registrar una orden únicamente con artículos de Merchandising.",
                confirmButtonText: "Aceptar"
            });
            return null;
        }

        const flete = parseFloat($("#txtVentaFlete").val()) || 0;

        let orinTotal = 0;
        const orinRecordParts = [];
        const notasCreditoParts = [];

        // Validación obligatoria en cliente: Ninguna nota de crédito seleccionada puede estar en uso en OTRA orden
        const ncsEnUso = [];
        $(".chk-nota-credito:checked").each(function () {
            const enUso = $(this).data("en-uso") === "1" || $(this).data("en-uso") === 1;
            const esMismaOrden = $(this).data("es-misma-orden") === "1" || $(this).data("es-misma-orden") === 1;
            if (enUso && !esMismaOrden) {
                const numAtCard = ($(this).data("numatcard") || $(this).data("docnum") || $(this).val() || "").toString().trim();
                const ordenUso = $(this).data("orden-uso") || "";
                ncsEnUso.push(ordenUso ? `${numAtCard} (en uso en Orden N° ${ordenUso})` : numAtCard);
            }
        });

        if (ncsEnUso.length > 0) {
            Swal.fire({
                type: "warning",
                title: "Nota de crédito no disponible",
                html: `No se puede guardar la venta porque la(s) siguiente(s) nota(s) de crédito ya está(n) siendo utilizada(s) en otra orden:<br><br><strong>${ncsEnUso.join("<br>")}</strong><br><br>Por favor deselecciónela(s) para continuar.`
            });
            return null;
        }

        $(".chk-nota-credito:checked").each(function () {
            const saldo = parseFloat($(this).data("saldo")) || parseFloat($(this).data("total")) || 0;
            const docnum = $(this).data("docnum") || "";
            const docentry = $(this).data("docentry") || $(this).val() || "";
            const numAtCard = ($(this).data("numatcard") || docnum || "").toString().trim();

            orinTotal += saldo;

            // Formato anterior (comentado por referencia):
            // orinRecordParts.push(`${docnum}.${saldo}`);

            // Nuevo formato: 1|DOCENTRY_NC|SALDO|NUMATCARD
            orinRecordParts.push(`1|${docentry}|${saldo.toFixed(2)}|${numAtCard}`);

            // Formato columna NOTA_CREDITO: NUMATCARD;MONTO_C|
            // Siempre numatcard debe ser los caracteres después del primer "-"
            let ncNumLimpio = numAtCard;
            const idxGuion = numAtCard.indexOf("-");
            if (idxGuion >= 0) {
                ncNumLimpio = numAtCard.substring(idxGuion + 1).trim();
            }
            if (ncNumLimpio) {
                notasCreditoParts.push(`${ncNumLimpio};${saldo.toFixed(2)}`);
            }
        });

        const descuentoTotal = parseFloat($("#txtVentaDescuento").val()) || 0;
        const descuentoLinea = Math.max(descuentoTotal - orinTotal, 0);
        const neto = parseFloat($("#txtVentaNeto").val()) || 0;

        let digemidData = null;
        if (PV.Cliente && typeof PV.Cliente.obtenerCapturaActual === "function") {
            const cap = PV.Cliente.obtenerCapturaActual();
            if (cap) {
                digemidData = {
                    ID_DIGEMID_PV: cap.idDigemidPv || cap.ID_DIGEMID_PV || 0,
                    DOCENTRY: parseInt($("#hdfDocEntry").val()) || cap.docEntry || cap.DOCENTRY || 0,
                    DOCENTRY_SAP: parseInt($("#hdfDocEntrySap").val()) || cap.docEntrySap || cap.DOCENTRY_SAP || null,
                    CARDCODE: ($("#txtClienteCodigo").val() || "").trim(),
                    CARDNAME: ($("#txtClienteNombre").val() || "").trim(),
                    LICTRADNUM: ($("#txtClienteRuc").val() || "").trim(),
                    FECHA_CONSULTA: cap.fechaConsulta || cap.FECHA_CONSULTA || new Date().toISOString(),
                    FECHA_CAPTURA: cap.fechaCaptura || cap.FECHA_CAPTURA || new Date().toISOString(),
                    NOMBRE_ARCHIVO: cap.nombreArchivo || cap.NOMBRE_ARCHIVO || "",
                    ESTADO_SERVICIO_DIGEMID: cap.estadoServicioDigemid || cap.ESTADO_SERVICIO_DIGEMID || "EXITOSO",
                    TIENE_DATA_DIGEMID: cap.tieneDataDigemid !== undefined ? cap.tieneDataDigemid : (cap.TIENE_DATA_DIGEMID !== undefined ? cap.TIENE_DATA_DIGEMID : true),
                    ESTABLECIMIENTO_JSON: cap.establecimientoJson || cap.ESTABLECIMIENTO_JSON || "",
                    IMAGEN_BASE64: cap.imagenBase64 || cap.IMAGEN_BASE64 || "",
                    REQUIERE_REGULARIZACION: cap.requiereRegularizacion === true || cap.REQUIERE_REGULARIZACION === true,
                    OBSERVACION: cap.observacion || cap.OBSERVACION || ""
                };
            }
        }

        // Formateo de columna MERCH: CODIGO_MERCH1;DESCRIPCION_MERCH1;CANTIDAD1|...
        const merchParts = [];
        detalle.forEach(function (d) {
            if (d && d.ES_MERCH) {
                const codMerch = (d.ITEMCODE || "").toString().trim();
                let descMerch = (d.ITEMNAME || "").toString().trim();
                if (descMerch.indexOf("[MERCH]") === 0) {
                    descMerch = descMerch.substring(7).trim();
                }
                descMerch = descMerch.replace(/;/g, " ").replace(/\|/g, " ");
                const cantMerch = parseInt(d.QUANTITY, 10) || 1;
                if (codMerch) {
                    merchParts.push(`${codMerch};${descMerch};${cantMerch}`);
                }
            }
        });
        const merchFinal = merchParts.length > 0 ? (merchParts.join("|") + "|") : null;

        return {
            OBJTYPE: "17",
            WHSCODE: $("#ddlVentaAlmacen").val() || "",
            BINCODE: 0,
            DOCDATE: $("#txtVentaFechaAtencion").val() || "",
            CARDCODE: $("#txtClienteCodigo").val() || "",
            CARDNAME: $("#txtClienteNombre").val() || "",
            SLPCODE: parseInt($("#ddlVentaVendedor").val()) || 0,
            SLPNAME: $("#ddlVentaVendedor option:selected").text() || "",
            LICTRADNUM: $("#txtClienteRuc").val() || "",
            COMMENTS: ($("#txtLogisticaComentarios").val() || "").trim().substring(0, 254),
            ORIN_TOTAL: orinTotal,
            ORIN_RECORD: orinRecordParts.length > 0 ? (orinRecordParts.join(";") + ";") : "",
            NOTA_CREDITO: notasCreditoParts.length > 0 ? (notasCreditoParts.join("|") + "|") : "",
            MERCH: merchFinal,
            IMP_DELIVERY: flete,
            IMP_DSCTO: descuentoLinea,
            IMP_NET: neto,
            DELIVERY_DATE: $("#txtLogisticaFechaEntrega").val() || "",
            DELIVERY_TIME: $("#ddlLogisticaHoraEntrega").val() || "",
            DELIVERY_PLACE: $("#ddlClienteDireccionEnvioId").val() || "",
            DELIVERY_ADDRESS: $("#txtClienteDireccionEnvio").val() || "",
            DELIVERY_ADDRESS2: "",
            DELIVERY_POINT: $("#ddlLogisticaLugarEntrega").val() || "",
            INVOICE_PLACE: $("#ddlClienteDireccionFacturaId").val() || "",
            INVOICE_ADDRESS: $("#txtClienteDireccionFactura").val() || "",
            PRICE_LIST: $("#ddlClienteListaPrecio").val() || "",
            DOCTYPE: $("#ddlFinancieroTipoComprobante").val() || "",
            PAYFORM: $("#ddlFinancieroFormaPago").val() || "",
            PAYFORM_TEXT: ($("#ddlFinancieroFormaPago option:selected").text() || "").trim(),
            AGENCY_DATA: ($("#txtLogisticaAgencia").val() || "").trim().substring(0, 150),
            PACKING_TYPE: $("#ddlLogisticaTipoEmbalaje").val() || "",
            SEND_MODE: $("#ddlLogisticaModoEnvio").val() || "",
            SEND_NDOC: ($("#txtLogisticaRuc").val() || "").replace(/\D/g, "").substring(0, 25),
            SEND_NAME: ($("#txtLogisticaContactoNombre").val() || "").trim().substring(0, 50),
            SEND_PHONE: ($("#txtLogisticaTelefono").val() || "").replace(/\D/g, "").substring(0, 20),
            SEND_PLACE: ($("#txtLogisticaLugarEnvio").val() || "").trim().substring(0, 250),
            DOCENTRY: parseInt($("#hdfDocEntry").val()) || 0,
            DOCENTRY_SAP: parseInt($("#hdfDocEntrySap").val()) || null,
            DOCSTATUS: docstatus || "Z",
            DOCSTATUS_ORIGINAL: $("#hdfDocStatusOriginal").val() || "",
            DIGEMID: digemidData,
            DETALLE: detalle,
            NOTAS_CREDITO: recolectarNotasCredito()
        };
    }

    function revalidarClienteBloqueado() {
        return new Promise(function (resolve) {
            var carcode = ($("#txtClienteCodigo").val() || "").trim();
            if (!carcode) { resolve(false); return; }
            $.ajax({
                url: "/PuntoVenta/Validar_ClienteBloqueado",
                type: "GET",
                data: { carcode: carcode },
                dataType: "json",
                success: function (data) {
                    if (data && data.bloqueado) {
                        PV._clienteBloqueado = true;
                        PV._motivoBloqueo = data.motivo;
                        resolve(true);
                    } else {
                        PV._clienteBloqueado = false;
                        PV._motivoBloqueo = null;
                        resolve(false);
                    }
                },
                error: function () { resolve(false); }
            });
        });
    }

    function revalidarCreditoCliente() {
        return new Promise(function (resolve) {
            const formaPago = ($("#ddlFinancieroFormaPago option:selected").text() || "").toUpperCase();
            if (formaPago.indexOf("CREDITO") === -1) {
                resolve({ valido: true });
                return;
            }

            const codigoCliente = ($("#txtClienteCodigo").val() || "").trim();
            if (!codigoCliente) {
                resolve({ valido: true });
                return;
            }

            const rawDocEntrySap = $("#hdfDocEntrySap").val();
            const docEntrySap = (rawDocEntrySap && !isNaN(parseInt(rawDocEntrySap, 10)) && parseInt(rawDocEntrySap, 10) > 0)
                ? parseInt(rawDocEntrySap, 10)
                : null;

            $.ajax({
                url: "/PuntoVenta/Buscar_DesgloseCreditoCliente",
                type: "GET",
                data: { codigoCliente: codigoCliente, docEntrySap: docEntrySap },
                dataType: "json",
                success: function (data) {
                    var d = (Array.isArray(data) && data.length > 0) ? data[0] : (data && typeof data === "object" && !Array.isArray(data) ? data : null);
                    if (d) {
                        var disp = (d.DISPONIBLE_EFECTIVO !== undefined)
                            ? d.DISPONIBLE_EFECTIVO
                            : ((d.disponiblE_EFECTIVO !== undefined)
                                ? d.disponiblE_EFECTIVO
                                : ((d.DISPONIBLE !== undefined)
                                    ? d.DISPONIBLE
                                    : d.disponible));

                        if (disp !== undefined && disp !== null) {
                            const nuevoLimite = parseFloat(disp) || 0;
                            $("#txtVentaLimiteCredito").val(nuevoLimite.toFixed(2));

                            if (PV.Detalle && typeof PV.Detalle.verificarAlertaLimiteCredito === "function") {
                                PV.Detalle.verificarAlertaLimiteCredito();
                            }

                            const totalNeto = parseFloat($("#txtVentaNeto").val()) || 0;
                            if (totalNeto > nuevoLimite) {
                                resolve({
                                    valido: false,
                                    mensaje: `El total de la orden (S/ ${totalNeto.toFixed(2)}) supera la línea de crédito disponible actualizada en SAP (S/ ${nuevoLimite.toFixed(2)}).`
                                });
                                return;
                            }
                        }
                    }

                    // Fallback con el valor actual en el input
                    const limiteFallback = parseFloat($("#txtVentaLimiteCredito").val()) || 0;
                    const totalNetoFallback = parseFloat($("#txtVentaNeto").val()) || 0;
                    if (totalNetoFallback > limiteFallback) {
                        resolve({
                            valido: false,
                            mensaje: `La orden (S/ ${totalNetoFallback.toFixed(2)}) supera la línea de crédito del cliente (S/ ${limiteFallback.toFixed(2)}).`
                        });
                        return;
                    }

                    resolve({ valido: true });
                },
                error: function () {
                    const limite = parseFloat($("#txtVentaLimiteCredito").val()) || 0;
                    const total = parseFloat($("#txtVentaNeto").val()) || 0;
                    if (total > limite) {
                        resolve({
                            valido: false,
                            mensaje: `La orden (S/ ${total.toFixed(2)}) supera la línea de crédito del cliente (S/ ${limite.toFixed(2)}).`
                        });
                    } else {
                        resolve({ valido: true });
                    }
                }
            });
        });
    }

    async function guardarVenta() {
        if (!PV.Utils.puedeInteractuar()) return;
        if (document.activeElement && typeof document.activeElement.blur === "function") document.activeElement.blur();

        const checkDuplicados = validarArticulosDuplicadosEnDetalle();
        if (!checkDuplicados.valido) {
            Swal.fire({
                type: "warning",
                title: "Artículos duplicados en el detalle",
                html: "No se permiten artículos duplicados en el detalle de la venta:<br><br><strong>" + checkDuplicados.codigos.join(", ") + "</strong>",
                confirmButtonText: "Aceptar",
                confirmButtonColor: "#1ab394"
            });
            return;
        }

        const checkSap = validarArticulosSapEnDetalle("Z");
        if (!checkSap.valido) {
            Swal.fire({
                type: "warning",
                title: checkSap.motivo === "vacio" ? "Sin productos" : "Artículos SAP requeridos",
                text: checkSap.motivo === "vacio"
                    ? "Debe agregar al menos un producto al detalle."
                    : "La venta debe incluir al menos un artículo de SAP. No está permitido registrar una orden únicamente con artículos de Merchandising.",
                confirmButtonText: "Aceptar"
            });
            return;
        }

        var bloqueado = await revalidarClienteBloqueado();
        if (bloqueado) {
            Swal.fire({
                type: "warning",
                title: "Cliente Bloqueado",
                html: "El cliente seleccionado se encuentra bloqueado.<br><strong>Motivo:</strong> " + (PV._motivoBloqueo || ""),
                confirmButtonText: "Aceptar"
            });
            return;
        }

        const errores = [...validarCabeceraVenta(), ...validarDetalleLotes(), ...validarFraccionadoDetalle()];
        if (errores.length > 0) {
            Swal.fire({
                type: "warning",
                title: "Datos incompletos",
                html: errores.join("<br>"),
                confirmButtonText: "Aceptar"
            });
            return;
        }

        const erroresControlados = validarControladosEnDetalle();
        if (erroresControlados.length > 0) {
            revalidarControladosEnDetalle();
            return;
        }

        const checkDirFactura = validarDireccionFacturaControlados();
        if (!checkDirFactura.valido) {
            mostrarAlertaControladosNoAutorizados(
                checkDirFactura.errores,
                "Productos Controlados No Autorizados en Dir. Factura",
                "Los siguientes artículos <strong>NO están autorizados</strong> para ser comercializados en la dirección de factura seleccionada:"
            );
            return;
        }

        const checkCredito = await revalidarCreditoCliente();
        if (!checkCredito.valido) {
            Swal.fire({
                type: "warning",
                title: "Línea de Crédito Excedida",
                text: checkCredito.mensaje || "La orden supera la línea de crédito del cliente.",
                confirmButtonText: "Aceptar"
            });
            return;
        }

        // Validación DIGEMID para clientes con RUC (11 dígitos)
        // EXCEPCIÓN: Clientes del Grupo OTRO (GroupCode = 121) NO tienen obligatoriedad de captura DIGEMID
        const docCliente = ($("#txtClienteRuc").val() || "").trim().replace(/\D/g, "");
        let esGrupoExcluidoDigemid = (PV.Cliente && typeof PV.Cliente.esGrupoExcluidoDigemid === "function" && PV.Cliente.esGrupoExcluidoDigemid())
            || parseInt($("#hdfClienteGroupCode").val()) === 121;

        if (!esGrupoExcluidoDigemid && PV.Cliente && typeof PV.Cliente.verificarGroupCodeClienteAsync === "function") {
            const gcVerificado = await PV.Cliente.verificarGroupCodeClienteAsync();
            if (gcVerificado === 121) {
                esGrupoExcluidoDigemid = true;
            }
        }

        if (docCliente.length === 11 && !esGrupoExcluidoDigemid) {
            const captura = PV.Cliente && typeof PV.Cliente.obtenerCapturaActual === "function" ? PV.Cliente.obtenerCapturaActual() : null;
            const estadoServicio = PV.Cliente && typeof PV.Cliente.obtenerEstadoServicio === "function" ? PV.Cliente.obtenerEstadoServicio() : null;
            const servicioVerificadoHoy = Boolean(estadoServicio && estadoServicio.fechaConsulta);
            const esServicioOffline = servicioVerificadoHoy && estadoServicio.disponible === false;
            const esServicioDisponible = servicioVerificadoHoy && estadoServicio.disponible === true;

            const esContingenciaPrevia = captura && (captura.requiereRegularizacion === true || (captura.estadoServicioDigemid && String(captura.estadoServicioDigemid).toUpperCase() === "CONTINGENCIA"));
            const tieneImagenReal = captura && (captura.imagenBase64 || captura.idDigemidPv > 0 || (captura.nombreArchivo && captura.nombreArchivo.length > 0));

            // Verificar si la captura (o consulta) es del día de hoy
            let esMismoDia = false;
            if (captura) {
                const rawFecha = captura.fechaCaptura || captura.FECHA_CAPTURA || captura.fechaConsulta || captura.FECHA_CONSULTA;
                if (rawFecha) {
                    const dCaptura = new Date(rawFecha);
                    const dHoy = new Date();
                    esMismoDia = !isNaN(dCaptura.getTime()) &&
                        dCaptura.getFullYear() === dHoy.getFullYear() &&
                        dCaptura.getMonth() === dHoy.getMonth() &&
                        dCaptura.getDate() === dHoy.getDate();
                }
            }

            // CASO 1: Viene con contingencia previa (ej. guardada ayer sin servicio)
            if (esContingenciaPrevia) {
                let esOffline = esServicioOffline;
                let esDisponible = esServicioDisponible;

                // Si hoy todavía no se ha verificado el servicio, consultarlo automáticamente
                if (!servicioVerificadoHoy) {
                    const resConsulta = await PV.Cliente.consultarDigemidAsync(docCliente);
                    if (resConsulta && resConsulta.success) {
                        esDisponible = true;
                        esOffline = false;
                    } else {
                        esOffline = true;
                        esDisponible = false;
                    }
                }

                if (esOffline) {
                    // Sigue sin haber servicio hoy: se vuelve a marcar como contingencia automáticamente y se permite guardar
                    const estadoActual = (PV.Cliente && typeof PV.Cliente.obtenerEstadoServicio === "function" ? PV.Cliente.obtenerEstadoServicio() : null) || {};
                    const motivoOffline = estadoActual.motivo || "Continuación en contingencia por indisponibilidad de DIGEMID";
                    captura.fechaConsulta = estadoActual.fechaConsulta || new Date().toISOString();
                    captura.fechaCaptura = new Date().toISOString();
                    captura.estadoServicioDigemid = "CONTINGENCIA";
                    captura.requiereRegularizacion = true;
                    captura.observacion = motivoOffline;
                    PV.Cliente.fijarCapturaActual(captura);

                    await Swal.fire({
                        type: "warning",
                        title: "Modo de Contingencia DIGEMID",
                        html: "<p>El servicio oficial DIGEMID se encuentra fuera de servicio hoy también.</p>" +
                              "<p class='text-danger font-bold'><small>" + PV.esc(motivoOffline) + "</small></p>" +
                              "<p class='mb-0'>La orden continuará registrada en <strong>Modo de Contingencia</strong> (Pendiente de regularización) para proceder con el guardado.</p>",
                        confirmButtonText: "Continuar y Guardar",
                        confirmButtonColor: "#f8ac59"
                    });
                } else if (esDisponible) {
                    // Hoy sí hay servicio: ya se abrió el modal con los resultados para que capture la constancia
                    Swal.fire({
                        type: "info",
                        title: "Regularizar DIGEMID",
                        text: "El servicio DIGEMID se encuentra disponible hoy. Por favor capture la constancia en el visor para regularizar la orden antes de guardar la venta.",
                        confirmButtonText: "Entendido",
                        confirmButtonColor: "#1ab394"
                    });
                    return;
                }
            }
            // CASO 2: Tiene imagen (creada ayer con imagen, o capturada hoy)
            else if (tieneImagenReal) {
                // Validación 1: El RUC de la captura debe coincidir con el cliente actual
                const rucCaptura = (captura.licTradNum || captura.LICTRADNUM || "").trim().replace(/\D/g, "");
                if (rucCaptura && rucCaptura !== docCliente) {
                    Swal.fire({
                        type: "warning",
                        title: "RUC de Captura No Coincide",
                        text: "La constancia DIGEMID actual corresponde al RUC " + rucCaptura + ", pero el cliente actual tiene RUC " + docCliente + ". Debe consultar y capturar DIGEMID para el cliente seleccionado.",
                        confirmButtonText: "Consultar DIGEMID Ahora",
                        confirmButtonColor: "#1ab394"
                    }).then(function () {
                        if (PV.Cliente && typeof PV.Cliente.consultarDigemid === "function") {
                            PV.Cliente.consultarDigemid();
                        }
                    });
                    return;
                }

                // Validación 2: Regla de Frescura (Mismo día calendario)
                if (!esMismoDia) {
                    let esOffline = esServicioOffline;
                    let esDisponible = esServicioDisponible;

                    // Si hoy no se ha verificado el servicio, consultarlo automáticamente
                    if (!servicioVerificadoHoy) {
                        const resConsulta = await PV.Cliente.consultarDigemidAsync(docCliente);
                        if (resConsulta && resConsulta.success) {
                            esDisponible = true;
                            esOffline = false;
                        } else {
                            esOffline = true;
                            esDisponible = false;
                        }
                    }

                    if (esOffline) {
                        // Intentó consultar hoy pero DIGEMID está offline: permitir guardar en contingencia
                        const estadoActual = (PV.Cliente && typeof PV.Cliente.obtenerEstadoServicio === "function" ? PV.Cliente.obtenerEstadoServicio() : null) || {};
                        const motivoOffline = estadoActual.motivo || "Servicio no disponible";
                        const resultContingencia = await Swal.fire({
                            type: "warning",
                            title: "Modo de Contingencia DIGEMID",
                            html: "La constancia DIGEMID anterior es de una fecha previa y el portal oficial se encuentra <strong>fuera de servicio (Offline)</strong> hoy.<br><small class='text-danger font-bold'>" + PV.esc(motivoOffline) + "</small><br><br>¿Desea registrar la venta en <strong>modo de contingencia</strong>? La venta quedará guardada como <strong>Pendiente de Regularización</strong> de DIGEMID.",
                            showCancelButton: true,
                            confirmButtonText: "Sí, guardar en contingencia",
                            cancelButtonText: "Cancelar y reintentar",
                            confirmButtonColor: "#f8ac59",
                            cancelButtonColor: "#6c757d"
                        });

                        if (!resultContingencia.value) {
                            return;
                        }

                        // Establecer captura en contingencia
                        PV.Cliente.fijarCapturaActual({
                            docEntry: parseInt($("#hdfDocEntry").val()) || 0,
                            cardCode: ($("#txtClienteCodigo").val() || "").trim(),
                            cardName: ($("#txtClienteNombre").val() || "").trim(),
                            licTradNum: docCliente,
                            fechaConsulta: estadoActual.fechaConsulta || new Date().toISOString(),
                            fechaCaptura: new Date().toISOString(),
                            nombreArchivo: "",
                            imagenBase64: "",
                            estadoServicioDigemid: "CONTINGENCIA",
                            tieneDataDigemid: false,
                            establecimientoJson: "",
                            requiereRegularizacion: true,
                            observacion: motivoOffline
                        });
                    } else if (esDisponible) {
                        Swal.fire({
                            type: "info",
                            title: "Captura DIGEMID Requerida",
                            text: "Por normativa, debe capturar la constancia DIGEMID del día de hoy. Se ha abierto la consulta para que pueda capturar la imagen.",
                            confirmButtonText: "Entendido",
                            confirmButtonColor: "#1ab394"
                        });
                        return;
                    }
                }
            }
            // CASO 3: Sin captura alguna (nueva venta)
            else {
                let esOffline = esServicioOffline;
                let esDisponible = esServicioDisponible;

                if (!servicioVerificadoHoy) {
                    const resConsulta = await PV.Cliente.consultarDigemidAsync(docCliente);
                    if (resConsulta && resConsulta.success) {
                        esDisponible = true;
                        esOffline = false;
                    } else {
                        esOffline = true;
                        esDisponible = false;
                    }
                }

                if (esOffline) {
                    const estadoActual = (PV.Cliente && typeof PV.Cliente.obtenerEstadoServicio === "function" ? PV.Cliente.obtenerEstadoServicio() : null) || {};
                    const motivoOffline = estadoActual.motivo || "Servicio no disponible o bloqueado temporalmente";
                    const resultContingencia = await Swal.fire({
                        type: "warning",
                        title: "Modo de Contingencia DIGEMID",
                        html: "El servicio de DIGEMID no estuvo disponible al momento de la consulta.<br><small class='text-danger font-bold'>" + PV.esc(motivoOffline) + "</small><br><br>¿Desea registrar la venta en <strong>modo de contingencia</strong>? La venta quedará guardada como <strong>Pendiente de Regularización</strong> de DIGEMID.",
                        showCancelButton: true,
                        confirmButtonText: "Sí, guardar en contingencia",
                        cancelButtonText: "Cancelar y reintentar",
                        confirmButtonColor: "#f8ac59",
                        cancelButtonColor: "#6c757d"
                    });

                    if (!resultContingencia.value) {
                        return;
                    }

                    // Establecer captura en contingencia
                    PV.Cliente.fijarCapturaActual({
                        docEntry: parseInt($("#hdfDocEntry").val()) || 0,
                        cardCode: ($("#txtClienteCodigo").val() || "").trim(),
                        cardName: ($("#txtClienteNombre").val() || "").trim(),
                        licTradNum: docCliente,
                        fechaConsulta: estadoActual.fechaConsulta || new Date().toISOString(),
                        fechaCaptura: new Date().toISOString(),
                        nombreArchivo: "",
                        imagenBase64: "",
                        estadoServicioDigemid: "CONTINGENCIA",
                        tieneDataDigemid: false,
                        establecimientoJson: "",
                        requiereRegularizacion: true,
                        observacion: motivoOffline
                    });
                } else if (esDisponible) {
                    Swal.fire({
                        type: "info",
                        title: "Constancia DIGEMID Requerida",
                        text: "Para clientes con RUC es obligatorio capturar la información del establecimiento en DIGEMID antes de registrar la venta. Se ha abierto la consulta para realizar la captura.",
                        confirmButtonText: "Entendido",
                        confirmButtonColor: "#1ab394"
                    });
                    return;
                }
            }
        }

        const request = recolectarRequest("Z");
        if (!request) return;

        Swal.fire({
            type: "question",
            title: "¿Guardar venta?",
            text: "Se registrará la venta en el sistema.",
            showCancelButton: true,
            confirmButtonText: "Sí, guardar",
            cancelButtonText: "Cancelar"
        }).then((result) => {
            if (!result.value) return;

            PV.Utils.ejecutarAccion(function (reHabilitar) {
                $("#btnVentaGuardar").prop("disabled", true).html('<i class="fa fa-spinner fa-spin"></i> Guardando...');
                $("#btnVentaBorrador").prop("disabled", true);

                $.ajax({
                    url: "/PuntoVenta/Guardar_Venta",
                    type: "POST",
                    contentType: "application/json",
                    data: JSON.stringify(request),
                    dataType: "json",
                    beforeSend: function () {
                        $("body").addClass("loading");
                    },
                    success: function (response) {
                        if (response.EXITO) {
                            if (PV.DraftManager && typeof PV.DraftManager.eliminarBorradorVentaExitosa === "function") {
                                PV.DraftManager.eliminarBorradorVentaExitosa();
                            }
                            Swal.fire({
                                type: "success",
                                title: "Venta registrada",
                                html: `Venta N° <strong>${response.DOCENTRY}</strong> registrada correctamente.`,
                                confirmButtonText: "Aceptar"
                            }).then(function () {
                                PV.confirmarGuardado();
                                limpiarFormulario(true);
                                activarTabBusqueda();
                            });
                        } else {
                            Swal.fire({
                                type: "error",
                                title: "Error",
                                text: response.MENSAJE || "No se pudo registrar la venta."
                            });
                        }
                    },
                    error: function (xhr) {
                        if (typeof esErrorSesion === "function" && esErrorSesion(xhr) || xhr && (xhr.status === 401 || xhr.status === 403 || (xhr.getResponseHeader && xhr.getResponseHeader('X-Session-Expired') === 'true'))) return;
                        let msg = "Error al guardar la venta.";

                        if (xhr.responseJSON) {
                            if (typeof xhr.responseJSON === "string") {
                                msg = xhr.responseJSON;
                            } else if (xhr.responseJSON.error) {
                                msg = xhr.responseJSON.error;
                            } else if (xhr.responseJSON.MENSAJE) {
                                msg = xhr.responseJSON.MENSAJE;
                            } else if (xhr.responseJSON.mensaje) {
                                msg = xhr.responseJSON.mensaje;
                            }
                        } else if (xhr.responseText) {
                            try {
                                const parsed = JSON.parse(xhr.responseText);
                                msg = parsed.error || parsed.MENSAJE || parsed.mensaje || xhr.responseText;
                            } catch (e) {
                                msg = xhr.responseText;
                            }
                        }

                        let listaSoloContado = (xhr.responseJSON && (xhr.responseJSON.productosSoloContado || xhr.responseJSON.ProductosSoloContado)) || null;
                        if (!listaSoloContado && xhr.responseText) {
                            try {
                                const parsed = JSON.parse(xhr.responseText);
                                listaSoloContado = parsed.productosSoloContado || parsed.ProductosSoloContado || null;
                            } catch (e) { }
                        }
                        if (Array.isArray(listaSoloContado) && listaSoloContado.length > 0) {
                            const filas = listaSoloContado.map(function (p) {
                                return '<tr>' +
                                    '<td style="padding:4px 8px;border:1px solid #ddd;">' + $('<div>').text(p.codigo || p.Codigo || '').html() + '</td>' +
                                    '<td style="padding:4px 8px;border:1px solid #ddd;">' + $('<div>').text(p.descripcion || p.Descripcion || '').html() + '</td>' +
                                    '</tr>';
                            }).join('');
                            Swal.fire({
                                type: "warning",
                                title: "No se puede guardar",
                                html: '<p>' + $('<div>').text(msg).html() + '</p>' +
                                    '<div style="max-height:220px;overflow-y:auto;text-align:left;">' +
                                    '<table class="table table-sm table-bordered mb-0" style="width:100%;font-size:12px;">' +
                                    '<thead><tr>' +
                                    '<th style="background-color:#1ab394;color:#fff;">Código</th>' +
                                    '<th style="background-color:#1ab394;color:#fff;">Descripción</th>' +
                                    '</tr></thead><tbody>' + filas + '</tbody></table></div>'
                            });
                            return;
                        }

                        Swal.fire({
                            type: "warning",
                            title: "No se puede guardar",
                            text: msg
                        });
                    },
                    complete: function () {
                        $("body").removeClass("loading");
                        $("#btnVentaGuardar").prop("disabled", false).html('<i class="fa fa-save"></i> Guardar Venta');
                        $("#btnVentaBorrador").prop("disabled", false);
                        reHabilitar();
                    }
                });
            });
        });
    }

    async function guardarBorrador() {
        if (!PV.Utils.puedeInteractuar()) return;
        if (typeof tienePermisoPv === "function" && !tienePermisoPv("puedeGuardarBorrador", true)) {
            Swal.fire({
                type: "warning",
                title: "Acceso Denegado",
                text: "No cuenta con permisos para guardar borradores de venta."
            });
            return;
        }
        if (document.activeElement && typeof document.activeElement.blur === "function") document.activeElement.blur();

        const checkSap = validarArticulosSapEnDetalle("E");
        if (!checkSap.valido) {
            Swal.fire({
                type: "warning",
                title: checkSap.motivo === "vacio" ? "Sin productos" : "Artículos SAP requeridos",
                text: checkSap.motivo === "vacio"
                    ? "Debe agregar al menos un producto al detalle."
                    : "La venta debe incluir al menos un artículo de SAP. No está permitido guardar un borrador únicamente con artículos de Merchandising.",
                confirmButtonText: "Aceptar"
            });
            return;
        }

        var bloqueado = await revalidarClienteBloqueado();
        if (bloqueado) {
            Swal.fire({
                type: "warning",
                title: "Cliente Bloqueado",
                html: "El cliente seleccionado se encuentra bloqueado.<br><strong>Motivo:</strong> " + (PV._motivoBloqueo || ""),
                confirmButtonText: "Aceptar"
            });
            return;
        }

        const errores = validarCabeceraVenta();
        if (errores.length > 0) {
            Swal.fire({
                type: "warning",
                title: "Campos requeridos",
                html: errores.map(e => `<div>${e}</div>`).join("")
            });
            return;
        }

        const erroresFraccionado = validarFraccionadoDetalle();
        if (erroresFraccionado.length > 0) {
            Swal.fire({
                type: "warning",
                title: "Validación de artículos",
                html: erroresFraccionado.map(e => `<div>${e}</div>`).join("")
            });
            return;
        }

        const checkCredito = await revalidarCreditoCliente();
        if (!checkCredito.valido) {
            Swal.fire({
                type: "warning",
                title: "Línea de Crédito Excedida",
                text: checkCredito.mensaje || "La orden supera la línea de crédito del cliente."
            });
            return;
        }

        Swal.fire({
            title: "¿Guardar borrador?",
            text: "Se guardará el borrador de la venta.",
            type: "question",
            showCancelButton: true,
            confirmButtonText: "Sí, guardar",
            cancelButtonText: "Cancelar"
        }).then(function (result) {
            if (!result.value) return;

            const datosVenta = recolectarRequest("E");
            if (!datosVenta) return;

            PV.Utils.ejecutarAccion(function (reHabilitar) {
                $("#btnVentaBorrador").prop("disabled", true).html('<i class="fa fa-spinner fa-spin"></i> Guardando...');
                $("#btnVentaGuardar").prop("disabled", true);

                $.ajax({
                    url: "/PuntoVenta/Guardar_Venta",
                    type: "POST",
                    contentType: "application/json",
                    data: JSON.stringify(datosVenta),
                    dataType: "json",
                    beforeSend: function () {
                        $("body").addClass("loading");
                    },
                    success: function (response) {
                        if (response.EXITO) {
                            if (PV.DraftManager && typeof PV.DraftManager.eliminarBorradorVentaExitosa === "function") {
                                PV.DraftManager.eliminarBorradorVentaExitosa();
                            }
                            Swal.fire({
                                type: "success",
                                title: "Borrador guardado",
                                html: `Borrador N° <strong>${response.DOCENTRY}</strong> guardado correctamente.`,
                                confirmButtonText: "Aceptar"
                            }).then(function () {
                                PV.confirmarGuardado();
                                limpiarFormulario(true);
                                activarTabBusqueda();
                            });
                        } else {
                            Swal.fire({
                                type: "error",
                                title: "Error",
                                text: response.MENSAJE || "No se pudo guardar el borrador."
                            });
                        }
                    },
                    error: function (xhr) {
                        if (typeof esErrorSesion === "function" && esErrorSesion(xhr) || xhr && (xhr.status === 401 || xhr.status === 403 || (xhr.getResponseHeader && xhr.getResponseHeader('X-Session-Expired') === 'true'))) return;
                        let msg = "Error al guardar el borrador.";
                        if (xhr.responseJSON && xhr.responseJSON.error) {
                            msg = xhr.responseJSON.error;
                        }
                        let listaSoloContado = (xhr.responseJSON && (xhr.responseJSON.productosSoloContado || xhr.responseJSON.ProductosSoloContado)) || null;
                        if (!listaSoloContado && xhr.responseText) {
                            try {
                                const parsed = JSON.parse(xhr.responseText);
                                listaSoloContado = parsed.productosSoloContado || parsed.ProductosSoloContado || null;
                            } catch (e) { }
                        }
                        if (Array.isArray(listaSoloContado) && listaSoloContado.length > 0) {
                            const filas = listaSoloContado.map(function (p) {
                                return '<tr>' +
                                    '<td style="padding:4px 8px;border:1px solid #ddd;">' + $('<div>').text(p.codigo || p.Codigo || '').html() + '</td>' +
                                    '<td style="padding:4px 8px;border:1px solid #ddd;">' + $('<div>').text(p.descripcion || p.Descripcion || '').html() + '</td>' +
                                    '</tr>';
                            }).join('');
                            Swal.fire({
                                type: "warning",
                                title: "No se puede guardar",
                                html: '<p>' + $('<div>').text(msg).html() + '</p>' +
                                    '<div style="max-height:220px;overflow-y:auto;text-align:left;">' +
                                    '<table class="table table-sm table-bordered mb-0" style="width:100%;font-size:12px;">' +
                                    '<thead><tr>' +
                                    '<th style="background-color:#1ab394;color:#fff;">Código</th>' +
                                    '<th style="background-color:#1ab394;color:#fff;">Descripción</th>' +
                                    '</tr></thead><tbody>' + filas + '</tbody></table></div>'
                            });
                            return;
                        }

                        Swal.fire({
                            type: "warning",
                            title: "No se puede guardar",
                            text: msg
                        });
                    },
                    complete: function () {
                        $("body").removeClass("loading");
                        $("#btnVentaBorrador").prop("disabled", false).html('<i class="fa fa-file-text-o"></i> Guardar Borrador');
                        $("#btnVentaGuardar").prop("disabled", false);
                        reHabilitar();
                    }
                });
            });
        });
    }

    function limpiarFormulario(esGuardadoExitoso = false) {
        if (esGuardadoExitoso) {
            if (PV.DraftManager && typeof PV.DraftManager.limpiarPestanaSinGuardar === "function") {
                PV.DraftManager.limpiarPestanaSinGuardar();
            }
        } else {
            var eraReadOnly = PV.Detalle && typeof PV.Detalle.isReadOnly === "function" && PV.Detalle.isReadOnly();
            var teniaDocEntry = !!(($("#hdfDocEntry").val() || "").trim() || ($("#hdfDocEntrySap").val() || "").trim());

            if (eraReadOnly || teniaDocEntry) {
                if (PV.DraftManager && typeof PV.DraftManager.limpiarPestanaSinGuardar === "function") {
                    PV.DraftManager.limpiarPestanaSinGuardar();
                }
            } else {
                if (PV.DraftManager && typeof PV.DraftManager.desvincularBorradorPestana === "function") {
                    PV.DraftManager.desvincularBorradorPestana();
                }
            }
        }

        PV.Detalle.setFormReadOnly(false);
        PV.confirmarGuardado();
        PV.Cliente.limpiarSeleccionCliente();

        $("#tab-logistica input:not(#txtLogisticaFechaEntrega), #tab-logistica textarea").val("");
        $("#tab-logistica select").each(function () {
            var $s = $(this);
            if ($s.attr("id") === "ddlLogisticaLugarEntrega") {
                $s.val("CENTRO");
            } else if ($s.attr("id") !== "ddlLogisticaHoraEntrega") {
                $s.val($s.find("option:first").val());
            }
        });
        $("#tab-financiero input, #tab-financiero textarea").val("");
        $("#tab-financiero select").each(function () {
            var $s = $(this);
            $s.val($s.attr("id") === "ddlFinancieroTipoComprobante" ? "01" : $s.find("option:first").val());
        });

        var usuarioSapCode = parseInt($("#hdfUsuarioSapCode").val(), 10) || 0;
        if (usuarioSapCode > 0) {
            $("#ddlVentaVendedor").val(usuarioSapCode);
        } else {
            $("#ddlVentaVendedor").val("-1");
        }
        $("#ddlVentaAlmacen, #ddlClienteListaPrecio").val(function () {
            return $(this).find("option:first").val();
        });

        var $tbody = $("#tblVentaDetalle tbody");
        $tbody.find("tr").each(function () {
            $(this).removeData("lotes");
        });
        $tbody.empty();
        PV.Detalle.agregarFilaDetalleVacia();
        PV.Detalle.recalcularTotales();

        $(".chk-nota-credito").prop("checked", false);
        $("#hdfDocEntry").val("");
        $("#hdfDocEntrySap").val("");
        $("#hdfDocStatusOriginal").val("");

        $("#txtVentaFechaAtencion, #txtLogisticaFechaEntrega").each(function () {
            var fp = this._flatpickr;
            if (fp) {
                fp.set("minDate", "today");
                fp.setDate("today", true);
            }
        });

        if (PV.Catalogos && typeof PV.Catalogos.actualizarEstadoHorasEntrega === "function") {
            PV.Catalogos.actualizarEstadoHorasEntrega(true);
        }
        if (PV.Catalogos && typeof PV.Catalogos.actualizarEstadoLugarEnvio === "function") {
            PV.Catalogos.actualizarEstadoLugarEnvio({ esLimpieza: true });
        }
        if (PV.Detalle && typeof PV.Detalle.resetearFlete === "function") {
            PV.Detalle.resetearFlete(0);
        }

        if (PV.Core && typeof PV.Core.conmutarTab === "function") {
            PV.Core.conmutarTab("#tab-cliente");
        } else {
            $('a[href="#tab-cliente"]').tab("show");
        }
    }

    function enfocarCliente() {
        if (PV.Core && typeof PV.Core.conmutarTab === "function") {
            PV.Core.conmutarTab("#tab-cliente");
        } else {
            $('a[href="#tab-cliente"]').tab("show");
        }

        var $input = $("#txtClienteNombre");
        if ($input.length === 0) return;

        $input.removeAttr("tabindex").prop("disabled", false).prop("readonly", false);
        setTimeout(function () {
            $input.focus();
        }, 50);
    }

    function activarTabBusqueda() {
        if (PV.Core && typeof PV.Core.conmutarTab === "function") {
            PV.Core.conmutarTab("#tab-1");
        } else {
            $('a[href="#tab-1"]').tab("show");
        }
        if (typeof buscarVentas === "function") {
            buscarVentas();
        }
    }

    var _workbookExcel = null;
    var _datosExcel = [];

    function abrirModalImportarExcel() {
        if (!validarClienteSeleccionadoParaDetalle()) return;
        if (PV.Utils.modalAbierto("#modalImportarExcel")) return;
        _workbookExcel = null;
        _datosExcel = [];
        $("#fileImportarExcel").val("");
        $("#lblArchivoExcel").text("Seleccionar archivo...");
        $("#ddlImportarHoja").empty().append('<option value="">-- Seleccionar hoja --</option>');
        $("#divSeleccionHoja").hide();
        $("#divVistaPrevia").hide();
        $("#tblVistaPreviaExcel tbody").empty();
        $("#lblTotalFilasExcel").text("");
        $("#modalImportarExcel").modal("show");
    }

    function procesarArchivoExcel(input) {
        var archivo = input.files[0];
        if (!archivo) return;

        $("#lblArchivoExcel").text(archivo.name);
        $("#divVistaPrevia").hide();
        $("#tblVistaPreviaExcel tbody").empty();
        _datosExcel = [];

        var reader = new FileReader();
        reader.onload = function (e) {
            try {
                var data = new Uint8Array(e.target.result);
                _workbookExcel = XLSX.read(data, { type: "array" });

                var hojas = _workbookExcel.SheetNames;

                var $ddl = $("#ddlImportarHoja");
                $ddl.empty().append('<option value="">-- Seleccionar hoja --</option>');
                hojas.forEach(function (nombre) {
                    $ddl.append('<option value="' + nombre + '">' + nombre + '</option>');
                });

                if (hojas.length === 1) {
                    $ddl.val(hojas[0]);
                    $("#divSeleccionHoja").hide();
                    cargarHojaExcel();
                } else {
                    $("#divSeleccionHoja").show();
                }
            } catch (err) {
                Swal.fire({ type: "error", title: "Error al leer archivo", text: err.message });
            }
        };
        reader.readAsArrayBuffer(archivo);
    }

    function cargarHojaExcel() {
        var nombreHoja = $("#ddlImportarHoja").val();
        if (!_workbookExcel || !nombreHoja) return;

        var sheet = _workbookExcel.Sheets[nombreHoja];
        var json = XLSX.utils.sheet_to_json(sheet, { header: 1 });

        _datosExcel = [];
        for (var i = 1; i < json.length; i++) {
            var fila = json[i];
            var codigo = (fila[0] || "").toString().trim();
            var cantidad = parseFloat(fila[2]) || 0;

            if (codigo && cantidad > 0) {
                _datosExcel.push({ codigo: codigo, cantidad: cantidad, fila: i + 1 });
            }
        }

        var $tbody = $("#tblVistaPreviaExcel tbody").empty();
        var maxVista = Math.min(_datosExcel.length, 10);
        for (var j = 0; j < maxVista; j++) {
            var item = _datosExcel[j];
            $tbody.append(
                '<tr><td class="text-center">' + item.fila + '</td>' +
                '<td>' + item.codigo + '</td>' +
                '<td class="text-right">' + item.cantidad + '</td></tr>'
            );
        }

        $("#lblTotalFilasExcel").text("Total de filas a importar: " + _datosExcel.length +
            (_datosExcel.length > 10 ? " (mostrando primeras 10)" : ""));
        $("#divVistaPrevia").show();
    }

    function importarArticulosExcel() {
        if (PV.Utils._procesando) return;
        if (_datosExcel.length === 0) {
            Swal.fire({ type: "warning", title: "Sin datos", text: "No hay filas válidas para importar." });
            return;
        }

        var listaPrecio = $("#ddlClienteListaPrecio").val();
        var almacen = $("#ddlVentaAlmacen").val();
        var cliente = ($("#txtClienteCodigo").val() || "").trim();

        if (!listaPrecio || !almacen) {
            Swal.fire({ type: "warning", title: "Datos requeridos", text: "Debe seleccionar una lista de precios y un almacén." });
            return;
        }

        $("#modalImportarExcel").modal("hide");
        PV.Utils._procesando = true;

        var total = _datosExcel.length;
        PV.Utils.mostrarModalProgreso("Importando artículos...", "Consultando artículos desde SAP...", total);

        var itemsParaConsultar = _datosExcel.map(function (it) {
            return {
                CodigoArticulo: it.codigo,
                CodigoUmd: null
            };
        });

        var codigosEnDetalle = {};
        $("#tblVentaDetalle tbody tr").each(function () {
            var c = ($(this).attr("data-itemcode") || "").trim().toUpperCase();
            if (c) codigosEnDetalle[c] = true;
        });
        var codigosImportadosExcel = {};

        PV.Detalle.cargarDetalleArticulosVentaBatch(itemsParaConsultar, listaPrecio, almacen, cliente, function (dictResultados) {
            var exitosos = 0;
            var errores = [];
            var index = 0;
            var batchSize = 10;

            function procesarLoteExcel() {
                var limite = Math.min(index + batchSize, total);
                for (; index < limite; index++) {
                    var itemActual = _datosExcel[index];
                    var codUpper = (itemActual.codigo || "").toUpperCase();
                    var data = dictResultados[codUpper];

                    if (codigosEnDetalle[codUpper]) {
                        errores.push({
                            fila: itemActual.fila,
                            codigo: itemActual.codigo,
                            esDuplicado: true,
                            error: codigosImportadosExcel[codUpper]
                                ? "Artículo duplicado en Excel (se importó solo la primera ocurrencia)"
                                : "Artículo duplicado (ya existe en el detalle)"
                        });
                        continue;
                    }

                    if (data && data.ARTICULO) {
                        var checkControlado = validarArticuloControlado(data.ARTICULO.TIPO_CONTROLADO);
                        if (!checkControlado.autorizado) {
                            errores.push({
                                fila: itemActual.fila,
                                codigo: itemActual.codigo,
                                error: "No autorizado en dirección de envío (" + checkControlado.tipoNombre + ")"
                            });
                            continue;
                        }

                        var $filaVacia = $("#tblVentaDetalle tbody tr").filter(function () {
                            return !$(this).attr("data-itemcode");
                        }).first();

                        if ($filaVacia.length === 0) {
                            $filaVacia = PV.Detalle.agregarFilaDetalleVacia();
                        }

                        PV.Detalle.llenarFilaDetalleDesdeDetalleVenta($filaVacia, data, {
                            cantidad: itemActual.cantidad,
                            mantenerFoco: true,
                            omitirAsegurarFilaFinal: true,
                            omitirRecalcularTotales: true,
                            omitirFechasVencimientoAjax: true,
                            omitirFraccionadoAjax: true
                        });
                        codigosEnDetalle[codUpper] = true;
                        codigosImportadosExcel[codUpper] = true;
                        exitosos++;
                    } else {
                        errores.push({
                            fila: itemActual.fila,
                            codigo: itemActual.codigo,
                            error: "Artículo no encontrado"
                        });
                    }
                }

                PV.Utils.actualizarModalProgreso(index, total, _datosExcel[index - 1] ? _datosExcel[index - 1].codigo : "");

                if (index < total) {
                    setTimeout(procesarLoteExcel, 10);
                } else {
                    PV.Utils.actualizarModalProgreso(total, total, "Completado");
                    PV.Detalle.recalcularTotales();
                    PV.Detalle.agregarFilaDetalleVacia();
                    PV.Utils.cerrarModalProgreso(400, function () {
                        finalizarImportacion(exitosos, errores);
                    });
                }
            }

            procesarLoteExcel();
        }, function (xhr) {
            PV.Utils._procesando = false;
            PV.Utils.cerrarModalProgreso(100);
            Swal.fire({
                type: "error",
                title: "Error al importar",
                text: "No se pudieron obtener los datos de los artículos desde SAP."
            });
        });
    }

    function finalizarImportacion(exitosos, errores) {
        PV.Utils._procesando = false;
        if (Swal.isVisible()) Swal.close();

        if (errores.length === 0) {
            Swal.fire({
                type: "success",
                title: "Importación completada",
                html: "Se importaron <strong>" + exitosos + "</strong> artículos correctamente.",
                confirmButtonText: "Aceptar"
            });
        } else {
            var htmlErrores = '<div style="max-height:300px;overflow:auto;text-align:left">';
            htmlErrores += '<p><strong>Importados:</strong> ' + exitosos + ' | <strong>Con observaciones / errores:</strong> ' + errores.length + '</p>';
            htmlErrores += '<table class="table table-sm table-bordered table-striped mb-0" style="font-size:12px">';
            htmlErrores += '<thead><tr style="background-color:#1ab394;color:white;"><th style="background-color:#1ab394;color:white;width:60px;text-align:center;border-color:#16987e;">Fila</th><th style="background-color:#1ab394;color:white;border-color:#16987e;">Código</th><th style="background-color:#1ab394;color:white;border-color:#16987e;">Observación</th></tr></thead><tbody>';
            errores.forEach(function (e) {
                if (e.esDuplicado) {
                    htmlErrores += '<tr style="background-color:#fcf8e3;"><td class="text-center"><b>' + e.fila + '</b></td><td><b>' + e.codigo + '</b></td><td><span class="label label-warning" style="font-size:11px;">DUPLICADO</span> <span style="color:#8a6d3b;font-weight:600;">' + e.error + '</span></td></tr>';
                } else {
                    htmlErrores += '<tr><td class="text-center">' + e.fila + '</td><td><b>' + e.codigo + '</b></td><td class="text-danger">' + e.error + '</td></tr>';
                }
            });
            htmlErrores += '</tbody></table></div>';

            Swal.fire({
                type: "warning",
                title: "Importación con observaciones",
                html: htmlErrores,
                confirmButtonText: "Aceptar",
                width: 600
            });
        }

        PV.Detalle.recalcularTotales();
    }

    return {
        inicializar: inicializar,
        validarCabeceraVenta: validarCabeceraVenta,
        guardarVenta: guardarVenta,
        guardarBorrador: guardarBorrador,
        validarClienteSeleccionadoParaDetalle: validarClienteSeleccionadoParaDetalle,
        validarArticuloControlado: validarArticuloControlado,
        mostrarAlertaControladosNoAutorizados: mostrarAlertaControladosNoAutorizados,
        validarControladosEnDetalle: validarControladosEnDetalle,
        revalidarControladosEnDetalle: revalidarControladosEnDetalle,
        validarCompatibilidadLugarEntregaYFormaPago: validarCompatibilidadLugarEntregaYFormaPago
    };

})();
