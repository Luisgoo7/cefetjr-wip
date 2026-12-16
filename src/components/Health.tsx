import { num } from "@/lib/formato";

/** Faixas do health score: 70+ saudável, 40–69 atenção, abaixo de 40 crítico. Sempre ícone + texto. */
export const faixaHealth = (n: number) =>
  n >= 70 ? { nome: "Saudável", icone: "●", cls: "bg-traco-claro text-petroleo" }
  : n >= 40 ? { nome: "Atenção", icone: "▲", cls: "bg-[#fbeecb] text-[#6b4b00]" }
  : { nome: "Crítico", icone: "■", cls: "bg-[#f8dedb] text-[#8e2418]" };

export function SeloHealth({ nota, className = "" }: { nota: number; className?: string }) {
  const f = faixaHealth(Number(nota));
  return (
    <span title={`Health score ${num(nota)}/100`} className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${f.cls} ${className}`}>
      <span aria-hidden>{f.icone}</span>{f.nome} · {num(nota)}
    </span>
  );
}
