import Link from "next/link";
import { Topo } from "@/components/Topo";
import { Regua, type ItemRegua } from "@/components/Regua";
import { LogoProjeto } from "@/components/LogoProjeto";
import { Dashboard } from "@/components/Dashboard";
import { IndicadoresGerais } from "@/components/IndicadoresGerais";
import { SeloHealth } from "@/components/Health";
import { progressoObjetivo, type KR } from "@/lib/okr";
import { acessoTotal, exigirEu, soLeitura } from "@/lib/sessao";
import { COR_STATUS, STATUS_PROJETO, num } from "@/lib/formato";

type Linha = {
  projeto_id: number; nome: string; status: string | null; servico: string | null; inicio: string | null; termino: string | null;
  interno: boolean; gerentes: string | null; cs: string | null; escopo_documento_id: number | null; arquivado_em: string | null; health_atual: number | null;
  total_itens: number; concluidos: number; atrasados: number; avanco_pct: number | null; proximo_prazo: string | null;
  nps_atual: number | null; csat_atual: number | null; ces_atual: number | null; idp: number | null;
  total_registros: number; ultimo_registro_em: string | null; logo_path: string | null;
};

export default async function Painel({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; vista?: string; arquivados?: string; aviso?: string }> }) {
  const { supabase, eu, pode } = await exigirEu();
  const sp = await searchParams;
  const leitor = soLeitura(eu.papel);
  const vista = sp.vista === "dashboard" && !leitor ? "dashboard" : "projetos";
  const status = vista === "dashboard" ? undefined : sp.status;
  const q = vista === "dashboard" ? undefined : sp.q;

  let consulta = supabase.from("painel_projetos").select("*").order("status").order("nome");
  if (status) consulta = consulta.eq("status", status);
  if (q) consulta = consulta.ilike("nome", `%${q}%`);
  const arquivados = vista === "projetos" && sp.arquivados === "1";
  consulta = arquivados ? consulta.not("arquivado_em", "is", null) : consulta.is("arquivado_em", null);
  const { data: linhas = [] } = await consulta.returns<Linha[]>();
  const ids = (linhas ?? []).map((l) => l.projeto_id);
  // a API devolve no máximo 1000 linhas por consulta: busca o escopo em páginas
  type ItemEscopo = ItemRegua & { projeto_id: number; pai_id: number | null };
  const itens: ItemEscopo[] = [];
  for (let de = 0; ids.length; de += 1000) {
    const { data: pag } = await supabase.from("escopo_itens").select("id, projeto_id, pai_id, titulo, prazo, status, tipo")
      .in("projeto_id", ids).order("ordem").order("id").range(de, de + 999);
    itens.push(...((pag ?? []) as ItemEscopo[]));
    if ((pag ?? []).length < 1000) break;
  }
  const porProjeto = new Map<number, ItemEscopo[]>();
  itens.forEach((i) => porProjeto.set(i.projeto_id, [...(porProjeto.get(i.projeto_id) ?? []), i]));
  /** primeira macroetapa com entrega em aberto */
  const etapa = (pid: number) => {
    const l = porProjeto.get(pid) ?? [];
    return l.find((m) => m.tipo === "macroetapa" && l.some((i) => i.pai_id === m.id && i.status !== "concluido" && i.status !== "cancelado"))?.titulo;
  };

  const L = linhas ?? [];
  // logos dos clientes (bucket privado → URLs assinadas em lote)
  const comLogo = L.filter((l) => l.logo_path);
  const logos = new Map<number, string>();
  if (comLogo.length) {
    const { data: urls } = await supabase.storage.from("projetos").createSignedUrls(comLogo.map((l) => l.logo_path!), 3600);
    (urls ?? []).forEach((u, i) => u.signedUrl && logos.set(comLogo[i].projeto_id, u.signedUrl));
  }
  const media = (k: "nps_atual" | "csat_atual") => {
    const v = L.map((l) => l[k]).filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + Number(b), 0) / v.length : null;
  };
  const total = acessoTotal(eu.papel);

  // dados extras do dashboard (só quando a aba está aberta)
  let okrDash: { id: number; nome: string; pct: number; krs: number }[] = [];
  let semanas: { inicio: string; total: number }[] = [];
  const podeGerais = total || eu.papel === "gerente";
  const { data: gerais } = vista === "dashboard" && podeGerais
    ? await supabase.from("indicadores_personalizados").select("id, nome, unidade, formula, meta, sentido, periodicidade, indicador_medicoes(valor, referencia)").is("projeto_id", null).order("nome")
    : { data: [] };
  if (vista === "dashboard" && ids.length) {
    const desde = new Date();
    desde.setHours(0, 0, 0, 0);
    desde.setDate(desde.getDate() - ((desde.getDay() + 6) % 7) - 7 * 7); // segunda-feira de 8 semanas atrás
    const [{ data: krs }, { data: regs }] = await Promise.all([
      supabase.from("okr_krs").select("projeto_id, objetivo_id, valor_inicial, meta, valor_atual, peso").in("projeto_id", ids),
      supabase.from("projeto_registros").select("criado_em").in("projeto_id", ids).neq("tipo", "criacao").gte("criado_em", desde.toISOString()),
    ]);
    const porProj = new Map<number, KR[]>();
    (krs ?? []).forEach((k) => porProj.set(k.projeto_id, [...(porProj.get(k.projeto_id) ?? []), k as unknown as KR]));
    okrDash = [...porProj.entries()].map(([pid, ks]) => {
      const objs = [...new Set(ks.map((k) => k.objetivo_id))];
      const pct = objs.reduce((a, o) => a + progressoObjetivo(ks.filter((k) => k.objetivo_id === o)), 0) / objs.length;
      return { id: pid, nome: L.find((l) => l.projeto_id === pid)?.nome ?? "?", pct, krs: ks.length };
    });
    semanas = Array.from({ length: 8 }, (_, i) => {
      const ini = new Date(desde); ini.setDate(ini.getDate() + i * 7);
      const fim = new Date(ini); fim.setDate(fim.getDate() + 7);
      const total = (regs ?? []).filter((r) => { const t = new Date(r.criado_em); return t >= ini && t < fim; }).length;
      return { inicio: ini.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), total };
    });
  }

  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-7xl mx-auto px-5 py-8">
        <section className="escuro relative overflow-hidden bg-tinta text-white rounded-[24px] p-6 md:p-8">
          <div aria-hidden className="absolute -right-24 -top-32 w-96 h-96 rounded-full bg-turquesa/15 blur-3xl" />
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="selo">{total ? "Visão completa · todos os projetos" : leitor ? "Projetos da sua equipe · só leitura" : eu.papel === "cs" ? "Projetos em que você é CS" : "Projetos em que você é gerente"}</span>
              <h1 className="titulo text-4xl md:text-5xl mt-4">
                {total ? <>Todos os projetos, <span className="destaque">num só lugar.</span></> : <>Seus <span className="destaque">projetos.</span></>}
              </h1>
            </div>
            <div className="w-full sm:w-auto flex flex-wrap gap-2 items-center">
            {total && pode("novo_projeto") && <Link href="/projetos/novo" className="btn !bg-turquesa !text-tinta hover:!bg-white">Novo projeto</Link>}
            <form className="flex-1 min-w-48 sm:w-72">
              <input name="q" defaultValue={q} placeholder="Buscar projeto" aria-label="Buscar projeto"
                className="!bg-white/10 !border-white/20 !text-white placeholder:!text-white/50" />
              {arquivados && <input type="hidden" name="arquivados" value="1" />}
            </form>
            </div>
          </div>

          {total && (
            <dl className="relative mt-8 grid grid-cols-2 md:grid-cols-5 gap-px bg-white/10 rounded-[16px] overflow-hidden">
              {[
                ["Em andamento", L.filter((l) => l.status === "Em andamento").length],
                ["Entregas atrasadas", L.filter((l) => l.status === "Em andamento").reduce((a, l) => a + Number(l.atrasados ?? 0), 0)],
                ["Sem escopo anexado", L.filter((l) => l.status === "Em andamento" && !l.escopo_documento_id).length],
                ["NPS médio", num(media("nps_atual"), 1)],
                ["C-SAT médio", num(media("csat_atual"), 1)],
              ].map(([rotulo, valor]) => (
                <div key={rotulo as string} className="p-4 bg-tinta">
                  <dt className="rotulo !text-white/60">{rotulo}</dt>
                  <dd className="titulo text-3xl mt-1 text-turquesa">{valor}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {sp.aviso === "senha" && <p role="status" className="cartao mt-6 p-4 text-sm border-l-4 !border-l-ok">Senha alterada. Use a nova senha nos próximos acessos.</p>}

        {!leitor && <nav className="mt-6 flex gap-1 border-b border-linha" aria-label="Visão da carteira">
          {[["projetos", "Projetos"], ["dashboard", "Dashboard"]].map(([k, rot]) => (
            <Link key={k} href={k === "projetos" ? "/" : "/?vista=dashboard"} aria-current={vista === k ? "page" : undefined}
              className={`px-4 py-2.5 -mb-px border-b-2 text-sm font-semibold ${vista === k ? "border-traco text-tinta" : "border-transparent text-grafite hover:text-tinta"}`}>{rot}</Link>
          ))}
        </nav>}

        {vista === "dashboard" ? (
          <div className="mt-5">
            <Dashboard linhas={L} okr={okrDash} semanas={semanas} />
            {podeGerais && <IndicadoresGerais indicadores={gerais ?? []} podeCriar={pode("indicadores")} podeMedir={pode("medicoes")} />}
          </div>
        ) : (<>
        <nav className="mt-5 flex flex-wrap gap-2 text-sm" aria-label="Filtrar por status">
          <Link href="/" className={`px-3 py-1 rounded-full border ${!status && !arquivados ? "bg-petroleo text-white border-petroleo" : "border-linha bg-folha"}`}>Todos</Link>
          {STATUS_PROJETO.map((s) => (
            <Link key={s} href={`/?status=${encodeURIComponent(s)}`}
              className={`px-3 py-1 rounded-full border ${status === s ? "bg-petroleo text-white border-petroleo" : "border-linha bg-folha"}`}>{s}</Link>
          ))}
          <Link href="/?arquivados=1" className={`px-3 py-1 rounded-full border ${arquivados ? "bg-petroleo text-white border-petroleo" : "border-dashed border-grafite/50 bg-folha"}`}>Arquivados</Link>
        </nav>

        {L.length === 0 && (
          <p className="cartao mt-4 p-8 text-center text-grafite">
            {arquivados ? "Nenhum projeto arquivado. Para arquivar, abra a ficha do projeto." : q || status ? "Nenhum projeto com esse filtro." : leitor ? "Você ainda não está na equipe de nenhum projeto. Quando a diretoria te colocar em uma equipe, ele aparece aqui." : "Você ainda não está em nenhum projeto. Quando a diretoria te colocar como gerente ou CS, ele aparece aqui."}
          </p>
        )}
        <ul className="mt-5 grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {L.map((l) => (
            <li key={l.projeto_id}>
              <Link href={`/projetos/${l.projeto_id}`}
                className="group cartao !rounded-[20px] overflow-hidden flex flex-col h-full hover:border-traco hover:shadow-[0_12px_32px_-16px_rgb(0_24_30/0.35)] transition">
                <div className="relative">
                  <LogoProjeto url={logos.get(l.projeto_id) ?? null} nome={l.nome}
                    className="h-40 w-full !border-0 !border-b !border-linha text-[1.4rem]" />
                  <span className={`absolute top-3 left-3 text-xs font-semibold px-2.5 py-1 rounded-full shadow-sm ${COR_STATUS[l.status ?? ""] ?? "bg-linha"}`}>
                    {l.status ?? "sem status"}
                  </span>
                  {l.health_atual !== null && <SeloHealth nota={l.health_atual} className="absolute bottom-3 left-3 shadow-sm" />}
                  {l.interno && <span className="absolute top-3 right-3 selo !bg-tinta/80">interno</span>}
                </div>
                <div className="p-5 flex flex-col gap-4 flex-1">
                  <div className="min-w-0">
                    <h2 className="titulo text-xl leading-tight group-hover:text-traco transition-colors">{l.nome}</h2>
                    <p className="text-sm text-grafite mt-1 line-clamp-1">{l.servico ?? "serviço não informado"}</p>
                    {etapa(l.projeto_id) && l.status === "Em andamento" && <p className="text-sm mt-1 line-clamp-1">Etapa: <span className="font-medium">{etapa(l.projeto_id)}</span></p>}
                  </div>
                  <div>
                    <Regua compacta itens={porProjeto.get(l.projeto_id) ?? []} inicio={l.inicio} termino={l.termino} avanco={l.avanco_pct} />
                    <p className="rotulo mt-1.5">
                      {l.total_itens ? `${num(l.avanco_pct)}% · ${l.concluidos}/${l.total_itens} entregas` : "escopo não estruturado"}
                      {Number(l.atrasados) > 0 && <span className="!text-[#8a6200]"> · {l.atrasados} atrasada(s)</span>}
                    </p>
                  </div>
                  <dl className="mt-auto pt-4 border-t border-linha grid grid-cols-[1fr_auto_auto] gap-4 items-end">
                    <div className="min-w-0">
                      <dt className="rotulo">Gerente</dt>
                      <dd className="text-sm font-medium truncate">{l.gerentes?.split(",")[0] ?? "—"}</dd>
                    </div>
                    {(leitor ? [] : [["NPS", l.nps_atual], ["C-SAT", l.csat_atual]]).map(([k, v]) => (
                      <div key={k as string} className="text-right"><dt className="rotulo">{k}</dt><dd className="font-semibold tabular-nums">{num(v as number, 1)}</dd></div>
                    ))}
                  </dl>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        </>)}
      </main>
    </>
  );
}
