import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "WIP · CEFET Jr.",
  description: "Controle de projetos da CEFET Jr. Consultoria",
};

/** Roda antes da primeira pintura, para a tela não piscar no tema errado. Sem escolha salva, segue o sistema. */
const TEMA = `try{var t=localStorage.getItem("tema")}catch(e){}
if(t==="escuro"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.tema="escuro"`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={inter.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: TEMA }} /></head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
