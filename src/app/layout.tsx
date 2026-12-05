import type { Metadata } from "next";
import { Inter, Poppins, Fraunces } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { Analytics } from "@/components/analytics";
import { CookieConsent } from "@/components/site/cookie-consent";
import { OrganizationJsonLd } from "@/components/seo/json-ld";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

// Serif editorial (variável) usada só como acento — nomes das chefs e
// eyebrows — para um ar mais gastronômico/premium sem trocar o conceito.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
});

const OG_IMAGE = {
  url: "/brand/og-image.png",
  width: 1200,
  height: 630,
  alt: "HCE — Hospitalidade, Consultoria e Educação em Gastronomia",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.hcegastronomia.com"),
  title: {
    default: "HCE — Hospitalidade, Consultoria e Educação em Gastronomia",
    template: "%s | HCE Gastronomia",
  },
  description:
    "A HCE une consultoria de restaurantes, educação e conteúdo em gastronomia. Por Cris Leite e Gio Gropello.",
  keywords: [
    "gastronomia",
    "consultoria de restaurantes",
    "hospitalidade",
    "educação gastronômica",
    "treinamento de equipes",
    "alimentos e bebidas",
    "Cris Leite",
    "Gio Gropello",
    "HCE",
  ],
  authors: [{ name: "HCE Gastronomia" }],
  creator: "HCE Gastronomia",
  alternates: {
    canonical: "/",
  },
  // Verificação do Google Search Console via meta tag (opcional): defina
  // NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION na Vercel com o código do GSC.
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-video-preview": -1,
      "max-snippet": -1,
    },
  },
  // Ícones vêm da convenção de arquivos do Next: src/app/{icon.png,apple-icon.png,favicon.ico}.
  openGraph: {
    title: "HCE — Hospitalidade, Consultoria e Educação em Gastronomia",
    description:
      "Consultoria de restaurantes, educação e conteúdo em gastronomia. Por Cris Leite e Gio Gropello.",
    url: "https://www.hcegastronomia.com",
    siteName: "HCE Gastronomia",
    locale: "pt_BR",
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "HCE — Hospitalidade, Consultoria e Educação em Gastronomia",
    description:
      "Consultoria de restaurantes, educação e conteúdo em gastronomia. Por Cris Leite e Gio Gropello.",
    images: [OG_IMAGE.url],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${poppins.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-white text-ink">
        <a href="#conteudo" className="skip-link">
          Pular para o conteúdo
        </a>
        <OrganizationJsonLd />
        {children}
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
        <CookieConsent />
        {/* Previews da Vercel = ambiente de homologacao (copia do site). */}
        {process.env.VERCEL_ENV === "preview" && (
          <div
            role="status"
            className="pointer-events-none fixed bottom-3 left-1/2 z-[9999] -translate-x-1/2 rounded-full bg-violet-700 px-3.5 py-1.5 text-xs font-bold tracking-wide text-white shadow-lg ring-2 ring-white/70"
          >
            AMBIENTE DE HOMOLOGAÇÃO
          </div>
        )}
      </body>
    </html>
  );
}
