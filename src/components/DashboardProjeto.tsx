import { data, num } from "@/lib/formato";
import { SeloHealth } from "./Health";

/**
 * Dashboard de um projeto (estilo painel de BI): faixa de KPIs + grade de gráficos.
 * Formas: curva de entregas (planejado × concluído acumulado), barra empilhada de status,
 * medidores (macroetapas, OKRs, indicadores) e colunas semanais (diário).
 * Uma cor por gráfico, sem eixo duplo, alerta sempre com ícone + texto, dica no hover (title).
 */

export type ItemDash = {
  id: number; pai_id: number | null; tipo: string; titulo: string; prazo: string | null;
  concluido_em: string | null; updated_at?: string | null; status: string; peso: number;
};
type Avaliacao = { tipo: string; etapa: string | null; valor: number; registrado_em: string };
type Indicador = { id: number; nome: string; unidade: string | null; meta: number | null; sentido: string | null; indicador_medicoes?: { valor: number; referencia: string }[] };

const DIA = 86400000;
const ts = (s: string) => new Date(s.length === 10 ? s + "T12:00:00" : s).getTime();
const curta = (t: number) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");

function Cartao({ titulo, sub, children, className = "" }: { titulo: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`cartao !rounded-[20px] p-5 ${className}`}>
      <h3 className="titulo text-lg">{titulo}</h3>
      {sub && <p className="text-sm text-grafite">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Medidores({ itens, cor, vazio }: {
  itens: { id: number | string; nome: string; pct: number; figura: string; alerta?: string; dica: string }[]; cor: string; vazio: string;
}) {
  if (!itens.length) return <p className="text-sm text-grafite">{vazio}</p>;
  return (
    <ul className="space-y-1">
      {itens.map((i) => (
        <li key={i.id} title={i.dica} className="grid grid-cols-[minmax(0,11rem)_1fr_3.5rem] items-center gap-3 rounded-[10px] px-2 py-1.5 hover:bg-papel">
          <span className="text-sm truncate">
            {i.nome}
            {i.alerta && <span className="block text-xs font-semibold text-atencao">▲ {i.alerta}</span>}
          </span>
          <span className="relative h-2 rounded-full bg-linha/70">
            <span className="barra-encher absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(0, Math.min(100, i.pct))}%`, background: cor }} />
          </span>
          <span className="text-sm text-right tabular-nums font-semibold">{i.figura}</span>
        </li>
      ))}
    </ul>
  );
}

/** Curva de entregas: degraus acumulados de entregas previstas (pelo prazo) e concluídas (pela data de conclusão). */
function CurvaEntregas({ entregas, inicio, termino }: { entregas: ItemDash[]; inicio: string | null; termino: string | null }) {
  // eslint-disable-next-line react-hooks/purity -- componente de servidor, renderizado por requisição
  const hoje = Date.now();
  const prazos = entregas.filter((e) => e.prazo).map((e) => ts(e.prazo!));
  const feitas = entregas.filter((e) => e.status === "concluido")
    .map((e) => ts(e.concluido_em ?? e.updated_at ?? e.prazo ?? new Date().toISOString()));
  if (!prazos.length && !feitas.length) return <p className="text-sm text-grafite">As entregas ainda não têm prazo — a curva aparece quando tiverem.</p>;

  const ini = Math.min(inicio ? ts(inicio) : Infinity, ...prazos, ...feitas);
  const fim = Math.max(termino ? ts(termino) : -Infinity, ...prazos, ...feitas, Math.min(hoje, termino ? ts(termino) : hoje));
  const span = Math.max(DIA, fim - ini);
  const total = entregas.length;

  const W = 640, H = 230, m = { t: 14, r: 16, b: 28, l: 34 };
  const x = (t: number) => m.l + ((t - ini) / span) * (W - m.l - m.r);
  const y = (v: number) => H - m.b - (v / Math.max(1, total)) * (H - m.t - m.b);
  const N = 60;
  const amostras = Array.from({ length: N + 1 }, (_, i) => ini + (span * i) / N);
  const previstoEm = (t: number) => prazos.filter((p) => p <= t).length;
  const feitoEm = (t: number) => feitas.filter((f) => f <= t).length;
  const degrau = (pts: [number, number][]) =>
    pts.map(([t, v], i) => (i === 0 ? `M${x(t)},${y(v)}` : `H${x(t)}V${y(v)}`)).join("");
  const plan = degrau(amostras.map((t) => [t, previstoEm(t)]));
  const ateHoje = amostras.filter((t) => t <= hoje);
  if (ateHoje[ateHoje.length - 1] < Math.min(hoje, fim)) ateHoje.push(Math.min(hoje, fim));
  const real = degrau(ateHoje.map((t) => [t, feitoEm(t)]));
  const ultimo = ateHoje[ateHoje.length - 1];
  const ticks = [0, Math.round(total / 2), total].filter((v, i, a) => a.indexOf(v) === i);
  const hojeDentro = hoje >= ini && hoje <= fim;

  return (
    <div>
      <div className="flex flex-wrap gap-4 text-sm mb-2">
        <span className="inline-flex items-center gap-2"><span className="w-5 border-t-2 border-dashed border-grafite" />Previsto pelo prazo</span>
        <span className="inline-flex items-center gap-2"><span className="w-5 border-t-2 border-traco" />Concluído</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
        aria-label={`Curva de entregas: ${feitoEm(hoje)} concluídas de ${total}; ${previstoEm(hoje)} previstas até hoje.`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="var(--linha)" />
            <text x={m.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--grafite)">{v}</text>
          </g>
        ))}
        {hojeDentro && (
          <g>
            <line x1={x(hoje)} x2={x(hoje)} y1={m.t} y2={H - m.b} stroke="var(--sinal)" strokeDasharray="3 3" />
            <text x={x(hoje)} y={m.t - 3} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--atencao)">hoje</text>
          </g>
        )}
        <path d={plan} fill="none" stroke="var(--grafite)" strokeWidth="2" strokeDasharray="5 4" />
        <path d={real} fill="none" stroke="var(--traco)" strokeWidth="2.5" />
        <circle cx={x(ultimo)} cy={y(feitoEm(ultimo))} r="4.5" fill="var(--traco)" stroke="var(--folha)" strokeWidth="2" />
        <text x={W - m.r} y={H - 8} textAnchor="end" fontSize="11" fill="var(--grafite)">{curta(fim)}</text>
        <text x={m.l} y={H - 8} fontSize="11" fill="var(--grafite)">{curta(ini)}</text>
        {/* camada de hover: uma faixa por amostra, com dica nativa */}
        {amostras.slice(0, -1).map((t, i) => (
          <rect key={i} x={x(t)} y={m.t} width={(W - m.l - m.r) / N} height={H - m.t - m.b} fill="transparent">
            <title>{`${data(new Date(t).toISOString())} · previstas ${previstoEm(t)} · ${t <= hoje ? `concluídas ${feitoEm(t)}` : "futuro"}`}</title>
          </rect>
        ))}
      </svg>
    </div>
  );
}

