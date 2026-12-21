import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { PwaInstallRegistrar } from "@/components/pwa-install-registrar";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#18181B",
};

export const metadata: Metadata = {
  title: "Boutique Ámbar | Moda Femenina, Joyería, Perfumes y Accesorios",
  description:
    "Boutique fashion minimalista. Descubre ropa, joyería, perfumes y accesorios en tendencia con entrega en Cuautitlán y Cuautitlán Izcalli.",
  applicationName: "Boutique Ámbar",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Boutique Ámbar",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="es-MX" className={jakarta.variable}>
      <body className="min-h-[100dvh] bg-white text-[#18181B] antialiased selection:bg-[#FF2E5B] selection:text-white">
        <PwaInstallRegistrar />
        {children}
      </body>
    </html>
  );
}
