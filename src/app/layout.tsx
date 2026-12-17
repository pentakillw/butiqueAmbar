import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Boutique Ámbar | Moda Femenina, Joyería, Perfumes y Accesorios",
  description:
    "Boutique fashion minimalista. Descubre ropa, joyería, perfumes y accesorios en tendencia con entrega en Cuautitlán y Cuautitlán Izcalli.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="es-MX" className={jakarta.variable}>
      <body className="min-h-screen bg-white text-[#18181B] antialiased selection:bg-[#FF2E5B] selection:text-white">
        {children}
      </body>
    </html>
  );
}
