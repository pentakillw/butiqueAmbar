import { STORAGE_BUCKETS } from "@/domain/constants/store.constants";
import type {
  Campaign,
  CreateCampaignInput,
  UpdateCampaignInput,
} from "@/domain/types/campaign.types";
import { BaseRepository } from "@/repositories/base.repository";

export class CampaignRepository extends BaseRepository {
  public async findActive(): Promise<Campaign[]> {
    const { data, error } = await this.supabase
      .from("campaigns")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      this.handleError(error, "No se pudieron consultar las campañas activas");
    }

    return data ?? [];
  }

  public async findAllAdmin(): Promise<Campaign[]> {
    const { data, error } = await this.supabase
      .from("campaigns")
      .select("*")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      this.handleError(error, "No se pudieron consultar todas las campañas");
    }

    return data ?? [];
  }

  public async create(input: CreateCampaignInput): Promise<Campaign> {
    const { data, error } = await this.supabase
      .from("campaigns")
      .insert({
        title: input.title.trim(),
        subtitle: input.subtitle?.trim() ?? "",
        description: input.description?.trim() ?? "",
        discount_label: input.discount_label?.trim() ?? "",
        image_url: input.image_url,
        target_category: input.target_category ?? null,
        is_active: input.is_active ?? true,
        display_order: input.display_order ?? 0,
        starts_at: input.starts_at ?? null,
        ends_at: input.ends_at ?? null,
      })
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo crear la campaña");
    }

    return data;
  }

  public async update(
    id: string,
    input: UpdateCampaignInput
  ): Promise<Campaign> {
    const { data, error } = await this.supabase
      .from("campaigns")
      .update(input)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      this.handleError(error, "No se pudo actualizar la campaña");
    }

    return data;
  }

  public async delete(id: string): Promise<void> {
    const { error } = await this.supabase
      .from("campaigns")
      .delete()
      .eq("id", id);

    if (error) {
      this.handleError(error, "No se pudo eliminar la campaña");
    }
  }

  public async uploadCoverImage(file: File): Promise<string> {
    return this.uploadPublicImage(STORAGE_BUCKETS.CAMPAIGNS, file, "covers");
  }
}
