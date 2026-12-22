import Link from "next/link";
import { Topo } from "@/components/Topo";
import { acessoTotal, exigirEu, soLeitura } from "@/lib/sessao";
import { data, dataHora, num } from "@/lib/formato";
import { progresso } from "@/lib/okr";
import { BotaoDispensar } from "./BotaoDispensar";

type Alerta = { chave: string; projeto_id: number; projeto: string; tipo: string; gravidade: number; titulo: string; detalhe: string | null; aba: string };
type Entrega = {
  id: number; projeto_id: number; titulo: string; prazo: string | null; status: string;
  responsavel_id: number | null; membros: { nome: string } | null; projetos: { nome: string } | null;
};

const fuso = "America/Sao_Paulo";
const diaISO = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: fuso });
const GRAVIDADE: Record<number, { rotulo: string; cor: string }> = {
  3: { rotulo: "■ Urgente", cor: "border-erro bg-critico-fundo/60" },
  2: { rotulo: "▲ Atenção", cor: "border-sinal bg-papel" },
  1: { rotulo: "● Lembrete", cor: "border-traco bg-papel" },
};
const LIMITE = 25;

/** Datas de referência da página, no fuso de São Paulo (a página é dinâmica: calcula a cada acesso). */
function referencias() {
  const agora = Date.now();
  return {
    hoje: diaISO(new Date(agora)),
    em7: diaISO(new Date(agora + 7 * 86400000)),
    corteCheckin: agora - 7 * 86400000,
    hora: Number(new Date(agora).toLocaleString("en-US", { timeZone: fuso, hour: "numeric", hour12: false })),
    dataLonga: new Date(agora).toLocaleDateString("pt-BR", { timeZone: fuso, weekday: "long", day: "numeric", month: "long" }),
  };
}

