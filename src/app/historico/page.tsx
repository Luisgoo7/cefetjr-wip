import Link from "next/link";
import { Topo } from "@/components/Topo";
import { LerMais } from "@/components/LerMais";
import { redirect } from "next/navigation";
import { exigirEu, soLeitura } from "@/lib/sessao";
import { COR_STATUS, data, dataHora, num } from "@/lib/formato";

const ENCERRADOS = ["Finalizado", "Fidelizado", "Cancelado", "Venda cancelada", "Paralisado"];
const TIPOS: Record<string, string> = {
  nota: "Nota", reuniao: "Reunião", entrega: "Entrega", feedback_cliente: "Feedback do cliente", risco: "Risco", outro: "Outro",
  alteracao: "Alteração", equipe: "Equipe", avaliacao: "Avaliação", indicador: "Indicador / OKR", criacao: "Cadastro",
  documento: "Documento", escopo: "Escopo",
};

type Proj = {
  projeto_id: number; nome: string; status: string | null; servico: string | null; inicio: string | null; termino: string | null;
  gerentes: string | null; csat_atual: number | null; nps_atual: number | null; total_itens: number; concluidos: number; total_registros: number; arquivado_em: string | null;
};

const meses = (ini: string | null, fim: string | null) => {
  if (!ini || !fim) return null;
  const a = new Date(ini + "T12:00:00"), b = new Date(fim + "T12:00:00");
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / (30.44 * 86400000)));
};

