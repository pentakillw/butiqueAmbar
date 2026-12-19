import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Boutique Ámbar · POS y Gestión",
    short_name: "Boutique Ámbar",
    description:
      "Punto de Venta, Caja, Inventario y Gestión para Boutique Ámbar.",
    start_url: "/admin/pos",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#18181B",
    theme_color: "#18181B",
    lang: "es-MX",
    categories: ["business", "shopping", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Punto de Venta",
        short_name: "POS",
        url: "/admin/pos",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Nuevo Artículo",
        short_name: "Artículo",
        url: "/admin/inventario?action=nuevo",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
