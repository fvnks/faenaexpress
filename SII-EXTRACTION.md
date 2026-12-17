# Extracción de Documentos del SII

## Problema actual

El login automático con credenciales guardadas del SII (`siiAutoLoginAction`) falla con el error:
> "Login con Clave por consola no completado (el formulario del SII no respondió o cambió)"

Esto sucede porque el SII cambia su interfaz y el login headless con Playwright deja de funcionar.

## Soluciones disponibles

### Opción 1: Login manual (recomendado si no funciona el automático)

1. Ve a **Importar** (`/facturas/importar`)
2. Usa el **formulario manual** (no el de credenciales guardadas)
3. Ingresa RUT y Clave Tributaria directamente
4. La sesión se guarda en `~/.sii/<companyId>/session.json`

### Opción 2: Script de extracción con RCV

Usa el script `scripts/sii-rcv-extractor.ts` que extrae documentos del RCV:

```bash
npx tsx --env-file=.env scripts/sii-rcv-extractor.ts \
  --empresa="mi-empresa" \
  --periodo="2024-01" \
  --lado="COMPRA"
```

Esto descargará:
- `~/.sii/mi-empresa/xmls/rcv_compra_2024-01.json`
- `~/.sii/mi-empresa/xmls/rcv_compra_2024-01.csv`

### Opción 3: Script alternativo con descarga de XMLs

Para descargar XMLs de cada documento:

```bash
npx tsx --env-file=.env scripts/extract-sii-docs.ts \
  --empresa="mi-empresa" \
  --periodo="2024-01" \
  --lado="COMPRA"
```

### Opción 4: Solo extracción RCV (sin XML)

Si solo necesitas el listado de documentos sin XML:

```bash
npx tsx --env-file=.env scripts/extract-sii-docs.ts \
  --empresa="mi-empresa" \
  --periodo="2024-01" \
  --solo-rcv
```

## Pasos para tener éxito

### 1. Iniciar sesión manualmente (obligatorio)

Antes de usar cualquier script, **inicia sesión manualmente** desde la web:

1. Ve a `/facturas/importar`
2. Usa el formulario con RUT y Clave Tributaria
3. La sesión queda guardada en `~/.sii/<companyId>/session.json`

### 2. Verificar que la sesión existe

```bash
ls ~/.sii/<companyId>/session.json
```

### 3. Ejecutar el script

```bash
npx tsx --env-file=.env scripts/sii-rcv-extractor.ts --empresa="<companyId>" --periodo="2024-01" --lado="COMPRA"
```

## Estructura de los archivos generados

```
~/.sii/<companyId>/xmls/
├── rcv_compra_2024-01.json    # Listado completo con metadatos
├── rcv_compra_2024-01.csv     # Formato para Excel/Spreadsheets
├── rcv_venta_2024-01.json
├── rcv_venta_2024-01.csv
└── portal-debug.png           # Captura de depuración (borrar después)
```

## Importante: Limitaciones del SII

1. **XML individual**: El SII no ofrece API para descargar XMLs en masa. Hay que descargarlos uno por uno o usando scrapers.

2. **RCV como respaldo**: El "Respaldo de DTE" del SII permite descargar listados oficiales, pero:
   - No incluye todos los campos del XML
   - No incluye detalle de ítems (solo totales)
   - No incluye el XML completo

3. **XMLs en MIPYME**: Para descargar XMLs reales necesitas:
   - Ser usuario autorizado de MIPYME
   - La cuenta no es lo mismo que la del RCV
   - Descarga manual por documento

## Recomendación

1. **Primero**: Usa el RCV para verificar qué documentos deben estar
2. **Segundo**: Si necesitas XMLs, descarga manualmente desde el portal del SII o usa un script de automatización
3. **Tercero**: Considera servicios de terceros que ofrecen API del SII con suscripciones pagas

## Alternativas pagas (si el manual no sirve)

| Servicio | Precio | Límite gratis | Notas |
|---------|--------|---------------|-------|
| webFactura | $15-50/mes | 50 docs/mes | API REST + XML |
| ApiPyme | $20-100/mes | Sin límite | Datos en tiempo real |
| SimpleAPI | $25-75/mes | 100 docs/mes | Especializado SII |
| Tupana.ai | $30-150/mes | 200 ops/mes | SDK completo |

## Troubleshooting

### Error "No hay sesión del SII"

Solución: Inicia sesión manualmente desde `/facturas/importar` y usa el formulario manual (no credenciales guardadas).

### Error "La sesión del SII expiró"

Solución: Vuelve a iniciar sesión manualmente. Las credenciales guardadas pueden caducar.

### RCV vacío o sin documentos

Verifica:
- El período es correcto (formato AAAA-MM)
- La empresa tiene documentos en ese período
- Usa el lado correcto (COMPRA o VENTA)

### XMLs no se descargan

Esto es normal: el SII no permite descarga masiva de XML. Necesitas:
- Descargar individualmente desde el portal
- O usar servicios de terceros con acceso a MIPYME
## Login automático al arrancar

El entrypoint del contenedor ejecuta `pnpm sii:auto-login` después de `db:deploy` y del seed.
Para cada empresa con credenciales guardadas cifradas en Configuración, abre sesión con el mismo
login headless de la web y escribe `/app/.sii/auto-login.json` con el resultado por empresa.
Si falla (cambio del formulario del SII, clave vencida o falta `SII_SECRET_KEY`), el deploy sigue
y `/facturas/importar` muestra el aviso con el error para iniciar sesión a mano.