export default async function Historico({ searchParams }: {
  searchParams: Promise<{ projeto?: string; tipo?: string; de?: string; ate?: string; pagina?: string }>;
}) {
  const { supabase, eu } = await exigirEu();
  if (soLeitura(eu.papel)) redirect("/");
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina ?? 1));
  const porPagina = 50;

  const { data: projs } = await supabase.from("painel_projetos")
    .select("projeto_id, nome, status, servico, inicio, termino, gerentes, csat_atual, nps_atual, total_itens, concluidos, total_registros, arquivado_em")
    .order("termino", { ascending: false, nullsFirst: false }).returns<Proj[]>();
  const todos = projs ?? [];
  const encerrados = todos.filter((p) => ENCERRADOS.includes(p.status ?? "") || p.arquivado_em);

  let c = supabase.from("projeto_registros")
    .select("id, projeto_id, tipo, titulo, descricao, criado_em, origem, membros(nome), projetos(nome)", { count: "exact" })
    .order("criado_em", { ascending: false })
    .range((pagina - 1) * porPagina, pagina * porPagina - 1);
  if (f.projeto) c = c.eq("projeto_id", Number(f.projeto));
  if (f.tipo) c = c.eq("tipo", f.tipo);
  if (f.de) c = c.gte("criado_em", f.de);
  if (f.ate) c = c.lte("criado_em", f.ate + "T23:59:59");
  const { data: regs, count } = await c;
  const totalPaginas = Math.max(1, Math.ceil((count ?? 0) / porPagina));
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries({ ...f, pagina: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `/historico?${u.toString()}`;
  };

  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-7xl mx-auto px-5 py-8 space-y-8">
        <header>
          <p className="rotulo">Memória dos projetos</p>
          <h1 className="titulo text-4xl mt-1">Histórico dos <span className="destaque">projetos.</span></h1>
          <p className="text-sm text-grafite mt-2 max-w-2xl">Projetos encerrados e tudo o que foi registrado em cada um — alterações, entregas, reuniões, avaliações e OKRs.</p>
        </header>

        {/* projetos encerrados */}
        <section className="cartao !rounded-[20px] overflow-hidden">
          <div className="p-5 pb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="titulo text-xl">Projetos encerrados</h2>
            <p className="rotulo">{encerrados.length} de {todos.length} projetos</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-y border-linha bg-papel/60">
                  {["Projeto", "Status", "Período", "Duração", "Gerente", "Entregas", "C-SAT", "NPS", "Registros"].map((h) => (
                    <th key={h} className={`rotulo font-semibold px-4 py-2.5 ${["C-SAT", "NPS", "Registros", "Duração", "Entregas"].includes(h) ? "text-right" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {encerrados.map((p) => (
                  <tr key={p.projeto_id} className="border-b border-linha last:border-0 hover:bg-papel/60">
                    <td className="px-4 py-2.5">
                      <Link href={`/projetos/${p.projeto_id}`} className="font-semibold hover:text-traco">{p.nome}</Link>
                      <span className="block text-xs text-grafite truncate max-w-64">{p.servico ?? "—"}</span>
                    </td>
                    <td className="px-4 py-2.5"><span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${COR_STATUS[p.status ?? ""] ?? "bg-linha"}`}>{p.status}</span>{p.arquivado_em && <span className="block rotulo mt-1">arquivado</span>}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{data(p.inicio)} → {data(p.termino)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{meses(p.inicio, p.termino) ?? "—"}{meses(p.inicio, p.termino) !== null && " m"}</td>
                    <td className="px-4 py-2.5 truncate max-w-48">{p.gerentes?.split(",")[0] ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{p.total_itens ? `${p.concluidos}/${p.total_itens}` : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{num(p.csat_atual, 1)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{num(p.nps_atual, 1)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <Link href={`/historico?projeto=${p.projeto_id}`} className="hover:text-traco underline-offset-4 hover:underline">{p.total_registros}</Link>
                    </td>
                  </tr>
                ))}
                {!encerrados.length && <tr><td colSpan={9} className="px-4 py-6 text-center text-grafite">Nenhum projeto encerrado visível para o seu perfil.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        {/* linha do tempo */}
        <section className="cartao !rounded-[20px] p-5 md:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="titulo text-xl">Linha do tempo</h2>
            <p className="rotulo">{count ?? 0} registros</p>
          </div>
          <form className="mt-4 grid sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_9rem_9rem_auto] gap-2 items-end">
            <label><span className="rotulo">Projeto</span>
              <select name="projeto" defaultValue={f.projeto ?? ""}>
                <option value="">Todos os projetos</option>
                {[...todos].sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => <option key={p.projeto_id} value={p.projeto_id}>{p.nome}</option>)}
              </select>
            </label>
            <label><span className="rotulo">Tipo</span>
              <select name="tipo" defaultValue={f.tipo ?? ""}>
                <option value="">Todos os tipos</option>
                {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label><span className="rotulo">De</span><input type="date" name="de" defaultValue={f.de} /></label>
            <label><span className="rotulo">Até</span><input type="date" name="ate" defaultValue={f.ate} /></label>
            <div className="flex gap-2">
              <button className="btn">Filtrar</button>
              <Link href="/historico" className="btn btn-linha">Limpar</Link>
            </div>
          </form>

          <ol className="mt-6 relative border-l border-linha ml-1.5">
            {(regs ?? []).map((r) => {
              const proj = r.projetos as unknown as { nome: string } | null;
              const autor = r.membros as unknown as { nome: string } | null;
              return (
                <li key={r.id} className="pl-5 pb-4 relative">
                  <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-traco" />
                  <p className="rotulo">
                    {dataHora(r.criado_em)} · {TIPOS[r.tipo] ?? r.tipo}{autor?.nome ? ` · ${autor.nome}` : r.origem === "planilha" ? " · planilha" : ""}
                  </p>
                  <p className="text-sm">
                    <Link href={`/projetos/${r.projeto_id}`} className="font-semibold hover:text-traco">{proj?.nome}</Link>
                    <span className="text-grafite"> — </span><LerMais texto={r.titulo} />
                  </p>
                  {r.descricao && <p className="text-sm text-grafite"><LerMais texto={r.descricao} /></p>}
                </li>
              );
            })}
            {!regs?.length && <li className="pl-5 text-sm text-grafite">Nenhum registro com esses filtros.</li>}
          </ol>

          {totalPaginas > 1 && (
            <nav className="flex items-center gap-3 text-sm" aria-label="Paginação">
              {pagina > 1 && <Link href={qs(pagina - 1)} className="btn btn-linha">← Mais recentes</Link>}
              <span className="rotulo">Página {pagina} de {totalPaginas}</span>
              {pagina < totalPaginas && <Link href={qs(pagina + 1)} className="btn btn-linha">Mais antigos →</Link>}
            </nav>
          )}
        </section>
      </main>
    </>
  );
}
