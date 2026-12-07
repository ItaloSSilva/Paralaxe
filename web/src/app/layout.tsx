import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://paralaxe-seven.vercel.app"),
  title: "Paralaxe · Dois planos. Zero ilusão.",
  description:
    "Plataforma analítica de Fundos Imobiliários (FIIs) comparando retorno nominal versus retorno real deflacionado pelo IPCA, risco, anomalias e engenharia de dados.",
  openGraph: {
    title: "Paralaxe · Dois planos. Zero ilusão.",
    description:
      "Inteligência macroeconômica e retorno real em FIIs: compare desempenho nominal, IPCA, Selic, Sharpe, Max Drawdown e anomalias.",
    url: "https://paralaxe-seven.vercel.app",
    siteName: "Paralaxe",
    locale: "pt_BR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Paralaxe · Dois planos. Zero ilusão.",
    description:
      "Inteligência macroeconômica e retorno real em FIIs: compare desempenho nominal, IPCA, Selic, Sharpe, Max Drawdown e anomalias.",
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
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[#0E0F11] text-[#F5F5F0] antialiased">
        {children}
      </body>
    </html>
  );
}
