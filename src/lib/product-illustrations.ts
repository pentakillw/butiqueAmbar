import type { ProductCategory } from "@/domain/types/product.types";

export type GarmentIllustrationType =
  | "pantalon"
  | "short"
  | "falda"
  | "body"
  | "calcetines"
  | "playera"
  | "top"
  | "blusa"
  | "vestido"
  | "sueter"
  | "chamarra"
  | "conjunto"
  | "aretes"
  | "collar"
  | "anillo"
  | "pulsera"
  | "perfume"
  | "bolsa"
  | "calzado"
  | "accesorio";

export interface GarmentColorPalette {
  readonly label: string;
  readonly main: string;
  readonly shade: string;
  readonly highlight: string;
  readonly stroke: string;
  readonly bgFrom: string;
  readonly bgTo: string;
}

export interface ColorPreset extends GarmentColorPalette {
  readonly value: string;
  readonly keywords: readonly string[];
}

export const BOUTIQUE_COLOR_PRESETS: readonly ColorPreset[] = [
  {
    value: "Negro",
    label: "Negro",
    main: "#27272A",
    shade: "#111114",
    highlight: "#52525B",
    stroke: "#71717A",
    bgFrom: "#F4F4F5",
    bgTo: "#E4E4E7",
    keywords: ["negro", "negra", "negros", "negras", "black", "oscuro"],
  },
  {
    value: "Blanco",
    label: "Blanco",
    main: "#FFFFFF",
    shade: "#E4E4E7",
    highlight: "#FFFFFF",
    stroke: "#A1A1AA",
    bgFrom: "#F4F4F5",
    bgTo: "#EAECEF",
    keywords: ["blanco", "blanca", "blancos", "blancas", "white", "marfil", "ivory", "hueso", "perla"],
  },
  {
    value: "Beige",
    label: "Beige",
    main: "#DCC3A5",
    shade: "#B89B78",
    highlight: "#EFE0CC",
    stroke: "#8C6F4E",
    bgFrom: "#FAF5EE",
    bgTo: "#F2E6D8",
    keywords: ["beige", "arena", "crema", "nude", "camel", "caqui", "khaki", "avena", "champagne"],
  },
  {
    value: "Café",
    label: "Café",
    main: "#7C4D35",
    shade: "#54311F",
    highlight: "#A16B4E",
    stroke: "#3E2214",
    bgFrom: "#FAF3EE",
    bgTo: "#EFE0D6",
    keywords: ["cafe", "chocolate", "marron", "tabaco", "moka", "mocha", "brown", "cacao"],
  },
  {
    value: "Gris",
    label: "Gris",
    main: "#8E94A0",
    shade: "#646B78",
    highlight: "#B8BDC7",
    stroke: "#4B525E",
    bgFrom: "#F4F5F7",
    bgTo: "#E5E7EB",
    keywords: ["gris", "plomo", "oxford", "plata", "plateado", "plateada", "silver", "gray", "grey"],
  },
  {
    value: "Rojo",
    label: "Rojo",
    main: "#DC2626",
    shade: "#991B1B",
    highlight: "#F87171",
    stroke: "#7F1D1D",
    bgFrom: "#FEF2F2",
    bgTo: "#FDE2E2",
    keywords: ["rojo", "roja", "rojos", "rojas", "navideno", "navidena", "carmesi", "cereza", "red"],
  },
  {
    value: "Vino",
    label: "Vino",
    main: "#7F1D3A",
    shade: "#531024",
    highlight: "#A83254",
    stroke: "#420B1B",
    bgFrom: "#FDF2F5",
    bgTo: "#F9DFE7",
    keywords: ["vino", "guinda", "tinto", "burgundy", "borgoña", "borgona", "ciruela"],
  },
  {
    value: "Rosa",
    label: "Rosa",
    main: "#F472B6",
    shade: "#DB2777",
    highlight: "#FBCFE8",
    stroke: "#9D174D",
    bgFrom: "#FDF2F8",
    bgTo: "#FCE7F3",
    keywords: ["rosa", "rosado", "rosada", "palo de rosa", "pink", "pastel", "salmon", "coral", "blush"],
  },
  {
    value: "Fiusha",
    label: "Fiusha",
    main: "#E11D62",
    shade: "#9F1239",
    highlight: "#FF6B9A",
    stroke: "#881337",
    bgFrom: "#FFF0F4",
    bgTo: "#FFE0EA",
    keywords: ["fiusha", "fucsia", "fuchsia", "magenta", "bugambilia"],
  },
  {
    value: "Azul",
    label: "Azul",
    main: "#2563EB",
    shade: "#1D4ED8",
    highlight: "#60A5FA",
    stroke: "#1E3A8A",
    bgFrom: "#EFF6FF",
    bgTo: "#DBEAFE",
    keywords: ["azul", "rey", "cielo", "celeste", "turquesa", "aqua", "blue", "petroleo"],
  },
  {
    value: "Marino",
    label: "Marino",
    main: "#1E3A5F",
    shade: "#12243D",
    highlight: "#355C8A",
    stroke: "#0D1A2E",
    bgFrom: "#EFF4FA",
    bgTo: "#DCE6F2",
    keywords: ["marino", "navy", "azul marino"],
  },
  {
    value: "Mezclilla",
    label: "Mezclilla",
    main: "#4B73A8",
    shade: "#33527D",
    highlight: "#7A9FD0",
    stroke: "#263F63",
    bgFrom: "#F0F5FA",
    bgTo: "#DFEAF5",
    keywords: ["mezclilla", "denim", "jeans", "jean", "indigo"],
  },
  {
    value: "Verde",
    label: "Verde",
    main: "#16A34A",
    shade: "#15803D",
    highlight: "#4ADE80",
    stroke: "#14532D",
    bgFrom: "#F0FDF4",
    bgTo: "#DCFCE7",
    keywords: ["verde", "esmeralda", "menta", "botella", "bandera", "green", "salvia", "pistache"],
  },
  {
    value: "Olivo",
    label: "Olivo",
    main: "#6B7C46",
    shade: "#4B592F",
    highlight: "#93A66A",
    stroke: "#384222",
    bgFrom: "#F5F7F0",
    bgTo: "#E7ECDC",
    keywords: ["olivo", "oliva", "militar", "musgo"],
  },
  {
    value: "Amarillo",
    label: "Amarillo",
    main: "#EAB308",
    shade: "#CA8A04",
    highlight: "#FDE047",
    stroke: "#854D0E",
    bgFrom: "#FEFCE8",
    bgTo: "#FEF3C7",
    keywords: ["amarillo", "amarilla", "mostaza", "yellow", "limon", "canario"],
  },
  {
    value: "Dorado",
    label: "Dorado",
    main: "#D4A13E",
    shade: "#A6761E",
    highlight: "#F3D37A",
    stroke: "#7A5412",
    bgFrom: "#FCF8EE",
    bgTo: "#F6EBD0",
    keywords: ["dorado", "dorada", "oro", "gold", "ambar", "bronce"],
  },
  {
    value: "Naranja",
    label: "Naranja",
    main: "#EA580C",
    shade: "#C2410C",
    highlight: "#FB923C",
    stroke: "#7C2D12",
    bgFrom: "#FFF7ED",
    bgTo: "#FFEDD5",
    keywords: ["naranja", "anaranjado", "terracota", "cobre", "orange", "mandarina", "durazno"],
  },
  {
    value: "Morado",
    label: "Morado",
    main: "#8B5CF6",
    shade: "#6D28D9",
    highlight: "#C4B5FD",
    stroke: "#4C1D95",
    bgFrom: "#F5F3FF",
    bgTo: "#EDE9FE",
    keywords: ["morado", "morada", "lila", "lavanda", "violeta", "uva", "purple", "purpura", "malva"],
  },
];

