import Link from "next/link";
import { num } from "@/lib/formato";

/**
 * Dashboard da carteira de projetos.
 * Formas (guia de dataviz): barras horizontais ranqueadas (status), listas de medidores
 * (escopo, OKRs, satisfação) e colunas semanais (atividade). Uma cor por gráfico, sem eixo duplo;
 * status de alerta sempre com ícone + texto.
 */

export type LinhaDash = {
  projeto_id: number; nome: string; status: string | null; avanco_pct: number | null; total_itens: number;
  atrasados: number; nps_atual: number | null; csat_atual: number | null;
};

function Cartao({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="cartao !rounded-[20px] p-5 md:p-6">
      <h3 className="titulo text-lg">{titulo}</h3>
      {sub && <p className="text-sm text-grafite">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Lista de medidores: nome · barra (0–100) · número. Linha inteira é link e tem destaque no hover. */
function Medidores({ itens, cor, vazio }: {
  itens: { id: number; nome: string; pct: number; figura: string; alerta?: string; dica: string }[];
  cor: string; vazio: string;
}) {
  if (!itens.length) return <p className="text-sm text-grafite">{vazio}</p>;
  return (
    <ul className="space-y-1">
      {itens.map((i) => (
        <li key={i.id}>
          <Link href={`/projetos/${i.id}`} title={i.dica}
            className="grid grid-cols-[minmax(0,10rem)_1fr_3.5rem] sm:grid-cols-[minmax(0,13rem)_1fr_3.5rem] items-center gap-3 rounded-[10px] px-2 py-1.5 hover:bg-papel focus-visible:bg-papel">
            <span className="text-sm truncate">
              {i.nome}
              {i.alerta && <span className="ml-2 text-xs font-semibold text-[#8a6200] whitespace-nowrap">▲ {i.alerta}</span>}
            </span>
            <span className="relative h-2 rounded-full bg-linha/70">
              <span className="barra-encher absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(0, Math.min(100, i.pct))}%`, background: cor }} />
            </span>
            <span className="text-sm text-right tabular-nums font-semibold">{i.figura}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Dashboard({ linhas, okr, semanas }: {
  linhas: LinhaDash[];
  okr: { id: number; nome: string; pct: number; krs: number }[];
  semanas: { inicio: string; total: number }[];
}) {
  // 1) status — barras ranqueadas
  const porStatus = new Map<string, number>();
  linhas.forEach((l) => porStatus.set(l.status ?? "Sem status", (porStatus.get(l.status ?? "Sem status") ?? 0) + 1));
  const status = [...porStatus.entries()].sort((a, b) => b[1] - a[1]);
  const maxStatus = Math.max(1, ...status.map(([, n]) => n));

  // 2) escopo dos projetos em andamento
  const andamento = linhas.filter((l) => l.status === "Em andamento");
  const escopo = andamento.filter((l) => Number(l.total_itens) > 0)
    .sort((a, b) => Number(b.avanco_pct ?? 0) - Number(a.avanco_pct ?? 0))
    .map((l) => ({
      id: l.projeto_id, nome: l.nome, pct: Number(l.avanco_pct ?? 0), figura: `${num(l.avanco_pct)}%`,
      alerta: Number(l.atrasados) > 0 ? `${l.atrasados} atrasada${Number(l.atrasados) > 1 ? "s" : ""}` : undefined,
      dica: `${l.nome}: ${num(l.avanco_pct)}% do escopo concluído`,
    }));
  const semEscopo = andamento.length - escopo.length;

  // 4) satisfação (C-SAT 0–100; NPS ao lado no texto da dica)
  const satisf = linhas.filter((l) => l.csat_atual !== null)
    .sort((a, b) => Number(b.csat_atual) - Number(a.csat_atual))
    .map((l) => ({
      id: l.projeto_id, nome: l.nome, pct: Number(l.csat_atual), figura: `${num(l.csat_atual, 1)}`,
      dica: `${l.nome}: C-SAT ${num(l.csat_atual, 1)}${l.nps_atual !== null ? ` · NPS ${num(l.nps_atual, 1)}` : ""}`,
    }));

  // 5) atividade semanal
  const maxSem = Math.max(1, ...semanas.map((s) => s.total));
  const totalSem = semanas.reduce((a, s) => a + s.total, 0);

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Cartao titulo="Projetos por status" sub={`${linhas.length} projetos na carteira`}>
        <ul className="space-y-2">
          {status.map(([s, n]) => (
            <li key={s} className="grid grid-cols-[8.5rem_1fr_2rem] items-center gap-3" title={`${s}: ${n} projeto(s)`}>
              <span className="text-sm truncate">{s}</span>
              <span className="relative h-5">
                <span className="barra-encher absolute inset-y-0 left-0 rounded-r-[4px] bg-petroleo" style={{ width: `${(n / maxStatus) * 100}%` }} />
              </span>
              <span className="text-sm tabular-nums font-semibold text-right">{n}</span>
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao titulo="Atividade na carteira" sub={`${totalSem} registros nas últimas ${semanas.length} semanas`}>
        <div className="h-40 flex items-end gap-2 border-b border-[#c2c2c2]" role="img"
          aria-label={`Registros por semana: ${semanas.map((s) => s.total).join(", ")}`}>
          {semanas.map((s) => (
            <div key={s.inicio} className="group flex-1 h-full flex flex-col justify-end items-center" title={`Semana de ${s.inicio}: ${s.total} registro(s)`}>
              <span className="text-xs tabular-nums text-grafite opacity-0 group-hover:opacity-100 mb-1">{s.total}</span>
              <span className="w-full max-w-10 rounded-t-[4px] bg-traco group-hover:bg-petroleo transition-colors"
                style={{ height: `${(s.total / maxSem) * 85}%`, minHeight: s.total ? 3 : 0 }} />
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-1.5">
          {semanas.map((s) => <span key={s.inicio} className="flex-1 text-center rotulo !text-[0.6rem]">{s.inicio}</span>)}
        </div>
      </Cartao>

      <Cartao titulo="Avanço do escopo" sub={`Projetos em andamento${semEscopo ? ` · ${semEscopo} sem escopo estruturado` : ""}`}>
        <Medidores itens={escopo} cor="var(--traco)" vazio="Nenhum projeto em andamento tem escopo estruturado ainda." />
      </Cartao>

      <Cartao titulo="OKRs por projeto" sub="Progresso médio dos objetivos">
        <Medidores
          itens={okr.sort((a, b) => b.pct - a.pct).map((o) => ({ id: o.id, nome: o.nome, pct: o.pct, figura: `${num(o.pct)}%`, dica: `${o.nome}: ${num(o.pct)}% · ${o.krs} KRs` }))}
          cor="var(--petroleo)" vazio="Nenhum projeto com OKRs cadastrados." />
      </Cartao>

      <div className="lg:col-span-2">
        <Cartao titulo="Satisfação do cliente" sub="C-SAT mais recente por projeto (passe o mouse para ver o NPS)">
          <Medidores itens={satisf} cor="var(--traco)" vazio="Nenhuma avaliação de satisfação registrada." />
        </Cartao>
      </div>
    </div>
  );
}