export default async function MeuDia() {
  const { supabase, eu } = await exigirEu();
  const leitor = soLeitura(eu.papel);
  const total = acessoTotal(eu.papel);
  const { hoje, em7, corteCheckin, hora, dataLonga } = referencias();

  // projetos do dia a dia: diretoria → todos em andamento; gerente/CS → onde tem essa função; consultor → equipe
  const { data: vinculos } = await supabase.from("projeto_membros").select("projeto_id, funcao").eq("membro_id", eu.membro_id);
  const meus = (vinculos ?? []).filter((v) => leitor || v.funcao === "gerente" || v.funcao === "cs").map((v) => Number(v.projeto_id));
  let cp = supabase.from("projetos").select("id, nome").eq("status", "Em andamento").is("arquivado_em", null).order("nome");
  if (!total) cp = cp.in("id", meus.length ? meus : [0]);
  const { data: projs } = await cp;
  const projetos = new Map((projs ?? []).map((p) => [Number(p.id), p.nome as string]));
  const ids = [...projetos.keys()];
  const temProjetos = ids.length > 0;

  const [alertasR, entregasR, minhasR, registrosR, krsR] = await Promise.all([
    leitor ? { data: [] } : supabase.rpc("meus_alertas"),
    temProjetos
      ? supabase.from("escopo_itens").select("id, projeto_id, titulo, prazo, status, responsavel_id, membros(nome), projetos(nome)")
          .in("projeto_id", ids).eq("tipo", "entrega").not("status", "in", "(concluido,cancelado)")
          .or(`prazo.lte.${em7},status.eq.atrasado`).order("prazo", { nullsFirst: false }).limit(200)
      : { data: [] },
    supabase.from("escopo_itens").select("id, projeto_id, titulo, prazo, status, responsavel_id, membros(nome), projetos(nome)")
      .eq("responsavel_id", eu.membro_id).eq("tipo", "entrega").not("status", "in", "(concluido,cancelado)")
      .order("prazo", { nullsFirst: false }).limit(50),
    !leitor && temProjetos
      ? supabase.from("projeto_registros").select("id, projeto_id, tipo, titulo, criado_em, automatico, membros(nome)")
          .in("projeto_id", ids).order("criado_em", { ascending: false }).limit(12)
      : { data: [] },
    !leitor && temProjetos
      ? supabase.from("okr_krs").select("id, projeto_id, titulo, valor_inicial, meta, valor_atual, unidade, prazo, created_at").in("projeto_id", ids)
      : { data: [] },
  ]);
  const alertas = (alertasR.data ?? []) as Alerta[];
  const entregas = (entregasR.data ?? []) as unknown as Entrega[];
  const atrasadas = entregas.filter((e) => e.status === "atrasado" || (e.prazo && e.prazo < hoje));
  const semana = entregas.filter((e) => !atrasadas.includes(e) && e.prazo && e.prazo >= hoje && e.prazo <= em7);
  const minhas = ((minhasR.data ?? []) as unknown as Entrega[]);
  const registros = (registrosR.data ?? []) as unknown as { id: number; projeto_id: number; tipo: string; titulo: string; criado_em: string; automatico: boolean; membros: { nome: string } | null }[];

  // KRs abertos sem check-in há mais de 7 dias
  type KrLinha = { id: number; projeto_id: number; titulo: string; valor_inicial: number; meta: number; valor_atual: number | null; unidade: string | null; prazo: string | null; created_at: string };
  const krs = ((krsR.data ?? []) as KrLinha[]).filter((k) => progresso(k.valor_inicial, k.meta, k.valor_atual) < 100);
  const { data: cis } = krs.length
    ? await supabase.from("okr_checkins").select("kr_id, registrado_em").in("kr_id", krs.map((k) => k.id)).order("registrado_em", { ascending: false })
    : { data: [] };
  const ultimo = new Map<number, string>();
  (cis ?? []).forEach((c) => { if (!ultimo.has(Number(c.kr_id))) ultimo.set(Number(c.kr_id), c.registrado_em); });
  const pendentes = krs
    .map((k) => ({ ...k, ultimo: ultimo.get(k.id) ?? null }))
    .filter((k) => new Date(k.ultimo ?? k.created_at).getTime() < corteCheckin)
    .sort((a, b) => (a.ultimo ?? a.created_at).localeCompare(b.ultimo ?? b.created_at));

  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const primeiroNome = eu.nome.split(" ")[0];
  const nomeProj = (id: number) => projetos.get(Number(id)) ?? "projeto";
  const urgentes = alertas.filter((a) => a.gravidade === 3).length;

  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-7xl mx-auto px-5 py-8 space-y-6">
        <header>
          <p className="rotulo">{dataLonga}</p>
          <h1 className="titulo text-4xl mt-1">{saudacao}, <span className="destaque">{primeiroNome}.</span></h1>
          <p className="text-grafite mt-2 text-sm max-w-2xl">
            {!temProjetos
              ? leitor ? "Você ainda não está na equipe de nenhum projeto em andamento." : "Você não é gerente nem CS de nenhum projeto em andamento."
              : <>
                  {leitor ? "Projetos da sua equipe" : total ? "Todos os projetos em andamento" : "Seus projetos em andamento"}: {projetos.size}.
                  {!leitor && ` ${alertas.length ? `${alertas.length} alerta(s)${urgentes ? `, ${urgentes} urgente(s)` : ""}.` : "Nenhum alerta aberto."}`}
                  {` ${atrasadas.length} entrega(s) atrasada(s) e ${semana.length} vencendo nos próximos 7 dias.`}
                </>}
          </p>
        </header>

        {!leitor && (
          <section className="cartao p-5" aria-labelledby="t-alertas">
            <h2 id="t-alertas" className="titulo text-2xl font-bold">Alertas</h2>
            <p className="text-sm text-grafite">O que precisa da sua atenção nos projetos. Dispensar esconde por 7 dias, ou até a situação mudar.</p>
            <ul className="mt-4 space-y-2">
              {alertas.slice(0, LIMITE).map((a) => (
                <li key={a.chave} data-linha className={`border-l-4 ${GRAVIDADE[a.gravidade]?.cor ?? "border-linha bg-papel"} rounded-r-[12px] p-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1`}>
                  <div className="min-w-0">
                    <p className="rotulo">{GRAVIDADE[a.gravidade]?.rotulo} · {a.projeto}</p>
                    <p className="font-semibold">{a.titulo}</p>
                    {a.detalhe && <p className="text-sm text-grafite line-clamp-2">{a.detalhe}</p>}
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <Link href={a.aba === "geral" ? `/projetos/${a.projeto_id}` : `/projetos/${a.projeto_id}?aba=${a.aba}`}
                      className="alvo text-sm font-semibold text-traco underline-offset-4 hover:underline">Abrir</Link>
                    <BotaoDispensar chave={a.chave} />
                  </div>
                </li>
              ))}
              {alertas.length > LIMITE && <li className="text-sm text-grafite">E mais {alertas.length - LIMITE} alerta(s).</li>}
              {!alertas.length && <li className="text-sm text-grafite">Tudo em dia por aqui.</li>}
            </ul>
          </section>
        )}

        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <ListaEntregas titulo="Atrasadas" vazio="Nenhuma entrega atrasada." itens={atrasadas} nomeProj={nomeProj} eu={eu.membro_id} destaque />
          <ListaEntregas titulo="Vencem nos próximos 7 dias" vazio="Nada vence nesta semana." itens={semana} nomeProj={nomeProj} eu={eu.membro_id} />
          {minhas.length > 0 && (
            <ListaEntregas titulo="Entregas sob sua responsabilidade" vazio="" itens={minhas} eu={eu.membro_id} nomeProj={nomeProj} />
          )}

          {!leitor && (
            <section className="cartao p-5">
              <h2 className="titulo text-xl font-bold">Check-ins de OKR pendentes</h2>
              <p className="text-sm text-grafite">KRs em aberto sem atualização há mais de 7 dias.</p>
              <ul className="mt-3 divide-y divide-linha">
                {pendentes.slice(0, LIMITE).map((k) => (
                  <li key={k.id} className="py-2 flex justify-between gap-3">
                    <span className="min-w-0">
                      <Link href={`/projetos/${k.projeto_id}?aba=okrs`} className="font-medium hover:text-traco">{k.titulo}</Link>
                      <span className="rotulo block">{nomeProj(k.projeto_id)} · {k.ultimo ? `último check-in ${data(k.ultimo)}` : "nenhum check-in"}</span>
                    </span>
                    <span className="text-sm tabular-nums shrink-0">{num(progresso(k.valor_inicial, k.meta, k.valor_atual))}%</span>
                  </li>
                ))}
                {!pendentes.length && <li className="py-2 text-sm text-grafite">Todos os KRs estão com check-in em dia.</li>}
              </ul>
            </section>
          )}

          {!leitor && (
            <section className="cartao p-5">
              <h2 className="titulo text-xl font-bold">Últimos registros</h2>
              <p className="text-sm text-grafite">O que mudou nos projetos.</p>
              <ul className="mt-3 divide-y divide-linha">
                {registros.map((r) => (
                  <li key={r.id} className="py-2">
                    <Link href={`/projetos/${r.projeto_id}?aba=diario`} className="text-sm font-medium hover:text-traco line-clamp-2">{r.titulo}</Link>
                    <span className="rotulo block">{nomeProj(r.projeto_id)} · {dataHora(r.criado_em)}{r.membros?.nome ? ` · ${r.membros.nome}` : ""}</span>
                  </li>
                ))}
                {!registros.length && <li className="py-2 text-sm text-grafite">Nenhum registro ainda.</li>}
              </ul>
            </section>
          )}
        </div>
      </main>
    </>
  );
}

