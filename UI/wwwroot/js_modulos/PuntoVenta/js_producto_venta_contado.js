$(document).ready(function () {

    var tblProductos = null;
    var _articuloSeleccionado = false;

    var _puedeGestionar = (function () {
        if (!window.PERMISOS_PV) return true;
        if (typeof window.PERMISOS_PV.puedeProductoVentaContadoGestionar === 'boolean') {
            return window.PERMISOS_PV.puedeProductoVentaContadoGestionar;
        }
        if (typeof window.PERMISOS_PV.PuedeProductoVentaContadoGestionar === 'boolean') {
            return window.PERMISOS_PV.PuedeProductoVentaContadoGestionar;
        }
        return true;
    })();

    if (!_puedeGestionar) {
        $('#imgmas, #btnnuevo').hide();
    }

    inicializarTabla();
    registrarEventos();
    $('#txtBuscarArticulo').focus();

    function inicializarTabla() {
        tblProductos = $('#tabla').DataTable({
            data: [],
            columns: [
                { data: "ID_PRODUCTO_VENTA_CONTADO", title: "ID", width: "50px", visible: false },
                { data: "ITEMCODE", title: "CÓDIGO", width: "120px" },
                { data: "ARTICULO", title: "DESCRIPCIÓN ARTÍCULO" },
                {
                    data: "ESTADO", title: "ESTADO", className: "text-center", width: "100px",
                    render: function (data) {
                        return data
                            ? '<span class="badge badge-primary">ACTIVO</span>'
                            : '<span class="badge badge-danger">INACTIVO</span>';
                    }
                },
                { data: "FECHAHORA_CREACION", title: "FECHA CREACIÓN", className: "text-center", width: "150px" },
                {
                    data: "FECHAHORA_MODIFICACION", title: "FECHA MODIFICACIÓN", className: "text-center", width: "150px",
                    render: function (data) { return data ? data : '-'; }
                },
                {
                    data: null, title: "EDITAR", className: "text-center", width: "60px",
                    visible: _puedeGestionar,
                    render: function () {
                        return '<img src="../img/editar_2.png" class="btnEditar" style="width:20px;height:20px;cursor:pointer;" title="Editar estado" />';
                    }
                },
                {
                    data: "ESTADO", title: "INACTIVAR", className: "text-center", width: "70px",
                    visible: _puedeGestionar,
                    render: function (data) {
                        if (data) {
                            return '<img src="../img/eliminar.png" class="btnEliminar" style="width:20px;height:20px;cursor:pointer;" title="Inactivar" />';
                        }
                        return '<img src="../img/eliminar.png" style="width:20px;height:20px;opacity:0.3;cursor:not-allowed;" title="Registro inactivo" />';
                    }
                }
            ],
            language: {
                url: "/js/plugins/dataTables/Spanish.js"
            },
            pageLength: 10,
            order: [[1, "asc"]]
        });
    }

    function registrarEventos() {
        $('#btnbuscar').on('click', function () { BUSCAR(); });

        $('#txtBuscarArticulo').on('keypress', function (e) {
            if (e.which === 13) { e.preventDefault(); BUSCAR(); }
        });

        $('.btn-clear-input').on('click', function () {
            $(this).closest('.input-clear').find('input').val('').focus();
        });

        $('#btnnuevo').on('click', function () { NUEVO(); });
        $('#btnGuardar').on('click', function () { GUARDAR(); });

        $('#tabla').on('click', '.btnEditar', function () {
            var data = tblProductos.row($(this).closest('tr')).data();
            if (data) EDITAR(data.ID_PRODUCTO_VENTA_CONTADO);
        });

        $('#tabla').on('click', '.btnEliminar', function () {
            var data = tblProductos.row($(this).closest('tr')).data();
            if (data) ELIMINAR(data.ID_PRODUCTO_VENTA_CONTADO, data.ITEMCODE);
        });

        $('.btn-clear-modal-articulo').on('click', function () {
            _articuloSeleccionado = false;
            $('#txtModalArticulo').val('').prop('disabled', false).focus();
            $('#txtModalDescripcion').val('');
        });

        $('#modalProductoVentaContado').on('hidden.bs.modal', function () {
            limpiarModal();
        });

        inicializarAutocompleteArticuloModal();
    }

    function inicializarAutocompleteArticuloModal() {
        $(".autocomplete-articulo-modal").autocomplete({
            minLength: 3,
            delay: 300,
            source: function (request, response) {
                $.ajax({
                    url: '/PuntoVenta/Buscar_ArticuloSap',
                    type: 'GET',
                    data: { criterioBusqueda: request.term },
                    success: function (data) {
                        response($.map(data, function (item) {
                            return {
                                label: item.CODIGO + ' - ' + item.DESCRIPCION,
                                value: item.CODIGO,
                                data: item
                            };
                        }));
                    }
                });
            },
            focus: function () { return false; },
            select: function (event, ui) {
                var a = ui.item.data;
                _articuloSeleccionado = true;
                $("#txtModalArticulo").val(a.CODIGO).prop('disabled', true);
                $("#txtModalDescripcion").val(a.DESCRIPCION);
                return false;
            }
        }).on('input', function () {
            _articuloSeleccionado = false;
        });
    }

    function BUSCAR() {
        var estadoVal = $('#ddlEstado').val();
        var filtro = {
            CRITERIO: $('#txtBuscarArticulo').val().trim() || null,
            ESTADO: estadoVal === "" ? null : (estadoVal === "1")
        };

        $.ajax({
            url: '/PuntoVenta/Buscar_ProductosVentaContado',
            type: 'POST',
            contentType: 'application/json; charset=utf-8',
            data: JSON.stringify(filtro),
            beforeSend: function () { $('body').addClass('loading'); },
            success: function (data) {
                $('#contenedorTabla').show();
                tblProductos.clear().rows.add(data || []).draw();
            },
            error: function (xhr) {
                var msg = (xhr.responseJSON && xhr.responseJSON.error) ? xhr.responseJSON.error : 'Error al consultar productos.';
                toastr.error(msg);
            },
            complete: function () { $('body').removeClass('loading'); }
        });
    }

    function NUEVO() {
        limpiarModal();
        $('#tituloModal').html('<strong>Nuevo Producto Venta Contado</strong>');
        $('#divModalEstado').hide();
        $('#modalProductoVentaContado').modal('show');
    }

    function EDITAR(id) {
        $.ajax({
            url: '/PuntoVenta/Obtener_ProductoVentaContado',
            type: 'POST',
            contentType: 'application/json; charset=utf-8',
            data: JSON.stringify({ ID_PRODUCTO_VENTA_CONTADO: id }),
            beforeSend: function () { $('body').addClass('loading'); },
            success: function (item) {
                limpiarModal();
                $('#txtIdProductoVentaContado').val(item.ID_PRODUCTO_VENTA_CONTADO);
                $('#txtModalArticulo').val(item.ITEMCODE).prop('disabled', true);
                $('#txtModalDescripcion').val(item.ARTICULO || '');
                $('#ddlModalEstado').val(item.ESTADO ? 'true' : 'false');
                $('#divModalEstado').show();
                $('.btn-clear-modal-articulo').prop('disabled', true);
                $('#tituloModal').html('<strong>Editar Estado - Producto Venta Contado</strong>');
                $('#modalProductoVentaContado').modal('show');
            },
            error: function () {
                toastr.error('No se pudo obtener el registro.');
            },
            complete: function () { $('body').removeClass('loading'); }
        });
    }

    function GUARDAR() {
        var id = parseInt($('#txtIdProductoVentaContado').val(), 10) || 0;
        var itemcode = ($('#txtModalArticulo').val() || '').trim();
        var descripcion = ($('#txtModalDescripcion').val() || '').trim();
        var usuario = parseInt($.session.get('SESSION_ID_USUARIO'), 10) || 0;

        if (id === 0) {
            if (!itemcode || !_articuloSeleccionado) {
                toastr.warning('Debe seleccionar un artículo válido de la lista SAP.');
                return;
            }
            $.ajax({
                url: '/PuntoVenta/Insertar_ProductoVentaContado',
                type: 'POST',
                contentType: 'application/json; charset=utf-8',
                data: JSON.stringify({
                    ID_PRODUCTO_VENTA_CONTADO: 0,
                    ITEMCODE: itemcode,
                    DESCRIPCION_SAP: descripcion,
                    ESTADO: true,
                    USUARIO: usuario
                }),
                beforeSend: function () { $('body').addClass('loading'); },
                success: function (res) {
                    toastr.success((res && res.mensaje) ? res.mensaje : 'Producto agregado correctamente.');
                    $('#modalProductoVentaContado').modal('hide');
                    BUSCAR();
                },
                error: function (xhr) {
                    var msg = (xhr.responseJSON && xhr.responseJSON.error) ? xhr.responseJSON.error : 'Error al guardar.';
                    toastr.error(msg);
                },
                complete: function () { $('body').removeClass('loading'); }
            });
        } else {
            var estado = $('#ddlModalEstado').val() === 'true';
            $.ajax({
                url: '/PuntoVenta/Actualizar_ProductoVentaContado',
                type: 'POST',
                contentType: 'application/json; charset=utf-8',
                data: JSON.stringify({
                    ID_PRODUCTO_VENTA_CONTADO: id,
                    ITEMCODE: itemcode,
                    ESTADO: estado,
                    USUARIO: usuario
                }),
                beforeSend: function () { $('body').addClass('loading'); },
                success: function (res) {
                    toastr.success((res && res.mensaje) ? res.mensaje : 'Estado actualizado correctamente.');
                    $('#modalProductoVentaContado').modal('hide');
                    BUSCAR();
                },
                error: function (xhr) {
                    var msg = (xhr.responseJSON && xhr.responseJSON.error) ? xhr.responseJSON.error : 'Error al actualizar.';
                    toastr.error(msg);
                },
                complete: function () { $('body').removeClass('loading'); }
            });
        }
    }

    function ELIMINAR(id, itemcode) {
        swal({
            title: "¿Inactivar artículo?",
            text: "El artículo " + (itemcode || "") + " quedará en estado INACTIVO.",
            type: "warning",
            showCancelButton: true,
            confirmButtonColor: "#ed5565",
            confirmButtonText: "Sí, inactivar",
            cancelButtonText: "Cancelar"
        }).then(function (result) {
            if (!result.value && result !== true) return;
            $.ajax({
                url: '/PuntoVenta/Eliminar_ProductoVentaContado',
                type: 'POST',
                contentType: 'application/json; charset=utf-8',
                data: JSON.stringify({ ID_PRODUCTO_VENTA_CONTADO: id }),
                beforeSend: function () { $('body').addClass('loading'); },
                success: function (res) {
                    toastr.success((res && res.mensaje) ? res.mensaje : 'Registro inactivado.');
                    BUSCAR();
                },
                error: function (xhr) {
                    var msg = (xhr.responseJSON && xhr.responseJSON.error) ? xhr.responseJSON.error : 'Error al inactivar.';
                    toastr.error(msg);
                },
                complete: function () { $('body').removeClass('loading'); }
            });
        });
    }

    function limpiarModal() {
        _articuloSeleccionado = false;
        $('#txtIdProductoVentaContado').val('0');
        $('#txtModalArticulo').val('').prop('disabled', false);
        $('#txtModalDescripcion').val('');
        $('#ddlModalEstado').val('true');
        $('.btn-clear-modal-articulo').prop('disabled', false);
    }
});