const DEFAULT_PALETTE_BY_CATEGORY: Record<ProductCategory, GarmentColorPalette> =
  {
    ropa: BOUTIQUE_COLOR_PRESETS[8]!, // Fiusha elegante
    joyeria: BOUTIQUE_COLOR_PRESETS[15]!, // Dorado
    perfumes: BOUTIQUE_COLOR_PRESETS[7]!, // Rosa editorial
    accesorios: BOUTIQUE_COLOR_PRESETS[2]!, // Beige/Camel
  };

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

const GARMENT_RULES: readonly {
  readonly type: GarmentIllustrationType;
  readonly label: string;
  readonly keywords: readonly string[];
}[] = [
  {
    type: "calcetines",
    label: "Calcetines / Calcetas",
    keywords: ["calcetin", "calceta", "caceta", "tin ", "tines", "media", "tobillera", "sock"],
  },
  {
    type: "body",
    label: "Body / Enterizo",
    keywords: ["body", "bodys", "bodysuit", "enterizo", "jumpsuit", "mameluco"],
  },
  {
    type: "short",
    label: "Short / Bermuda",
    keywords: ["short", "bermuda", "skort", "falda short", "faldashort"],
  },
  {
    type: "pantalon",
    label: "Pantalón / Jeans",
    keywords: [
      "pantalon",
      "jeans",
      "jean",
      "mezclilla",
      "palazzo",
      "palazo",
      "legging",
      "legin",
      "jogger",
      "cargo",
      "culotte",
      "pants",
      "licra",
      "malla",
    ],
  },
  {
    type: "falda",
    label: "Falda",
    keywords: ["falda", "minifalda", "maxi falda", "skirt"],
  },
  {
    type: "vestido",
    label: "Vestido",
    keywords: ["vestido", "minivestido", "maxi vestido", "dress", "bata"],
  },
  {
    type: "top",
    label: "Top / Crop Top",
    keywords: ["top", "crop", "corset", "corse", "bralette", "strapless", "tirantes", "ombliguera", "bustier"],
  },
  {
    type: "playera",
    label: "Playera / Camiseta",
    keywords: ["playera", "camiseta", "t-shirt", "tshirt", "polo", "remera"],
  },
  {
    type: "blusa",
    label: "Blusa / Camisa",
    keywords: ["blusa", "camisa", "guayabera", "tunica", "bluson"],
  },
  {
    type: "sueter",
    label: "Suéter / Sudadera",
    keywords: ["sueter", "sweater", "sudadera", "hoodie", "cardigan", "tejido", "chompa"],
  },
  {
    type: "chamarra",
    label: "Chamarra / Blazer",
    keywords: ["chamarra", "chaqueta", "abrigo", "blazer", "saco", "chaleco", "gabardina", "cazadora", "torera", "kimono"],
  },
  {
    type: "conjunto",
    label: "Conjunto / Set",
    keywords: ["conjunto", "set", "pijama", "lenceria", "coordinado", "traje", "bikini", "bano"],
  },
  {
    type: "aretes",
    label: "Aretes",
    keywords: ["arete", "arracada", "pendiente", "broquel", "earcuff"],
  },
  {
    type: "collar",
    label: "Collar / Cadena",
    keywords: ["collar", "cadena", "gargantilla", "dije", "choker", "rosario"],
  },
  {
    type: "anillo",
    label: "Anillo",
    keywords: ["anillo", "sortija", "argolla", "churumbela"],
  },
  {
    type: "pulsera",
    label: "Pulsera / Reloj",
    keywords: ["pulsera", "brazalete", "esclava", "reloj", "semanario"],
  },
  {
    type: "perfume",
    label: "Perfume / Fragancia",
    keywords: ["perfume", "locion", "fragancia", "mist", "colonia", "splash", "eau", "aroma", "esencia", "crema"],
  },
  {
    type: "bolsa",
    label: "Bolsa / Cartera",
    keywords: ["bolsa", "bolso", "cartera", "clutch", "mochila", "bandolera", "cangurera", "monedero", "mariconera", "cosmetiquera"],
  },
  {
    type: "calzado",
    label: "Calzado",
    keywords: ["zapato", "tacon", "sandalia", "tenis", "bota", "botin", "huarache", "plataforma", "mocasin", "zapatilla", "pantufla", "chancla"],
  },
  {
    type: "accesorio",
    label: "Accesorio",
    keywords: [
      "lente",
      "gafa",
      "sombrero",
      "gorra",
      "boina",
      "cinturon",
      "cinto",
      "panuelo",
      "bufanda",
      "pashmina",
      "diadema",
      "scrunchie",
      "pinza",
      "broche",
      "llavero",
      "moño",
      "mono",
      "pasador",
    ],
  },
];

