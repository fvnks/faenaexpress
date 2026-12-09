/**
 * Script de ayuda rápido para extracción del SII
 * Uso: npx tsx scripts/sii-help.ts
 */

console.log(`
╔═══════════════════════════════════════════════════════════════╗
║            EXTRACCIÓN DE DOCUMENTOS DEL SII                   ║
║                    (Chile - Hace parte del proyecto)        ║
╚═══════════════════════════════════════════════════════════════╝

🔧 PROBLEMA ACTUAL:
   El login automático con credenciales guardadas FALLA con:
   "Login con Clave por consola no completado (el formulario del SII no respondió)"

✅ SOLUCIÓN RÁPIDA (Manual - más confiable):

   1. Ve a /facturas/importar en tu navegador
   2. Usa el FORMULARIO MANUAL (no "Iniciar sesión con credenciales guardadas")
   3. Introduce RUT y Clave Tributaria
   4. El RCV se descargará y podrás importarlo

📦 OPCIONES DE EXTRACCIÓN:

   ┌─────────────────────────────────────────────────────────────────────┐
   │ Opción 1: RCV con script (sin XMLs)                                │
   │ $ pnpm sii:rcv --empresa="mi-empresa" --periodo="2024-01" --lado="COMPRA" │
   └─────────────────────────────────────────────────────────────────────┘

   Resultado:
   - ~/.sii/mi-empresa/xmls/rcv_compra_2024-01.json
   - ~/.sii/mi-empresa/xmls/rcv_compra_2024-01.csv

   ┌─────────────────────────────────────────────────────────────────────┐
   │ Opción 2: RCV + intento de XMLs                                    │
   │ $ pnpm sii:extract --empresa="mi-empresa" --periodo="2024-01"    │
   └─────────────────────────────────────────────────────────────────────┘

   ┌─────────────────────────────────────────────────────────────────────┐
   │ Opción 3: Solo RCV (más rápido)                                    │
   │ $ pnpm sii:extract --empresa="mi-empresa" --periodo="2024-01" --solo-rcv │
   └─────────────────────────────────────────────────────────────────────┘

🔑 PASOS OBLIGATORIOS ANTES DE USAR LOS SCRIPTS:

   1. Inicia sesión MANUALMENTE desde /facturas/importar
   2. Usa el formulario con RUT + Clave Tributaria (NO credenciales guardadas)
   3. La sesión se guardará en: ~/.sii/<empresa>/session.json
   4. Verifica: ls ~/.sii/mi-empresa/session.json

📝 EJEMPLO COMPLETO:

   # 1. Iniciando sesión (manual - OBLIGATORIO)
   #    Ve a http://localhost:3000/facturas/importar
   #    Usa el formulario manual

   # 2. Verificar sesión
   ls ~/.sii/mi-empresa/session.json

   # 3. Extraer compras de enero 2024
   pnpm sii:rcv --empresa="mi-empresa" --periodo="2024-01" --lado="COMPRA"

   # 4. Extraer ventas
   pnpm sii:rcv --empresa="mi-empresa" --periodo="2024-01" --lado="VENTA"

   # 5. Ambos
   pnpm sii:rcv --empresa="mi-empresa" --periodo="2024-01"

📊 ARCHIVOS GENERADOS:

   ~/.sii/mi-empresa/xmls/
   ├── rcv_compra_2024-01.json  (listado completo)
   ├── rcv_compra_2024-01.csv   (para Excel)
   ├── rcv_venta_2024-01.json
   └── rcv_venta_2024-01.csv

⚠️  LÍMITES DEL SII (oficiales):

   • No hay API oficial gratuita para descarga masiva
   • Los XML se deben descargar uno por uno desde el portal
   • El RCV es el más completo sin necesidad de XML

💡 RECOMENDACIÓN:

   Para extracción automática de XMLs con alta fiabilidad, considera:
   - webFactura.cl ($15-50/mes)
   - ApiPyme.cl ($20-100/mes)
   - SimpleAPI.cl ($25-75/mes)

Estos servicios ofrecen API REST con:
   ✅ Descarga masiva de XMLs
   ✅ Sin necesidad de Playwright/Chromium
   ✅ Datos en tiempo real
   ✅ Soporte técnico

🗑  LIMPIAR SESIONES ANTIGUAS:

   Si el login manual dejó cookies corruptas:
   rm -rf ~/.sii/mi-empresa/

╔═════════════════════════════════════════════════════════════════════╗
║ ¿Problemas? Usa el método MANUAL desde Importar → RCV                ║
╚═════════════════════════════════════════════════════════════════════╝
`);