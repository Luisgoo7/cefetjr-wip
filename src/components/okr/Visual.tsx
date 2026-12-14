/** Peças visuais dos OKRs: anel de progresso e barra de KR. */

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

export function BarraKR({ pct, cor }: { pct: number; cor: string }) {
  return (
    <div className="relative h-2.5 rounded-full bg-linha/70" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="barra-encher absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: cor }} />
      {[25, 50, 75].map((m) => (
        <span key={m} className="absolute inset-y-0 w-[2px] bg-folha" style={{ left: `calc(${m}% - 1px)` }} aria-hidden />
      ))}
    </div>
  );
}
