"use client";

import type { ProductCategory } from "@/domain/types/product.types";
import {
  detectGarmentIllustration,
  resolveGarmentColorPalette,
  type GarmentColorPalette,
  type GarmentIllustrationType,
} from "@/lib/product-illustrations";

interface ProductImageProps {
  readonly imageUrl?: string | null;
  readonly name: string;
  readonly category?: ProductCategory;
  readonly color?: string | null;
  readonly className?: string;
}

function renderGarmentVector(
  type: GarmentIllustrationType,
  c: GarmentColorPalette
) {
  switch (type) {
    case "pantalon":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Cuerpo del pantalón */}
          <path
            d="M42 22 H78 L84 98 H64 L60 54 L56 98 H36 Z"
            fill={c.main}
          />
          {/* Pretina */}
          <rect x="42" y="22" width="36" height="8" rx="2" fill={c.shade} />
          {/* Brillo lateral */}
          <path d="M47 36 L44 88" stroke={c.highlight} strokeWidth="2" opacity="0.45" />
          {/* Bolsillos y bragueta */}
          <path d="M60 30 V46" opacity="0.7" />
          <path d="M43 32 Q50 38 49 44" fill="none" opacity="0.6" />
          <path d="M77 32 Q70 38 71 44" fill="none" opacity="0.6" />
          <circle cx="60" cy="26" r="1.5" fill={c.highlight} stroke="none" />
        </g>
      );

    case "short":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M36 32 H84 L90 78 H64 L60 62 L56 78 H30 Z"
            fill={c.main}
          />
          <rect x="36" y="32" width="48" height="9" rx="2" fill={c.shade} />
          <path d="M60 41 V56" opacity="0.7" />
          <path d="M38 44 Q46 50 45 56" fill="none" opacity="0.6" />
          <path d="M82 44 Q74 50 75 56" fill="none" opacity="0.6" />
          <circle cx="60" cy="36.5" r="1.7" fill={c.highlight} stroke="none" />
        </g>
      );

    case "falda":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M42 28 H78 L92 92 Q60 98 28 92 Z"
            fill={c.main}
          />
          <rect x="42" y="28" width="36" height="8" rx="2" fill={c.shade} />
          {/* Pliegues suaves */}
          <path d="M52 38 L45 88" stroke={c.shade} strokeWidth="2" opacity="0.45" />
          <path d="M68 38 L75 88" stroke={c.shade} strokeWidth="2" opacity="0.45" />
          <path d="M60 38 V90" stroke={c.highlight} strokeWidth="2" opacity="0.4" />
        </g>
      );

    case "body":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Tirantes */}
          <path d="M43 22 V38" strokeWidth="4.5" stroke={c.shade} />
          <path d="M77 22 V38" strokeWidth="4.5" stroke={c.shade} />
          {/* Silueta de body */}
          <path
            d="M40 36 Q60 46 80 36 L77 66 Q80 78 66 94 H54 Q40 78 43 66 Z"
            fill={c.main}
          />
          {/* Costura central y contorno inferior */}
          <path d="M46 66 H74" stroke={c.shade} strokeWidth="1.6" opacity="0.4" />
          <path d="M53 46 Q60 52 67 46" fill="none" stroke={c.highlight} strokeWidth="2" opacity="0.55" />
        </g>
      );

    case "calcetines":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Calcetín trasero */}
          <path
            d="M36 26 H54 V64 L36 78 C30 82 32 92 40 92 L62 82 C66 80 68 75 68 70 V26 Z"
            fill={c.shade}
            opacity="0.72"
          />
          {/* Calcetín principal */}
          <path
            d="M54 24 H74 V66 L54 82 C47 87 50 97 59 96 L82 84 C87 81 89 76 89 70 V24 Z"
            fill={c.main}
          />
          {/* Puño acanalado */}
          <rect x="54" y="24" width="20" height="9" rx="2" fill={c.highlight} />
          {/* Talón y punta */}
          <path d="M74 62 Q82 65 82 74" fill="none" stroke={c.highlight} strokeWidth="2.2" opacity="0.6" />
          <path d="M55 83 Q59 90 65 93" fill="none" stroke={c.shade} strokeWidth="2" opacity="0.55" />
        </g>
      );

    case "playera":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M44 26 Q60 36 76 26 L98 42 L88 58 L78 52 V94 H42 V52 L32 58 L22 42 Z"
            fill={c.main}
          />
          {/* Cuello redondo */}
          <path d="M44 26 Q60 40 76 26" fill="none" stroke={c.shade} strokeWidth="3.5" />
          {/* Detalle de bolsillo / costura */}
          <path d="M42 87 H78" stroke={c.shade} strokeWidth="1.5" opacity="0.4" />
          <path d="M50 44 L50 80" stroke={c.highlight} strokeWidth="2" opacity="0.35" />
        </g>
      );

    case "top":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Tirantes finos */}
          <path d="M42 26 V44" strokeWidth="3.2" stroke={c.shade} />
          <path d="M78 26 V44" strokeWidth="3.2" stroke={c.shade} />
          {/* Crop top */}
          <path
            d="M36 42 Q60 52 84 42 L82 82 Q60 86 38 82 Z"
            fill={c.main}
          />
          {/* Franja inferior elástica */}
          <path d="M38 74 Q60 78 82 74" fill="none" stroke={c.shade} strokeWidth="2.5" opacity="0.55" />
          <path d="M48 54 Q60 59 72 54" fill="none" stroke={c.highlight} strokeWidth="2" opacity="0.5" />
        </g>
      );

    case "blusa":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M44 24 L60 36 L76 24 L96 42 L87 60 L78 54 V94 H42 V54 L33 60 L24 42 Z"
            fill={c.main}
          />
          {/* Cuello en V / solapas */}
          <path d="M44 24 L60 44 L76 24" fill="none" stroke={c.shade} strokeWidth="2.5" />
          {/* Botones sutiles */}
          <circle cx="60" cy="52" r="2" fill={c.highlight} stroke={c.stroke} strokeWidth="1.2" />
          <circle cx="60" cy="64" r="2" fill={c.highlight} stroke={c.stroke} strokeWidth="1.2" />
          <circle cx="60" cy="76" r="2" fill={c.highlight} stroke={c.stroke} strokeWidth="1.2" />
        </g>
      );

    case "vestido":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Tirantes */}
          <path d="M46 18 V30" strokeWidth="3.2" stroke={c.shade} />
          <path d="M74 18 V30" strokeWidth="3.2" stroke={c.shade} />
          {/* Vestido elegante con cintura y vuelo */}
          <path
            d="M44 28 Q60 36 76 28 L72 52 L92 98 Q60 104 28 98 L48 52 Z"
            fill={c.main}
          />
          {/* Cinturón / corte */}
          <path d="M48 52 H72" stroke={c.shade} strokeWidth="3.5" />
          {/* Pliegues de falda */}
          <path d="M55 56 L46 95" stroke={c.shade} strokeWidth="1.8" opacity="0.4" />
          <path d="M65 56 L74 95" stroke={c.shade} strokeWidth="1.8" opacity="0.4" />
          <path d="M60 56 V96" stroke={c.highlight} strokeWidth="2" opacity="0.45" />
        </g>
      );

    case "sueter":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M44 24 Q60 34 76 24 L98 44 L92 84 L80 82 L78 52 V94 H42 V52 L40 82 L28 84 L22 44 Z"
            fill={c.main}
          />
          {/* Cuello acanalado */}
          <path d="M44 24 Q60 36 76 24" fill="none" stroke={c.shade} strokeWidth="4.5" />
          {/* Pretina y puños */}
          <rect x="42" y="86" width="36" height="8" rx="2" fill={c.shade} />
          {/* Patrón tejido sutil */}
          <path
            d="M46 48 L53 42 L60 48 L67 42 L74 48"
            fill="none"
            stroke={c.highlight}
            strokeWidth="2.2"
            opacity="0.65"
          />
        </g>
      );

    case "chamarra":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M42 24 L60 34 L78 24 L98 44 L92 86 L80 84 L78 52 V94 H42 V52 L40 84 L28 86 L22 44 Z"
            fill={c.main}
          />
          {/* Solapas de blazer / chamarra */}
          <path d="M42 24 L58 56 L48 56 Z" fill={c.shade} />
          <path d="M78 24 L62 56 L72 56 Z" fill={c.shade} />
          {/* Cierre / línea central */}
          <path d="M60 36 V94" stroke={c.stroke} strokeWidth="2.2" />
          {/* Bolsillos */}
          <path d="M46 70 H54" stroke={c.highlight} strokeWidth="2.2" opacity="0.7" />
          <path d="M66 70 H74" stroke={c.highlight} strokeWidth="2.2" opacity="0.7" />
        </g>
      );

    case "conjunto":
      return (
        <g stroke={c.stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {/* Top superior */}
          <path d="M40 20 Q60 28 80 20 L86 48 H34 Z" fill={c.main} />
          {/* Falda / pantalón inferior */}
          <path d="M38 56 H82 L88 96 H64 L60 72 L56 96 H32 Z" fill={c.shade} />
          <path d="M38 56 H82" stroke={c.highlight} strokeWidth="3" />
        </g>
      );

    case "aretes":
      return (
        <g stroke={c.stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          {/* Arete izquierdo */}
          <path d="M42 28 C42 20 48 20 48 28" fill="none" />
          <circle cx="45" cy="40" r="5" fill={c.highlight} />
          <path d="M45 45 L33 70 L45 86 L57 70 Z" fill={c.main} />
          {/* Arete derecho */}
          <path d="M72 28 C72 20 78 20 78 28" fill="none" />
          <circle cx="75" cy="40" r="5" fill={c.highlight} />
          <path d="M75 45 L63 70 L75 86 L87 70 Z" fill={c.main} />
        </g>
      );

    case "collar":
      return (
        <g stroke={c.stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          {/* Cadena */}
          <path d="M30 28 Q60 80 90 28" fill="none" stroke={c.shade} strokeWidth="3.2" />
          {/* Dije central */}
          <path d="M60 58 L72 74 L60 92 L48 74 Z" fill={c.main} />
          <path d="M60 64 L66 74 L60 84 L54 74 Z" fill={c.highlight} stroke="none" opacity="0.65" />
        </g>
      );

    case "anillo":
      return (
        <g stroke={c.stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          {/* Aro */}
          <circle cx="60" cy="68" r="24" fill="none" stroke={c.main} strokeWidth="8" />
          <circle cx="60" cy="68" r="24" fill="none" stroke={c.stroke} strokeWidth="1.8" />
          {/* Piedra / diamante */}
          <path d="M48 38 L54 28 H66 L72 38 L60 48 Z" fill={c.highlight} />
        </g>
      );

    case "pulsera":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="60" cy="62" rx="32" ry="22" fill="none" stroke={c.main} strokeWidth="10" />
          <ellipse cx="60" cy="62" rx="32" ry="22" fill="none" stroke={c.stroke} strokeWidth="1.6" />
          <circle cx="60" cy="40" r="6" fill={c.highlight} />
          <circle cx="38" cy="46" r="4" fill={c.shade} />
          <circle cx="82" cy="46" r="4" fill={c.shade} />
        </g>
      );

    case "perfume":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Tapa y cuello */}
          <rect x="49" y="20" width="22" height="14" rx="4" fill={c.shade} />
          <rect x="53" y="34" width="14" height="8" rx="1.5" fill={c.highlight} />
          {/* Frasco */}
          <rect x="34" y="42" width="52" height="54" rx="12" fill={c.main} />
          {/* Etiqueta editorial */}
          <rect x="44" y="56" width="32" height="24" rx="4" fill="#FFFFFF" opacity="0.9" />
          <path d="M51 66 H69" stroke={c.shade} strokeWidth="2" />
          <path d="M54 72 H66" stroke={c.stroke} strokeWidth="1.5" opacity="0.6" />
        </g>
      );

    case "bolsa":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Asa */}
          <path d="M44 44 V34 C44 24 76 24 76 34 V44" fill="none" stroke={c.shade} strokeWidth="4" />
          {/* Cuerpo del bolso */}
          <path d="M28 44 H92 L86 92 H34 Z" fill={c.main} />
          {/* Solapa */}
          <path d="M28 44 H92 L88 62 Q60 70 32 62 Z" fill={c.shade} />
          {/* Broche */}
          <rect x="55" y="60" width="10" height="8" rx="2" fill={c.highlight} />
        </g>
      );

    case "calzado":
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M28 54 L46 54 L60 70 L94 74 C98 75 98 84 92 84 H28 Z"
            fill={c.main}
          />
          {/* Suela */}
          <path d="M28 84 H94" stroke={c.shade} strokeWidth="4.5" />
          {/* Agujetas / detalle */}
          <path d="M52 60 L58 64" stroke={c.highlight} strokeWidth="2.2" />
          <path d="M58 65 L64 69" stroke={c.highlight} strokeWidth="2.2" />
        </g>
      );

    case "accesorio":
    default:
      return (
        <g stroke={c.stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          {/* Lentes de sol estilo boutique */}
          <rect x="20" y="46" width="34" height="24" rx="10" fill={c.main} />
          <rect x="66" y="46" width="34" height="24" rx="10" fill={c.main} />
          <path d="M54 54 Q60 48 66 54" fill="none" stroke={c.shade} strokeWidth="3.5" />
          <path d="M27 53 L36 62" stroke={c.highlight} strokeWidth="2" opacity="0.6" />
          <path d="M73 53 L82 62" stroke={c.highlight} strokeWidth="2" opacity="0.6" />
        </g>
      );
  }
}

export function ProductImage({
  imageUrl,
  name,
  category = "ropa",
  color,
  className = "h-full w-full object-cover",
}: ProductImageProps) {
  if (imageUrl) {
    return <img src={imageUrl} alt={name} className={className} />;
  }

  const garment = detectGarmentIllustration(name, category);
  const palette = resolveGarmentColorPalette(color, name, category);

  return (
    <div
      role="img"
      aria-label={`${name} (${garment.label} ${palette.label})`}
      style={{
        background: `linear-gradient(135deg, ${palette.bgFrom} 0%, ${palette.bgTo} 100%)`,
      }}
      className={`flex items-center justify-center ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="h-[84%] w-[84%] drop-shadow-[0_4px_6px_rgba(24,24,27,0.08)]"
        aria-hidden="true"
      >
        {renderGarmentVector(garment.type, palette)}
      </svg>
    </div>
  );
}
