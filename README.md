# Boutique Ámbar

Aplicación web de catálogo, punto de venta (POS), inventario, finanzas y administración para **Boutique Ámbar**, construida con Next.js 15, React 19, Tailwind CSS v4 y Supabase.

## Requisitos previos

- Node.js 20 o superior
- `pnpm`
- Proyecto de Supabase configurado con los scripts de la carpeta `supabase/`

## Desarrollo local

1. Instala las dependencias:

```bash
pnpm install
```

2. Crea tu archivo `.env.local` a partir de `.env.example`:

```bash
cp .env.example .env.local
```

3. Completa las variables de entorno en `.env.local`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_WHATSAPP_STORE_NUMBER`
- `NEXT_PUBLIC_STORE_NAME`

4. Inicia el servidor de desarrollo:

```bash
pnpm dev
```

## Scripts disponibles

- `pnpm dev`: Inicia el servidor de desarrollo.
- `pnpm build`: Genera el build de producción.
- `pnpm start`: Ejecuta el build de producción localmente.
- `pnpm typecheck`: Verifica los tipos de TypeScript.
- `pnpm lint`: Ejecuta ESLint.

## Despliegue en Vercel desde GitHub

1. Entra a [Vercel](https://vercel.com/new) e importa el repositorio `pentakillw/butiqueAmbar`.
2. Vercel detectará automáticamente Next.js y la configuración de `vercel.json` (`pnpm install --frozen-lockfile` y `pnpm build`).
3. En **Environment Variables**, agrega las mismas variables definidas en `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_WHATSAPP_STORE_NUMBER`
   - `NEXT_PUBLIC_STORE_NAME`
4. Haz clic en **Deploy**.
5. Cada vez que subas cambios a la rama `main` (`git push`), Vercel desplegará automáticamente la nueva versión.
6. En tu proyecto de Supabase (**Authentication → URL Configuration**), recuerda agregar la URL de producción de Vercel en **Site URL** y **Redirect URLs** para que el inicio de sesión del panel `/admin` funcione correctamente.
