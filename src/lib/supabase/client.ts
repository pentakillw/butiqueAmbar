import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/domain/types/database.types";

export type AppSupabaseClient = ReturnType<typeof createBrowserClient<Database>>;

let browserClient: AppSupabaseClient | null = null;

function getSupabaseEnv(): { readonly url: string; readonly anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Faltan las variables de entorno NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }

  return { url, anonKey };
}

export function createSupabaseBrowserClient(): AppSupabaseClient {
  if (browserClient) {
    return browserClient;
  }

  const { url, anonKey } = getSupabaseEnv();
  const client = createBrowserClient<Database>(url, anonKey);
  browserClient = client;
  return client;
}
