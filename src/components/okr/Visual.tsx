/** Peças visuais dos OKRs: anel de progresso, barra de KR com marcos, medalha. */

export function Anel({ pct, tamanho = 120, espessura = 10, cor = "var(--traco)", children }: {
  pct: number; tamanho?: number; espessura?: number; cor?: string; children?: React.ReactNode;
}) {
  const r = (tamanho - espessura) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: tamanho, height: tamanho }}>
      <svg width={tamanho} height={tamanho} className="-rotate-90" aria-hidden>
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke="var(--linha)" strokeWidth={espessura} />
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke={cor} strokeWidth={espessura} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} className="anel-encher"
          style={{ ["--c" as string]: c }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

export function BarraKR({ pct, pico, cor }: { pct: number; pico: number; cor: string }) {
  return (
    <div className="relative h-3 rounded-full bg-linha/70" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="barra-encher absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: cor }} />
      {[25, 50, 75].map((m) => (
        <span key={m} className={`absolute -top-1 -bottom-1 w-[3px] rounded ${pico >= m ? "bg-tinta" : "bg-white"}`}
          style={{ left: `calc(${m}% - 1.5px)` }} title={`Marco de ${m}%`} />
      ))}
      <span className={`absolute -right-1 -top-2 w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-bold
        ${pico >= 100 ? "bg-ok border-ok text-white" : "bg-folha border-linha text-grafite"}`} title="Meta">★</span>
    </div>
  );
}

export function Medalha({ icone, nome, descricao, ganha }: { icone: string; nome: string; descricao: string; ganha: boolean }) {
  return (
    <li className={`flex items-center gap-3 rounded-[14px] p-3 border ${ganha ? "border-traco bg-traco-claro" : "border-linha bg-folha opacity-55"}`}>
      <span aria-hidden className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-lg font-bold
        ${ganha ? "bg-tinta text-turquesa" : "bg-linha text-grafite"}`}>{icone}</span>
      <span className="min-w-0">
        <span className="block font-semibold text-sm">{nome}</span>
        <span className="block text-xs text-grafite">{ganha ? descricao : `Bloqueada · ${descricao}`}</span>
      </span>
    </li>
  );
}
