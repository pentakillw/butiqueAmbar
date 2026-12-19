# Guía de Configuración y Pruebas — POS Unificado + Mercado Pago Point Smart 2

## 1. Migración de Base de Datos (Supabase)

Ejecuta el script SQL [supabase/pos_checkout_point_migration.sql](../supabase/pos_checkout_point_migration.sql) en el **SQL Editor** de Supabase (después de `schema.sql` y `pos_finance_migration.sql`).

Este script agrega:
- Columnas opcionales `size` y `color` a `products`.
- Tablas: `pos_orders`, `pos_order_items`, `payments`, `inventory_movements`, `point_devices`, `reconciliation_alerts`.
- Funciones RPC atómicas: `create_pos_order_pending` y `finalize_pos_order_paid_atomic` (con bloqueo `FOR UPDATE` e idempotencia estricta para nunca descontar stock dos veces).

---

## 2. Cómo obtener las credenciales de Mercado Pago Point Smart 2

1. **`MP_ACCESS_TOKEN` y `MP_PUBLIC_KEY`**
   - Ingresa a [Mercado Pago Developers](https://www.mercadopago.com.mx/developers/panel/app) -> **Tus integraciones** -> crea o selecciona tu aplicación -> **Credenciales de producción** (o **Credenciales de prueba** para `SANDBOX`).
2. **`MP_USER_ID` (o `MP_COLLECTOR_ID`)**
   - Consulta tu cuenta con tu Access Token:
     ```bash
     curl -H "Authorization: Bearer $MP_ACCESS_TOKEN" https://api.mercadopago.com/users/me
     ```
   - Copia el campo numérico `"id"`.
3. **`MP_DEVICE_ID` (Terminal Point Smart 2)**
   - **No adivines el ID con el serial impreso.** Consúltalo con tu Access Token:
     ```bash
     curl -H "Authorization: Bearer $MP_ACCESS_TOKEN" https://api.mercadopago.com/point/integration-api/devices
     ```
   - Asegúrate de que la terminal esté vinculada en modo **`PDV`** (Integración) y copia el campo `"id"` (ej. `PAX_A910__SMARTPOS...`).
4. **`MP_WEBHOOK_SECRET`**
   - En Developers -> tu app -> **Webhooks** -> configura la URL pública HTTPS:
     `https://tu-dominio.com/api/webhooks/mercadopago`
   - Selecciona eventos de **Point Integration** / **Pagos** y guarda el **Secreto de firma** como `MP_WEBHOOK_SECRET`.
5. **Verificación en 1 clic**
   - Entra a `/admin/pos/checkout` y haz clic en **Diagnóstico Point** (llama a `GET /api/pos/point/health`, protegido por sesión admin). Verifica formato de variables y conectividad sin exponer secretos.

---

## 3. Guía Corta de Pruebas (Modo `POS_PAYMENT_MODE=MOCK`)

Con `POS_PAYMENT_MODE=MOCK` en `.env.local` puedes probar todos los escenarios críticos sin terminal física:

### A) Venta en Efectivo / Transferencia / Mixto
1. Abre `/admin/pos/checkout`, agrega productos, selecciona **Efectivo** o **Transferencia** y cobra.
2. Verifica que:
   - Se descuenta stock atómicamente y se registra en `inventory_movements`.
   - Se abre el **Ticket Unificado** (cambia entre **58mm** / **80mm**, imprime o comparte por **WhatsApp**).

### B) Simular Timeout en Point Smart 2
1. Agrega un producto, elige **Point Smart 2** y presiona **Enviar a Point Smart 2**.
2. En el modal de espera, presiona **Simular Timeout** (o cobra un monto terminado en `.99`).
3. Verifica que aparece la alerta de timeout y los **3 botones de respaldo** siguen disponibles:
   - **Cancelar intento**
   - **Reintentar envío** (usa `idempotency_key` para no duplicar cargos)
   - **Contingencia manual** (efectivo, transferencia o terminal manual externa con últimos 4 dígitos / autorización).

### C) Simular Cancelación + Pago Tardío (`late_approval`) sin doble descuento de stock
1. Crea una orden con **Point Smart 2** y anota el `Intento: MOCK-INTENT-XXXX` mostrado en el modal de espera.
2. Presiona **Cancelar intento** (o completa la venta con **Contingencia manual -> Efectivo**).
3. Observa el stock actual del producto.
4. Simula un webhook tardío de Mercado Pago aprobando ese intento cancelado:
   ```bash
   curl -X POST http://localhost:3000/api/webhooks/mercadopago \
     -H "Content-Type: application/json" \
     -d '{"mock_intent_id":"MOCK-INTENT-XXXX","mock_status":"approved"}'
   ```
5. Verifica:
   - La respuesta devuelve `"lateApprovalDetected": true` y un `alertId`.
   - El stock del producto **NO se descontó dos veces**.
   - Abre **Corte del Día** en `/admin/pos/checkout`: aparecerá la alerta en **Alertas de Conciliación y Pagos Tardíos** lista para marcar como **Reembolsado** o **Resuelto**.