const ORDEM_STATUS = [
  ["concluido", "Concluída", "var(--traco)"],
  ["em_andamento", "Em andamento", "var(--petroleo)"],
  ["atrasado", "Atrasada", "var(--sinal)"],
  ["nao_iniciado", "Não iniciada", "var(--neutro)"],
  ["cancelado", "Cancelada", "var(--neutro-claro)"],
] as const;

export function DashboardProjeto({ itens, inicio, termino, registros, avaliacoes, okrs, indicadores, health }: {
  itens: ItemDash[]; inicio: string | null; termino: string | null;
  registros: { criado_em: string }[]; avaliacoes: Avaliacao[];
  okrs: { id: number; titulo: string; pct: number; krs: number }[];
  indicadores: Indicador[];
  health: { nota: number; motivo: string | null; registrado_em: string } | null;
}) {
  // eslint-disable-next-line react-hooks/purity -- componente de servidor, renderizado por requisição
  const hoje = Date.now();
  const entregas = itens.filter((i) => i.tipo === "entrega");
  const ativas = entregas.filter((i) => i.status !== "cancelado");
  const vencida = (i: ItemDash) => i.status !== "concluido" && i.status !== "cancelado" && !!i.prazo && ts(i.prazo) < hoje - DIA / 2;
  const statusDe = (i: ItemDash) => (vencida(i) && i.status !== "atrasado" ? "atrasado" : i.status);
  const concluidas = ativas.filter((i) => i.status === "concluido").length;
  const atrasadas = ativas.filter((i) => statusDe(i) === "atrasado").length;
  const pesoTot = ativas.reduce((a, i) => a + Number(i.peso), 0);
  const avanco = pesoTot ? (100 * ativas.filter((i) => i.status === "concluido").reduce((a, i) => a + Number(i.peso), 0)) / pesoTot : 0;
  const decorrido = inicio && termino ? Math.max(0, Math.min(100, (100 * (hoje - ts(inicio))) / Math.max(DIA, ts(termino) - ts(inicio)))) : null;
  const proxima = ativas.filter((i) => i.status !== "concluido" && i.prazo && ts(i.prazo) >= hoje - DIA / 2)
    .sort((a, b) => ts(a.prazo!) - ts(b.prazo!))[0];

  // status das entregas
  const porStatus = ORDEM_STATUS.map(([k, rot, cor]) => ({ k, rot, cor, n: entregas.filter((i) => statusDe(i) === k).length })).filter((s) => s.n);

  // macroetapas
  const macros = itens.filter((i) => i.tipo === "macroetapa").map((m) => {
    const f = itens.filter((i) => i.pai_id === m.id && i.status !== "cancelado");
    const p = f.reduce((a, i) => a + Number(i.peso), 0);
    const pct = p ? (100 * f.filter((i) => i.status === "concluido").reduce((a, i) => a + Number(i.peso), 0)) / p : 0;
    const atr = f.filter((i) => statusDe(i) === "atrasado").length;
    return { id: m.id, nome: m.titulo, pct, figura: `${num(pct)}%`, alerta: atr ? `${atr} atrasada${atr > 1 ? "s" : ""}` : undefined, dica: `${m.titulo}: ${f.filter((i) => i.status === "concluido").length}/${f.length} entregas` };
  });

  // diário por semana (12 semanas)
  const seg = new Date(); seg.setHours(0, 0, 0, 0); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7));
  const semanas = Array.from({ length: 12 }, (_, i) => {
    const a = seg.getTime() - (11 - i) * 7 * DIA;
    return { inicio: curta(a), total: registros.filter((r) => { const t = ts(r.criado_em); return t >= a && t < a + 7 * DIA; }).length };
  });
  const maxSem = Math.max(1, ...semanas.map((s) => s.total));

  // satisfação: último valor por tipo
  const ultima = (t: string) => avaliacoes.filter((a) => a.tipo === t).sort((a, b) => ts(b.registrado_em) - ts(a.registrado_em))[0];
  const satisf = [["nps", "NPS", "-100 a 100"], ["csat", "C-SAT", "0 a 100"], ["ces", "CES", "1 a 7, menor é melhor"]] as const;

  // indicadores: último × meta
  const inds = indicadores.map((ind) => {
    const meds = [...(ind.indicador_medicoes ?? [])].sort((a, b) => b.referencia.localeCompare(a.referencia));
    const v = meds[0] ? Number(meds[0].valor) : null;
    const meta = ind.meta !== null ? Number(ind.meta) : null;
    const pct = v === null || !meta ? 0 : ind.sentido === "menor_melhor" ? (v <= meta ? 100 : (100 * meta) / v) : (100 * v) / meta;
    return {
      id: ind.id, nome: ind.nome, pct,
      figura: v === null ? "—" : `${num(v, 1)}${ind.unidade && ind.unidade.length <= 2 ? ind.unidade : ""}`,
      dica: `${ind.nome}: ${v === null ? "sem medição" : num(v, 2)}${ind.unidade ? ` ${ind.unidade}` : ""}${meta !== null ? ` · meta ${num(meta, 2)}` : " · sem meta"}`,
    };
  });

  const kpis: [string, string, string?][] = [
    ["Avanço do escopo", `${num(avanco)}%`, decorrido !== null ? `${num(decorrido)}% do prazo decorrido` : undefined],
    ["Entregas concluídas", `${concluidas}/${ativas.length}`],
    ["Atrasadas", String(atrasadas), atrasadas ? "▲ requer atenção" : "nenhuma"],
    ["Próxima entrega", proxima ? data(proxima.prazo) : "—", proxima?.titulo],
    ["Registros no diário", String(registros.filter((r) => ts(r.criado_em) > hoje - 30 * DIA).length), "últimos 30 dias"],
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="titulo text-2xl">Dashboard <span className="destaque">do projeto</span></h2>
        <p className="rotulo">atualizado a cada acesso</p>
      </div>

      {/* faixa de KPIs */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {kpis.map(([k, v, sub]) => (
          <div key={k} className={`rounded-[16px] p-4 ${k === "Avanço do escopo" ? "bg-tinta text-white" : "cartao"}`}>
            <p className={`rotulo ${k === "Avanço do escopo" ? "!text-turquesa" : ""}`}>{k}</p>
            <p className="titulo text-2xl lg:text-3xl mt-1 tabular-nums">{v}</p>
            {sub && <p className={`text-xs mt-1 truncate ${k === "Atrasadas" && atrasadas ? "font-semibold text-atencao" : k === "Avanço do escopo" ? "text-white/70" : "text-grafite"}`} title={sub}>{sub}</p>}
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-5">
        <Cartao titulo="Curva de entregas" sub="Acumulado de entregas previstas pelo prazo × concluídas">
          <CurvaEntregas entregas={ativas} inicio={inicio} termino={termino} />
        </Cartao>

        <Cartao titulo="Entregas por status" sub={`${entregas.length} entregas no escopo`}>
          {porStatus.length ? (
            <>
              <div className="flex h-6 gap-[2px] rounded-[6px] overflow-hidden" role="img"
                aria-label={porStatus.map((s) => `${s.rot}: ${s.n}`).join(", ")}>
                {porStatus.map((s) => (
                  <span key={s.k} className="barra-encher h-full" title={`${s.rot}: ${s.n}`} style={{ width: `${(100 * s.n) / entregas.length}%`, background: s.cor }} />
                ))}
              </div>
              <ul className="mt-4 space-y-2">
                {porStatus.map((s) => (
                  <li key={s.k} className="flex items-center gap-2 text-sm">
                    <span className="w-3 h-3 rounded-[3px] shrink-0" style={{ background: s.cor, border: s.k === "cancelado" ? "1px solid var(--linha)" : undefined }} />
                    <span className="flex-1">{s.k === "atrasado" && <span className="text-atencao font-semibold">▲ </span>}{s.rot}</span>
                    <span className="tabular-nums font-semibold">{s.n}</span>
                    <span className="tabular-nums text-grafite w-10 text-right">{num((100 * s.n) / entregas.length)}%</span>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="text-sm text-grafite">Sem entregas no escopo ainda.</p>}
        </Cartao>

        <Cartao titulo="Avanço por macroetapa" sub="% das entregas concluídas, ponderado pelo peso">
          <Medidores itens={macros} cor="var(--traco)" vazio="O escopo não tem macroetapas." />
        </Cartao>

        <Cartao titulo="OKRs" sub="Progresso de cada objetivo">
          <Medidores itens={okrs.map((o) => ({ id: o.id, nome: o.titulo, pct: o.pct, figura: `${num(o.pct)}%`, dica: `${o.titulo}: ${num(o.pct)}% · ${o.krs} KRs` }))}
            cor="var(--petroleo)" vazio="Nenhum objetivo cadastrado na aba OKRs." />
        </Cartao>

        <Cartao titulo="Atividade no diário" sub={`${semanas.reduce((a, s) => a + s.total, 0)} registros nas últimas 12 semanas`}>
          <div className="h-36 flex items-end gap-1.5 border-b border-grafite/40" role="img"
            aria-label={`Registros por semana: ${semanas.map((s) => s.total).join(", ")}`}>
            {semanas.map((s) => (
              <div key={s.inicio} className="group flex-1 h-full flex flex-col justify-end items-center" title={`Semana de ${s.inicio}: ${s.total} registro(s)`}>
                <span className="text-xs tabular-nums text-grafite opacity-0 group-hover:opacity-100 mb-1">{s.total}</span>
                <span className="w-full max-w-8 rounded-t-[4px] bg-traco group-hover:bg-petroleo transition-colors"
                  style={{ height: `${(s.total / maxSem) * 85}%`, minHeight: s.total ? 3 : 0 }} />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5 mt-1.5">
            {semanas.map((s, i) => <span key={s.inicio} className="flex-1 text-center rotulo !text-[0.55rem]">{i % 2 ? "" : s.inicio}</span>)}
          </div>
        </Cartao>

        <Cartao titulo="Satisfação do cliente" sub="Última avaliação registrada pelo CS">
          <dl className="grid grid-cols-3 gap-3">
            {satisf.map(([k, rot, escala]) => {
              const a = ultima(k);
              return (
                <div key={k} className="rounded-[12px] bg-papel p-3" title={`${rot} (${escala})`}>
                  <dt className="rotulo">{rot}</dt>
                  <dd className="titulo text-2xl mt-1 tabular-nums">{a ? num(a.valor, 1) : "—"}</dd>
                  <dd className="text-xs text-grafite">{a ? `${a.etapa === "intermediaria" ? "intermediária" : a.etapa ?? ""} · ${data(a.registrado_em)}` : "sem registro"}</dd>
                </div>
              );
            })}
          </dl>
          <div className="mt-3 rounded-[12px] bg-papel p-3 flex flex-wrap items-center justify-between gap-2">
            <span className="rotulo">Health score</span>
            {health ? <SeloHealth nota={health.nota} /> : <span className="text-xs text-grafite">sem registro</span>}
            {health?.motivo && <span className="basis-full text-sm text-grafite line-clamp-2" title={health.motivo}>{health.motivo}</span>}
          </div>
        </Cartao>

        <Cartao titulo="Indicadores do projeto" sub="Última medição em relação à meta" className="lg:col-span-2">
          <Medidores itens={inds} cor="var(--traco)" vazio="Nenhum indicador criado. Crie na aba Registro." />
        </Cartao>
      </div>
    </div>
  );
}
