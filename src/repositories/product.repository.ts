import { STORAGE_BUCKETS } from "@/domain/constants/store.constants";
import type {
  CreateProductInput,
  Product,
  ProductCategory,
  UpdateProductInput,
} from "@/domain/types/product.types";
import { BaseRepository } from "@/repositories/base.repository";

export class ProductRepository extends BaseRepository {
  public async findAllActive(category?: ProductCategory): Promise<Product[]> {
    let query = this.supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (category) {
      query = query.eq("category", category);
    }

    const { data, error } = await query;
    if (error) {
      this.handleError(error, "No se pudo consultar el catálogo activo");
    }

    return data ?? [];
  }

  public async findAllAdmin(): Promise<Product[]> {
    const { data, error } = await this.supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      this.handleError(error, "No se pudo consultar el inventario completo");
    }

    return data ?? [];
  }

  public async findById(id: string): Promise<Product | null> {
    const { data, error } = await this.supabase
      .from("products")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      this.handleError(error, "No se pudo obtener el producto");
    }

    return data;
  }

  public async create(input: CreateProductInput): Promise<Product> {
    const { data, error } = await this.supabase
      .from("products")
      .insert({
        sku: input.sku.trim().toUpperCase(),
        name: input.name.trim(),
        description: input.description.trim(),
        category: input.category,
        image_url: input.image_url ?? null,
        cost_price: input.cost_price,
        sale_price: input.sale_price,
        commission_type: input.commission_type,
        commission_value: input.commission_value,
        stock: input.stock,
        size: input.size?.trim() || null,
        color: input.color?.trim() || null,
        promo_badge: input.promo_badge?.trim() || null,
        is_active: input.is_active ?? true,
      })
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo crear el producto");
    }

    return data;
  }

  public async update(id: string, input: UpdateProductInput): Promise<Product> {
    const payload: UpdateProductInput = {
      ...input,
      ...(input.sku !== undefined ? { sku: input.sku.trim().toUpperCase() } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description.trim() }
        : {}),
      ...(input.promo_badge !== undefined
        ? { promo_badge: input.promo_badge?.trim() || null }
        : {}),
      ...(input.size !== undefined ? { size: input.size?.trim() || null } : {}),
      ...(input.color !== undefined
        ? { color: input.color?.trim() || null }
        : {}),
    };

    const { data, error } = await this.supabase
      .from("products")
      .update(payload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo actualizar el producto");
    }

    return data;
  }

  public async delete(id: string): Promise<void> {
    const { error } = await this.supabase.from("products").delete().eq("id", id);

    if (error) {
      this.handleError(error, "No se pudo eliminar el producto");
    }
  }

  public async uploadImage(file: File): Promise<string> {
    return this.uploadPublicImage(STORAGE_BUCKETS.PRODUCTS, file, "catalog");
  }
}
