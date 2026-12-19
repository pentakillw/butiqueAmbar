import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Cliente Supabase privilegiado (Service Role) para uso exclusivo en servidor:
 * - Webhooks entrantes de Mercado Pago (sin cookies de usuario)
 * - Operaciones atómicas POS que requieren saltar RLS de manera controlada
 *
 * IMPORTANTE: Nunca importar este archivo desde Client Components.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createSupabaseAdminClient(): SupabaseClient<any, "public", any> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url) {
    throw new Error("Falta la variable de entorno NEXT_PUBLIC_SUPABASE_URL.");
  }

  if (!serviceRoleKey) {
    throw new Error(
      "Falta la variable de entorno SUPABASE_SERVICE_ROLE_KEY en el servidor (requerida para webhooks y transacciones POS seguras)."
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Obtiene un cliente de servidor para rutas autenticadas del POS.
 * Si existe SUPABASE_SERVICE_ROLE_KEY usa admin client (después de verificar sesión),
 * de lo contrario cae al cliente autenticado por cookies (que tiene políticas RLS de admin).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getAuthenticatedPosDbClient(): Promise<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any, "public", any>;
  userEmail: string;
  userId: string;
} | null> {
  const serverSupabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await serverSupabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseAdminClient()
    : // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (serverSupabase as unknown as SupabaseClient<any, "public", any>);

  return {
    db,
    userEmail: user.email ?? "admin@boutiqueambar.mx",
    userId: user.id,
  };
}
