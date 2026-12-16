"use client";

import { useState } from "react";

/** Corta textos longos e mostra "Ler mais" — mantém as listas de registros curtas. */
export function LerMais({ texto, limite = 160, className = "" }: { texto: string; limite?: number; className?: string }) {
  const [aberto, setAberto] = useState(false);
  const longo = texto.length > limite || texto.split("\n").length > 3;
  const curto = texto.split("\n").slice(0, 3).join("\n").slice(0, limite).trimEnd();
  return (
    <span className={`whitespace-pre-line break-words ${className}`}>
      {longo && !aberto ? `${curto}…` : texto}
      {longo && (
        <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto}
          className="ml-1.5 text-sm font-semibold text-petroleo underline underline-offset-4 hover:text-traco">
          {aberto ? "Ler menos" : "Ler mais"}
        </button>
      )}
    </span>
  );
}
