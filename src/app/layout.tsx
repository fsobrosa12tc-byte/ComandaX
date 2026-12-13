import type { Metadata } from "next";
import { getPublicAppOrigin } from "@/lib/app-url";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(getPublicAppOrigin()),
  title: "ComandaX | Autoatendimento Inteligente e Gestão Gastronômica",
  description:
    "Elimine filas de pedidos com cardápio digital sem instalação de app, trava anti-trote via garçom, sugestões de upsell com IA e impressão térmica automática na cozinha.",
  icons: {
    icon: "/Favicon.jpeg",
    shortcut: "/Favicon.jpeg",
    apple: "/Favicon.jpeg",
  },
  openGraph: {
    title: "ComandaX | Autoatendimento Inteligente e Gestão Gastronômica",
    description:
      "SaaS B2B Multi-Tenant de Autoatendimento via QR Code e Gestão Gastronômica — um produto Marks AI.",
    images: [
      {
        url: "/Logo.jpeg",
        alt: "ComandaX — Marks AI",
      },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full scroll-smooth antialiased">
      <body className="min-h-full flex flex-col bg-[#090E1A] text-slate-50">
        {children}
      </body>
    </html>
  );
}
