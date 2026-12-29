namespace BE.PuntoVenta;

public class ProductoVentaContadoDTO
{
    public int ID_PRODUCTO_VENTA_CONTADO { get; set; }
    public string? ITEMCODE { get; set; }
    public string? ARTICULO { get; set; }
    public bool ESTADO { get; set; }
    public int? USUARIO_CREACION { get; set; }
    public string? FECHAHORA_CREACION { get; set; }
    public int? USUARIO_MODIFICACION { get; set; }
    public string? FECHAHORA_MODIFICACION { get; set; }
}

public class ProductoVentaContadoFiltroDTO
{
    public string? CRITERIO { get; set; }
    public bool? ESTADO { get; set; }
}

public class ProductoVentaContadoIdDTO
{
    public int ID_PRODUCTO_VENTA_CONTADO { get; set; }
}

public class ProductoVentaContadoGuardarDTO
{
    public int ID_PRODUCTO_VENTA_CONTADO { get; set; }
    public string ITEMCODE { get; set; } = string.Empty;
    public string? DESCRIPCION_SAP { get; set; }
    public bool ESTADO { get; set; }
    public int USUARIO { get; set; }
}