export function detectGarmentIllustration(
  name: string,
  category?: ProductCategory
): {
  readonly type: GarmentIllustrationType;
  readonly label: string;
} {
  const normalized = ` ${normalizeText(name)} `;

  for (const rule of GARMENT_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      return { type: rule.type, label: rule.label };
    }
  }

  if (category === "joyeria") {
    return { type: "collar", label: "Joyería" };
  }
  if (category === "perfumes") {
    return { type: "perfume", label: "Perfumería" };
  }
  if (category === "accesorios") {
    return { type: "bolsa", label: "Accesorio" };
  }
  return { type: "blusa", label: "Prenda" };
}

export function resolveGarmentColorPalette(
  colorInput?: string | null,
  productName?: string,
  category: ProductCategory = "ropa"
): GarmentColorPalette {
  const normalizedColor = normalizeText(colorInput ?? "");
  const normalizedName = normalizeText(productName ?? "");

  // 1. Buscar coincidencia en el campo explícito `color`
  if (normalizedColor) {
    for (const preset of BOUTIQUE_COLOR_PRESETS) {
      if (
        normalizeText(preset.value) === normalizedColor ||
        preset.keywords.some((kw) => normalizedColor.includes(kw))
      ) {
        return preset;
      }
    }
  }

  // 2. Si no se especificó color, intentar detectarlo automáticamente del nombre del producto
  if (normalizedName) {
    for (const preset of BOUTIQUE_COLOR_PRESETS) {
      if (preset.keywords.some((kw) => normalizedName.includes(kw))) {
        return preset;
      }
    }
  }

  // 3. Fallback editorial según la categoría
  return DEFAULT_PALETTE_BY_CATEGORY[category];
}
