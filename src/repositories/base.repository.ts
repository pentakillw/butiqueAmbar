import type { PostgrestError } from "@supabase/supabase-js";
import type { AppSupabaseClient } from "@/lib/supabase/client";

export class RepositoryError extends Error {
  public readonly code?: string;
  public readonly details?: string;

  constructor(message: string, code?: string, details?: string) {
    super(message);
    this.name = "RepositoryError";
    this.code = code;
    this.details = details;
  }
}

/**
 * Clase base abstracta para los repositorios de Supabase (Principios DRY y DIP).
 * Recibe el cliente de Supabase por inyección de dependencias, permitiendo usar
 * el mismo repositorio en Server Components, Route Handlers o Client Components.
 */
export abstract class BaseRepository {
  protected readonly supabase: AppSupabaseClient;

  constructor(supabase: AppSupabaseClient) {
    this.supabase = supabase;
  }

  protected handleError(error: PostgrestError | Error, context: string): never {
    if ("code" in error && "details" in error) {
      throw new RepositoryError(
        `${context}: ${error.message}`,
        error.code,
        error.details ?? undefined
      );
    }

    throw new RepositoryError(`${context}: ${error.message}`);
  }

  protected async uploadPublicImage(
    bucket: string,
    file: File,
    folderPrefix: string
  ): Promise<string> {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "webp";
    const safeFileName = `${folderPrefix}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await this.supabase.storage
      .from(bucket)
      .upload(safeFileName, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      throw new RepositoryError(
        `Error al subir imagen al bucket "${bucket}": ${uploadError.message}`
      );
    }

    const { data } = this.supabase.storage
      .from(bucket)
      .getPublicUrl(safeFileName);

    return data.publicUrl;
  }
}