function ListaEntregas({ titulo, vazio, itens, nomeProj, eu, destaque = false }: {
  titulo: string; vazio: string; itens: Entrega[]; nomeProj: (id: number) => string; eu: number; destaque?: boolean;
}) {
  return (
    <section className="cartao p-5">
      <h2 className="titulo text-xl font-bold">{titulo} {itens.length > 0 && <span className="text-grafite font-normal">({itens.length})</span>}</h2>
      <ul className="mt-3 divide-y divide-linha">
        {itens.slice(0, LIMITE).map((e) => (
          <li key={e.id} className="py-2 flex justify-between gap-3">
            <span className="min-w-0">
              <Link href={`/projetos/${e.projeto_id}`} className="font-medium hover:text-traco">{e.titulo}</Link>
              <span className="rotulo block">
                {e.projetos?.nome ?? nomeProj(e.projeto_id)}
                {e.responsavel_id === eu ? " · você" : e.membros?.nome ? ` · ${e.membros.nome}` : ""}
              </span>
            </span>
            <span className={`text-sm tabular-nums shrink-0 ${destaque ? "text-erro font-semibold" : ""}`}>{e.prazo ? data(e.prazo) : "sem prazo"}</span>
          </li>
        ))}
        {itens.length > LIMITE && <li className="py-2 text-sm text-grafite">E mais {itens.length - LIMITE}.</li>}
        {!itens.length && <li className="py-2 text-sm text-grafite">{vazio}</li>}
      </ul>
    </section>
  );
}
