# Descarga de XML del SII — investigación (no implementada)

Se eliminó `src/lib/sii/download-dtes.ts` y `src/app/actions/sii-download.ts`: la función `downloadReceivedDtes` siempre devolvía un error (`Exploración pendiente…`) y las dos actions no tenían ningún llamador. Queda aquí el registro verificado para no perderlo.

- El RCV (`www4`) solo da totales y listado: no expone XML, ni con la Clave de la empresa ni con una persona autorizada.
- Los XML están en el "Sistema de Facturación Gratuito del SII" (MIPYME), y ahí hay que figurar como **usuario autorizado de ESE sistema** para la empresa (lista distinta de la del RCV).
- Verificado en vivo (oct 2026): una cuenta autorizada para el RCV (118 compras / 80 ventas) no tenía ninguna empresa en MIPYME y el "Respaldo de Información XML" devolvía 0 documentos.
- El login del SII acepta RUT+Clave Tributaria (automatizable) o ClaveÚnica (OIDC con segundo factor, solo interactivo).
- URLs exploradas: `https://www4.sii.cl/rfi/`, `https://www4.sii.cl/sfe/`, `https://www.sii.cl/servicios_online/3523-factura_electronica_adquirientes-3699.html`, `https://www.sii.cl/factura_electronica/factura_mercado/consulta_dte_recibidos.html`.

Hoy el camino que funciona es la carga manual del XML o del ZIP del "Respaldo de DTE" en `/facturas/importar`. La fuente automática es Defontana (`src/lib/defontana/client.ts`), no el SII.
