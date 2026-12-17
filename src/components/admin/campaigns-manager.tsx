"use client";

import {
  AlertCircle,
  Eye,
  EyeOff,
  Megaphone,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PRODUCT_CATEGORIES } from "@/domain/constants/store.constants";
import type { Campaign } from "@/domain/types/campaign.types";
import type { ProductCategory } from "@/domain/types/product.types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CampaignRepository } from "@/repositories/campaign.repository";

interface CampaignsManagerProps {
  readonly initialCampaigns: readonly Campaign[];
}

export function CampaignsManager({ initialCampaigns }: CampaignsManagerProps) {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<Campaign[]>([...initialCampaigns]);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [discountLabel, setDiscountLabel] = useState("");
  const [targetCategory, setTargetCategory] = useState<ProductCategory | "">(
    ""
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const campaignRepository = new CampaignRepository(supabase);

      let imageUrl = "/images/promo-navidad.webp";
      if (imageFile) {
        imageUrl = await campaignRepository.uploadCoverImage(imageFile);
      }

      const created = await campaignRepository.create({
        title,
        subtitle,
        description,
        discount_label: discountLabel,
        image_url: imageUrl,
        target_category: targetCategory || null,
        is_active: isActive,
        display_order: campaigns.length,
      });

      setCampaigns((prev) => [created, ...prev]);
      setTitle("");
      setSubtitle("");
      setDescription("");
      setDiscountLabel("");
      setTargetCategory("");
      setImageFile(null);
      setIsActive(true);
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo guardar la campaña."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (campaign: Campaign) => {
    try {
      const supabase = createSupabaseBrowserClient();
      const campaignRepository = new CampaignRepository(supabase);
      const updated = await campaignRepository.update(campaign.id, {
        is_active: !campaign.is_active,
      });
      setCampaigns((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el estado de la campaña."
      );
    }
  };

  const handleDelete = async (campaign: Campaign) => {
    if (!window.confirm(`¿Eliminar la campaña "${campaign.title}"?`)) {
      return;
    }

    try {
      const supabase = createSupabaseBrowserClient();
      const campaignRepository = new CampaignRepository(supabase);
      await campaignRepository.delete(campaign.id);
      setCampaigns((prev) => prev.filter((item) => item.id !== campaign.id));
      router.refresh();
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar la campaña."
      );
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E11D62]">
          Marketing y Promociones
        </p>
        <h1 className="mt-1 font-bold text-4xl font-semibold text-[#18181B]">
          Campañas y Carrusel
        </h1>
      </div>

      {/* Formulario de nueva campaña */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-[#E4E4E7] bg-white p-6 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-[#E11D62]" />
          <h2 className="font-bold text-2xl font-semibold text-[#18181B]">
            Nueva Campaña Promocional
          </h2>
        </div>

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Título de campaña *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ej. Temporada Navideña Ámbar"
              className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Subtítulo
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(event) => setSubtitle(event.target.value)}
              placeholder="Ej. Edición Especial de Regalos"
              className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Etiqueta de descuento
            </label>
            <input
              type="text"
              value={discountLabel}
              onChange={(event) => setDiscountLabel(event.target.value)}
              placeholder="Ej. 2x1 en Joyería · 25% OFF"
              className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Categoría destino
            </label>
            <select
              value={targetCategory}
              onChange={(event) =>
                setTargetCategory(event.target.value as ProductCategory | "")
              }
              className="w-full rounded-xl border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
            >
              <option value="">Todas las categorías</option>
              {PRODUCT_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
              Portada (Supabase Storage)
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#E11D62]/60 bg-[#F8F9FA] px-3.5 py-2.5 text-xs font-medium text-[#18181B] hover:bg-[#FFF0F4]/60">
              <Upload className="h-4 w-4 text-[#E11D62]" />
              <span className="truncate">
                {imageFile ? imageFile.name : "Subir banner"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(event) =>
                  setImageFile(event.target.files?.[0] ?? null)
                }
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#52525B]">
            Descripción
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Mensaje promocional que aparecerá en el carrusel de la landing page..."
            className="w-full rounded-xl border border-[#E4E4E7] px-3.5 py-2.5 text-sm focus:border-[#E11D62] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2.5 text-sm font-medium text-[#18181B]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 accent-[#E11D62]"
            />
            <span>Activar inmediatamente en la Landing Page</span>
          </label>

          <Button type="submit" isLoading={isSaving}>
            <Plus className="h-4 w-4" />
            <span>Publicar campaña</span>
          </Button>
        </div>
      </form>

      {/* Listado de campañas */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {campaigns.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-[#D4D4D8] bg-white/70 p-12 text-center text-sm text-[#52525B]">
            No hay campañas creadas todavía. Mientras tanto, la landing mostrará
            la campaña editorial predeterminada.
          </div>
        ) : (
          campaigns.map((campaign) => (
            <article
              key={campaign.id}
              className="overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-xs"
            >
              <div className="relative h-48 overflow-hidden bg-[#F4F4F5]">
                <img
                  src={campaign.image_url}
                  alt={campaign.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute left-3 top-3 flex gap-2">
                  <Badge variant={campaign.is_active ? "success" : "neutral"}>
                    {campaign.is_active ? "Activa" : "Inactiva"}
                  </Badge>
                  {campaign.discount_label && (
                    <Badge variant="amber">{campaign.discount_label}</Badge>
                  )}
                </div>
              </div>

              <div className="p-5">
                <h3 className="font-bold text-2xl font-semibold text-[#18181B]">
                  {campaign.title}
                </h3>
                {campaign.description && (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#52525B]">
                    {campaign.description}
                  </p>
                )}

                <div className="mt-5 flex items-center justify-between border-t border-[#F4F4F5] pt-4">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(campaign)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B] hover:text-[#E11D62]"
                  >
                    {campaign.is_active ? (
                      <>
                        <EyeOff className="h-4 w-4" />
                        <span>Desactivar</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-4 w-4" />
                        <span>Activar</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(campaign)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Eliminar</span>
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
