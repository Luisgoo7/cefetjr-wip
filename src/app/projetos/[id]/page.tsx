import Link from "next/link";
import { notFound } from "next/navigation";
import { Topo } from "@/components/Topo";
import { Regua } from "@/components/Regua";
import { FormAcao } from "@/components/FormAcao";
import { LerMais } from "@/components/LerMais";
import { SeloHealth } from "@/components/Health";
import { LogoProjeto } from "@/components/LogoProjeto";
import { AbaOkrs } from "./AbaOkrs";
import { AbaFicha, type DadosFicha, type Doc } from "./AbaFicha";
import { SelectAuto } from "@/components/SelectAuto";
import { BotaoConfirmar } from "@/components/BotaoConfirmar";
import { DashboardProjeto, type ItemDash } from "@/components/DashboardProjeto";
import { progressoObjetivo, type KR } from "@/lib/okr";
import { acessoTotal, exigirEu } from "@/lib/sessao";
import { COR_STATUS, STATUS_PROJETO, data, dataHora, num } from "@/lib/formato";
import {
  adicionarItemEscopo, adicionarRegistro, atualizarIndicadores, criarIndicador, editarAvaliacao, editarHealth, editarItemEscopo,
  editarMedicao, editarRegistro, excluirAvaliacao, excluirHealth, excluirItemEscopo, excluirMedicao, excluirRegistro,
  mudarStatusItem, registrarAvaliacao, registrarHealth, registrarMedicao, salvarDriveEtapa, trocarStatusProjeto,
} from "./actions";

type Item = { drive_url?: string | null; id: number; pai_id: number | null; tipo: string; titulo: string; prazo: string | null; status: string; peso: number; descricao: string | null; origem?: string; pipefy_url?: string | null; responsavel_id: number | null };

const STATUS_ITEM: Record<string, string> = {
  nao_iniciado: "Não iniciado", em_andamento: "Em andamento", concluido: "Concluído", atrasado: "Atrasado", cancelado: "Cancelado",
};
const FUNCAO: Record<string, string> = { gerente: "Gerente", cs: "CS", consultor: "Consultor", de_mentor: "DE mentor", orientador: "Orientador" };
const TIPO_REG: Record<string, string> = {
  nota: "Nota", reuniao: "Reunião", entrega: "Entrega", feedback_cliente: "Feedback do cliente", risco: "Risco", outro: "Outro",
  alteracao: "Alteração", equipe: "Equipe", avaliacao: "Avaliação", indicador: "Indicador", criacao: "Cadastro",
  documento: "Documento", escopo: "Escopo",
};
const MARCA_REG: Record<string, string> = {
  risco: "bg-erro", feedback_cliente: "bg-ok", avaliacao: "bg-ok", reuniao: "bg-traco", entrega: "bg-traco",
  documento: "bg-tinta", escopo: "bg-tinta", alteracao: "bg-sinal",
};

export default async function Projeto({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; editar?: string; aviso?: string }>;
}) {
  const { id: idTxt } = await params;
  const sp = await searchParams;
  const pedida = sp.aba;
  const id = Number(idTxt);
  const { supabase, eu, pode } = await exigirEu();

  const [{ data: p }, { data: equipe }, { data: itens }, { data: docs }, { data: avaliacoes }, { data: indicadores }, { data: registros }, { data: healths }] =
    await Promise.all([
      supabase.from("painel_projetos").select("*").eq("projeto_id", id).maybeSingle(),
      supabase.from("projeto_membros").select("funcao, membro_id, origem, membros(nome, papel)").eq("projeto_id", id),
      supabase.from("escopo_itens").select("*").eq("projeto_id", id).order("ordem"),
      supabase.from("projeto_documentos").select("*, membros(nome)").eq("projeto_id", id).order("enviado_em", { ascending: false }),
      supabase.from("avaliacoes_cs").select("*").eq("projeto_id", id).order("registrado_em", { ascending: false }),
      supabase.from("indicadores_personalizados").select("*, indicador_medicoes(id, valor, referencia)").eq("projeto_id", id).order("created_at"),
      supabase.from("projeto_registros").select("*, membros(nome)").eq("projeto_id", id).order("criado_em", { ascending: false }).limit(200),
      supabase.from("health_scores").select("*, membros(nome)").eq("projeto_id", id).order("registrado_em", { ascending: false }).limit(20),
    ]);
  if (!p) notFound();

  const { data: proj } = await supabase.from("projetos").select("pipefy_pipe_id, pipefy_sincronizado_em, drive_url, origem").eq("id", id).maybeSingle();
  const meu = (f: string) => (equipe ?? []).some((e) => e.membro_id === eu.membro_id && e.funcao === f);
  const total = acessoTotal(eu.papel);
  const ehGerente = total || (eu.papel === "gerente" && meu("gerente"));
  const ehCS = total || (eu.papel === "cs" && meu("cs"));
  const podeAtualizar = ehGerente || ehCS;
  /** consultor, DE mentor, orientador: vê o projeto, não edita, e não vê diário nem satisfação */
  const leitura = !podeAtualizar;
  const abas = leitura ? ["geral", "okrs"] : ["geral", "ficha", "okrs", "diario", "registro"];
  const aba = pedida && abas.includes(pedida) ? pedida : "geral";
  const agora = Date.now();
  /** autor corrige o próprio registro por 24h; a diretoria, sempre (o banco confere) */
  const podeCorrigirRegistro = (r: Registro) =>
    !r.automatico && pode("diario") && (total || (r.autor_id === eu.membro_id && agora - new Date(r.criado_em).getTime() < 86400000));
  const pessoasEquipe = [...new Map((equipe ?? []).map((e) => [e.membro_id as number, (e.membros as unknown as { nome: string })?.nome ?? "?"])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]));
  const podeEscopo = podeAtualizar && pode("escopo");
  const podeDocs = ehGerente && pode("documentos");
  const podeSatisfacao = ehCS && pode("satisfacao");
  const editar = podeEscopo && sp.editar === "1";

  const { data: membrosLista } = total && aba === "ficha"
    ? await supabase.from("membros").select("id, nome, papel, ativo").order("nome")
    : { data: [] };
  const todosMembros = (membrosLista ?? []) as { id: number; nome: string; papel: import("@/lib/sessao").Papel; ativo: boolean }[];

  const okrsDash = aba === "geral" ? await (async () => {
    const [{ data: objs }, { data: ks }] = await Promise.all([
      supabase.from("okr_objetivos").select("id, titulo").eq("projeto_id", id).order("ordem").order("id"),
      supabase.from("okr_krs").select("*").eq("projeto_id", id),
    ]);
    const krs = (ks ?? []) as KR[];
    return (objs ?? []).map((o) => {
      const d = krs.filter((k) => k.objetivo_id === o.id);
      return { id: o.id, titulo: o.titulo, pct: progressoObjetivo(d), krs: d.length };
    });
  })() : [];

  const links = new Map<number, string>();
  await Promise.all((docs ?? []).map(async (d) => {
    if (d.link_url) { links.set(d.id, d.link_url); return; }
    const { data: s } = await supabase.storage.from("projetos").createSignedUrl(d.storage_path, 3600);
    if (s?.signedUrl) links.set(d.id, s.signedUrl);
  }));
  const escopoAtual = (docs ?? []).find((d) => d.tipo === "escopo" && d.atual);
  const logoUrl = p.logo_path
    ? (await supabase.storage.from("projetos").createSignedUrl(p.logo_path, 3600)).data?.signedUrl ?? null
    : null;

  const lista = (itens ?? []) as Item[];
  const macros = lista.filter((i) => i.tipo === "macroetapa");
  const soltas = lista.filter((i) => i.tipo === "entrega" && !i.pai_id);
  const filhos = (m: number) => lista.filter((i) => i.pai_id === m);
  // etapa atual = primeira macroetapa que ainda tem entrega em aberto
  const aberto = (i: Item) => i.status !== "concluido" && i.status !== "cancelado";
  const etapaAtual = macros.find((m) => filhos(m.id).some(aberto))?.titulo ?? null;
  const porFuncao = (["gerente", "cs", "consultor", "de_mentor", "orientador"] as const)
    .map((f) => [f, (equipe ?? []).filter((e) => e.funcao === f).map((e) => (e.membros as unknown as { nome: string })?.nome)] as const)
    .filter(([, n]) => n.length);

  const LinhaItem = ({ i }: { i: Item }) => (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 border-t border-linha first:border-t-0">
      <span className={`w-2.5 h-2.5 rotate-45 shrink-0 border-2 ${i.status === "concluido" ? "bg-ok border-ok" : i.status === "atrasado" || (i.prazo && i.status !== "concluido" && i.status !== "cancelado" && new Date(i.prazo) < new Date()) ? "border-sinal" : "border-traco"}`} />
      <span className="flex-1 min-w-0">
        <span className={`block truncate ${i.status === "cancelado" ? "line-through text-grafite" : ""}`}>{i.titulo}</span>
        <span className="rotulo">prazo {data(i.prazo)}{Number(i.peso) !== 1 ? ` · peso ${i.peso}` : ""}
          {i.pipefy_url && <> · <a href={i.pipefy_url} target="_blank" rel="noreferrer" className="!text-traco hover:underline underline-offset-4">card no Pipefy ↗</a></>}</span>
      </span>
      {podeEscopo && i.origem !== "pipefy" ? (
        <SelectAuto acao={mudarStatusItem.bind(null, id, i.id)} nome="status" valor={i.status}
          opcoes={Object.entries(STATUS_ITEM)} rotulo={`Status de ${i.titulo}`} className="!w-32 sm:!w-36 shrink-0" />
      ) : (
        <span className="text-sm text-grafite">{STATUS_ITEM[i.status]}</span>
      )}
      {editar && i.origem !== "pipefy" && <EditarItem i={i} />}
    </li>
  );

  /** Corrigir nome, prazo, peso, macroetapa e responsável; ou excluir. Itens do Pipefy são editados lá. */
  const EditarItem = ({ i }: { i: Item }) => (
    <details className="basis-full order-last">
      <summary className="rotulo cursor-pointer hover:!text-tinta">editar {i.tipo === "macroetapa" ? "macroetapa" : "entrega"}</summary>
      <div className="mt-2 rounded-[12px] bg-papel p-3 space-y-3">
        <FormAcao acao={editarItemEscopo.bind(null, id, i.id)} botao="Salvar" limpar={false} className="space-y-2">
          <label className="block"><span className="rotulo">Nome</span><input name="titulo" defaultValue={i.titulo} /></label>
          {i.tipo === "macroetapa" ? (
            <label className="block max-w-48"><span className="rotulo">Prazo</span><input name="prazo" type="date" defaultValue={i.prazo ?? ""} /></label>
          ) : (<>
            <div className="grid grid-cols-[1fr_5rem] sm:grid-cols-[9rem_5rem_1fr] gap-2">
              <label><span className="rotulo">Prazo</span><input name="prazo" type="date" defaultValue={i.prazo ?? ""} /></label>
              <label><span className="rotulo">Peso</span><input name="peso" type="number" min="0.1" step="0.1" defaultValue={String(i.peso)} /></label>
              <label className="col-span-2 sm:col-span-1"><span className="rotulo">Macroetapa</span>
                <select name="pai_id" defaultValue={i.pai_id ?? ""}>
                  <option value="">Sem macroetapa</option>
                  {macros.map((m) => <option key={m.id} value={m.id}>{m.titulo}</option>)}
                </select>
              </label>
            </div>
            <label className="block"><span className="rotulo">Responsável</span>
              <select name="responsavel_id" defaultValue={i.responsavel_id ?? ""}>
                <option value="">Ninguém definido</option>
                {pessoasEquipe.map(([mid, nome]) => <option key={mid} value={mid}>{nome}</option>)}
              </select>
            </label>
          </>)}
          <label className="block"><span className="rotulo">Descrição</span><textarea name="descricao" rows={2} defaultValue={i.descricao ?? ""} /></label>
        </FormAcao>
        <BotaoConfirmar acao={excluirItemEscopo.bind(null, id, i.id)} rotulo={i.tipo === "macroetapa" ? "Excluir macroetapa" : "Excluir entrega"}
          pergunta={i.tipo === "macroetapa" && filhos(i.id).length
            ? `Excluir a macroetapa e as ${filhos(i.id).length} entrega(s) dentro dela? Fica registrado no diário.`
            : "Excluir este item? Fica registrado no diário."} confirmar="Excluir" />
      </div>
    </details>
  );

  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-7xl mx-auto px-5 py-8 space-y-6">
        <Link href="/" className="rotulo hover:!text-tinta">← todos os projetos</Link>

        {/* cabeçalho */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex gap-4 sm:gap-5 items-start">
            <div className="shrink-0 space-y-2">
              <LogoProjeto url={logoUrl} nome={p.nome} className="w-16 h-16 sm:w-28 sm:h-28 text-[0.6rem] sm:text-base rounded-[14px] sm:rounded-[20px]" />
            </div>
            <div className="min-w-0">
            <p className="rotulo">{p.servico ?? "serviço não informado"}{p.interno ? " · projeto interno" : ""}</p>
            <h1 className="titulo text-3xl sm:text-4xl md:text-5xl mt-1">{p.nome}</h1>
            <p className="text-grafite mt-2 text-sm">
              {data(p.inicio)} → {data(p.termino)}{!leitura && <> · previsto {num(p.total_previsto)} · executado {num(p.total_executado)}</>}
              {proj?.pipefy_pipe_id && (
                <> · <a className="text-traco underline-offset-4 hover:underline" href={`https://app.pipefy.com/pipes/${proj.pipefy_pipe_id}`} target="_blank" rel="noreferrer">abrir no Pipefy ↗</a>{proj.pipefy_sincronizado_em && <span className="text-grafite"> (sincronizado {dataHora(proj.pipefy_sincronizado_em)})</span>}</>
              )}
            </p>
            {proj?.drive_url && (
              <a href={proj.drive_url} target="_blank" rel="noreferrer"
                className="mt-3 inline-flex items-center gap-2 rounded-[10px] border border-linha bg-folha px-3 py-1.5 text-sm font-semibold hover:border-traco">
                <IconeDrive /> Pasta do projeto no Drive ↗
              </a>
            )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:block sm:text-right">
            {!(podeAtualizar && pode("status")) && <span className={`inline-block text-sm px-3 py-1 rounded ${COR_STATUS[p.status ?? ""] ?? "bg-linha"}`}>{p.status ?? "sem status"}</span>}
            {p.arquivado_em && <span className="ml-2 inline-block text-sm px-3 py-1 rounded bg-linha text-grafite">Arquivado</span>}
            {p.health_atual !== null && <div className="sm:mt-2"><SeloHealth nota={p.health_atual} /></div>}
            {podeAtualizar && pode("status") && (
              <div className="sm:mt-2">
                <SelectAuto acao={trocarStatusProjeto.bind(null, id)} nome="status" valor={p.status ?? ""}
                  opcoes={STATUS_PROJETO.map((s) => [s, s] as [string, string])} rotulo="Mudar status do projeto" className="!w-44" />
              </div>
            )}
          </div>
        </header>

        {/* equipe */}
        <section className="flex flex-wrap gap-x-8 gap-y-2">
          {porFuncao.map(([f, nomes]) => (
            <div key={f}><p className="rotulo">{FUNCAO[f]}</p><p className="text-sm">{nomes.join(", ")}</p></div>
          ))}
        </section>

        {/* abas */}
        <nav className="flex gap-1 border-b border-linha overflow-x-auto overflow-y-hidden whitespace-nowrap [scrollbar-width:none]" aria-label="Seções do projeto">
          {[["geral", "Visão geral"], ["ficha", "Ficha"], ["okrs", "OKRs"], ["diario", "Diário"], ["registro", "Registro"]].filter(([k]) => abas.includes(k)).map(([k, rot]) => (
            <Link key={k} href={k === "geral" ? `/projetos/${id}` : `/projetos/${id}?aba=${k}`}
              aria-current={aba === k ? "page" : undefined}
              className={`px-4 py-2.5 -mb-px border-b-2 text-sm font-semibold ${aba === k ? "border-traco text-tinta" : "border-transparent text-grafite hover:text-tinta"}`}>
              {rot}
            </Link>
          ))}
        </nav>

        {sp.aviso === "incompleto" && (
          <p role="alert" className="cartao p-4 text-sm">O projeto foi criado, mas parte da equipe ou dos links não foi salva. Confira e complete aqui na ficha.</p>
        )}
        {aba === "ficha" && (
          <AbaFicha projetoId={id} docs={(docs ?? []) as Doc[]} links={links} equipe={(equipe ?? []) as never} membros={todosMembros} etapa={etapaAtual}
            d={{ ...p, drive_url: proj?.drive_url ?? null, pipefy_pipe_id: proj?.pipefy_pipe_id ?? null, origem: proj?.origem ?? "app" } as DadosFicha}
            pode={{ dados: total && pode("projeto"), drive: ehGerente && pode("projeto"), documentos: podeDocs, equipe: total && pode("equipe"), arquivar: total }} />
        )}

        {aba === "okrs" && (
          <AbaOkrs supabase={supabase} projetoId={id} podeEditar={ehGerente && pode("okrs")} podeCheckin={podeAtualizar && pode("checkin")}
            meuId={eu.membro_id} total={total} />
        )}

        {aba === "geral" && (<>
        {/* escopo */}
        <section className="cartao p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-3">
              <h2 className="titulo text-2xl font-bold">Escopo</h2>
              {podeEscopo && (
                <Link href={editar ? `/projetos/${id}` : `/projetos/${id}?editar=1`} scroll={false}
                  className={`btn !py-1 !px-3 ${editar ? "" : "btn-linha"}`}>{editar ? "Concluir edição" : "Editar escopo"}</Link>
              )}
            </div>
            <p className="rotulo">
              {p.total_itens ? `${num(p.avanco_pct)}% concluído · ${p.concluidos}/${p.total_itens} entregas` : "sem entregas cadastradas"}
              {Number(p.atrasados) > 0 && ` · ${p.atrasados} atrasada(s)`}
            </p>
          </div>
          <div className="mt-6 mb-2"><Regua itens={lista} inicio={p.inicio} termino={p.termino} avanco={p.avanco_pct} /></div>
          <div className="flex justify-between rotulo"><span>{data(p.inicio)}</span><span>{data(p.termino)}</span></div>

          <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-6">
            <div>
              {macros.map((m) => (
                <div key={m.id} className="mb-4">
                  <h3 className="font-semibold flex flex-wrap items-baseline gap-x-2">{m.titulo}<span className="rotulo">macroetapa</span>
                    {m.drive_url && <a href={m.drive_url} target="_blank" rel="noreferrer" className="text-sm font-normal text-traco hover:underline underline-offset-4">pasta da etapa no Drive ↗</a>}
                  </h3>
                  {editar && (
                    <details className="mb-1">
                      <summary className="rotulo cursor-pointer hover:!text-tinta">{m.drive_url ? "trocar pasta da etapa" : "+ pasta da etapa no Drive"}</summary>
                      <FormAcao acao={salvarDriveEtapa.bind(null, id, m.id)} botao="Salvar" limpar={false} className="mt-2 max-w-md">
                        <input name="drive_url" type="url" defaultValue={m.drive_url ?? ""} placeholder="https://drive.google.com/drive/folders/…" aria-label={`Link do Drive da etapa ${m.titulo}`} />
                      </FormAcao>
                    </details>
                  )}
                  {editar && m.origem !== "pipefy" && <div className="mb-1"><EditarItem i={m} /></div>}
                  <ul>{filhos(m.id).map((i) => <LinhaItem key={i.id} i={i} />)}</ul>
                  {!filhos(m.id).length && <p className="text-sm text-grafite">Sem entregas nesta macroetapa.</p>}
                </div>
              ))}
              {soltas.length > 0 && <ul>{soltas.map((i) => <LinhaItem key={i.id} i={i} />)}</ul>}
              {!lista.length && <p className="text-sm text-grafite">{podeEscopo ? "Clique em Editar escopo para criar as macroetapas e entregas." : "O gerente ainda não estruturou o escopo."}</p>}
            </div>

            <aside className="space-y-5">
              <div>
                <p className="rotulo mb-1">Documento de escopo</p>
                {escopoAtual ? (
                  <a href={links.get(escopoAtual.id)} target="_blank" rel="noreferrer" className="block border border-linha rounded-[12px] p-3 hover:border-traco">
                    <span className="font-semibold block">{escopoAtual.titulo}</span>
                    <span className="rotulo">v{escopoAtual.versao} · {dataHora(escopoAtual.enviado_em)}</span>
                  </a>
                ) : <p className="text-sm text-grafite">Nenhum escopo anexado.</p>}
                {podeDocs && <Link href={`/projetos/${id}?aba=ficha`} className="inline-block mt-2 text-sm font-semibold text-petroleo underline-offset-4 hover:underline">{escopoAtual ? "Trocar escopo na Ficha" : "Anexar escopo na Ficha"}</Link>}
              </div>
              {editar && (
                <FormAcao acao={adicionarItemEscopo.bind(null, id)} botao="Adicionar ao escopo" className="space-y-2 border-t border-linha pt-4">
                  <p className="rotulo">Nova entrega / macroetapa</p>
                  <input name="titulo" placeholder="Ex.: Mapa de processos AS-IS" aria-label="Título" />
                  <div className="grid grid-cols-2 gap-2">
                    <select name="tipo" aria-label="Tipo" defaultValue="entrega"><option value="entrega">Entrega</option><option value="macroetapa">Macroetapa</option></select>
                    <input name="prazo" type="date" aria-label="Prazo" />
                  </div>
                  <div className="grid grid-cols-[1fr_5rem] gap-2">
                    <select name="pai_id" aria-label="Dentro da macroetapa" defaultValue="">
                      <option value="">Sem macroetapa</option>
                      {macros.map((m) => <option key={m.id} value={m.id}>{m.titulo}</option>)}
                    </select>
                    <input name="peso" type="number" min="0.1" step="0.1" defaultValue="1" aria-label="Peso" title="Peso no % de avanço" />
                  </div>
                </FormAcao>
              )}
            </aside>
          </div>
        </section>


        <DashboardProjeto itens={lista as unknown as ItemDash[]} inicio={p.inicio} termino={p.termino}
          registros={registros ?? []} avaliacoes={avaliacoes ?? []} okrs={okrsDash} indicadores={indicadores ?? []} health={healths?.[0] ?? null} />
        </>)}

        {aba === "diario" && (
          <section className="cartao p-5 max-w-4xl">
            <h2 className="titulo text-2xl font-bold">Diário do projeto</h2>
            <p className="text-sm text-grafite">Tudo o que aconteceu no projeto, do mais recente ao mais antigo. Você corrige o que lançou por até 24h; depois disso, só a diretoria.</p>
            {podeAtualizar && pode("diario") && (
              <FormAcao acao={adicionarRegistro.bind(null, id)} botao="Registrar" className="mt-4 space-y-2">
                <div className="grid sm:grid-cols-[10rem_1fr_9rem] gap-2">
                  <select name="tipo" aria-label="Tipo de registro" defaultValue="nota">
                    {["nota", "reuniao", "entrega", "feedback_cliente", "risco", "outro"].map((t) => <option key={t} value={t}>{TIPO_REG[t]}</option>)}
                  </select>
                  <input name="titulo" placeholder="O que aconteceu?" aria-label="Título do registro" />
                  <input name="data" type="date" aria-label="Data" />
                </div>
                <textarea name="descricao" rows={2} placeholder="Detalhes (opcional)" aria-label="Detalhes" />
              </FormAcao>
            )}
            <ol className="mt-5 relative border-l border-linha ml-1.5">
              {(registros ?? []).slice(0, 15).map((r) => <LinhaRegistro key={r.id} r={r} projetoId={id} corrigir={podeCorrigirRegistro(r)} />)}
              {!registros?.length && <li className="pl-5 text-sm text-grafite">Nenhum registro ainda.</li>}
            </ol>
            {(registros ?? []).length > 15 && (
              <details className="group">
                <summary className="btn btn-linha list-none group-open:hidden">Ver mais {(registros ?? []).length - 15} registros</summary>
                <ol className="relative border-l border-linha ml-1.5">
                  {(registros ?? []).slice(15).map((r) => <LinhaRegistro key={r.id} r={r} projetoId={id} corrigir={podeCorrigirRegistro(r)} />)}
                </ol>
              </details>
            )}
          </section>
        )}

        {aba === "registro" && (
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <section className="lg:col-span-2 cartao grid grid-cols-3 md:grid-cols-6 divide-x divide-linha">
              {[["NPS", p.nps_atual], ["C-SAT", p.csat_atual], ["CES", p.ces_atual], ["IDP", p.idp], ["Efic. OKR", p.eficiencia_okr], ["Efic./membro", p.eficiencia_por_membro]].map(([k, v]) => (
                <div key={k as string} className="p-4"><p className="rotulo">{k}</p><p className="titulo text-2xl font-bold mt-1">{num(v as number, 2)}</p></div>
              ))}
            </section>
            {/* satisfação */}
            <section className="cartao p-5">
              <h2 className="titulo text-xl font-bold">Satisfação do cliente</h2>
              <ul className="mt-3 text-sm divide-y divide-linha">
                {(avaliacoes ?? []).map((a) => (
                  <li key={a.id} className="py-1.5">
                    <div className="flex justify-between gap-2">
                      <span>{String(a.tipo).toUpperCase()} <span className="rotulo">{a.etapa === "intermediaria" ? "intermediária" : a.etapa}{a.origem === "planilha" ? " · planilha" : ""}</span></span>
                      <span className="font-semibold tabular-nums">{num(a.valor, 2)}</span>
                    </div>
                    {podeSatisfacao && a.origem === "app" && (
                      <Corrigir>
                        <FormAcao acao={editarAvaliacao.bind(null, id, a.id)} botao="Salvar" limpar={false} className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <select name="etapa" defaultValue={a.etapa} aria-label="Etapa"><option value="intermediaria">Intermediária</option><option value="final">Final</option></select>
                            <input name="valor" inputMode="decimal" defaultValue={String(a.valor).replace(".", ",")} aria-label="Valor" />
                          </div>
                          <input name="observacao" defaultValue={a.observacao ?? ""} placeholder="Observação" aria-label="Observação" />
                        </FormAcao>
                        <BotaoConfirmar acao={excluirAvaliacao.bind(null, id, a.id)} rotulo="Excluir avaliação" pergunta="Excluir esta avaliação?" confirmar="Excluir" />
                      </Corrigir>
                    )}
                  </li>
                ))}
                {!avaliacoes?.length && <li className="py-1.5 text-grafite">Nenhuma avaliação registrada.</li>}
              </ul>
              {podeSatisfacao && (
                <FormAcao acao={registrarAvaliacao.bind(null, id)} botao="Registrar avaliação" className="mt-4 space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <select name="tipo" aria-label="Indicador"><option value="nps">NPS</option><option value="csat">C-SAT</option><option value="ces">CES</option></select>
                    <select name="etapa" aria-label="Etapa"><option value="intermediaria">Intermediária</option><option value="final">Final</option></select>
                    <input name="valor" inputMode="decimal" placeholder="Valor" aria-label="Valor" />
                  </div>
                  <input name="observacao" placeholder="Observação (opcional)" aria-label="Observação" />
                </FormAcao>
              )}
              {podeSatisfacao && (
                <FormAcao acao={atualizarIndicadores.bind(null, id)} botao="Salvar IDP / OKR" limpar={false} className="mt-4 border-t border-linha pt-4">
                  <div className="grid grid-cols-3 gap-2">
                    <label><span className="rotulo">IDP</span><input name="idp" defaultValue={p.idp ?? ""} inputMode="decimal" /></label>
                    <label><span className="rotulo">Efic. OKR</span><input name="eficiencia_okr" defaultValue={p.eficiencia_okr ?? ""} inputMode="decimal" /></label>
                    <label><span className="rotulo">Efic./membro</span><input name="eficiencia_por_membro" defaultValue={p.eficiencia_por_membro ?? ""} inputMode="decimal" /></label>
                  </div>
                </FormAcao>
              )}
            </section>

            {/* indicadores personalizados */}
            <section className="cartao p-5">
              <h2 className="titulo text-xl font-bold">Indicadores do projeto</h2>
              <ul className="mt-3 space-y-3">
                {(indicadores ?? []).map((ind) => {
                  const meds = [...(ind.indicador_medicoes ?? [])].sort((a: { referencia: string }, b: { referencia: string }) => b.referencia.localeCompare(a.referencia));
                  return (
                    <li key={ind.id} className="border border-linha rounded-[12px] p-3">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold">{ind.nome}</span>
                        <span className="font-semibold tabular-nums">{meds[0] ? num(meds[0].valor, 2) : "—"}{ind.unidade ? ` ${ind.unidade}` : ""}</span>
                      </div>
                      <p className="rotulo">{ind.meta !== null ? `meta ${num(ind.meta, 2)} · ` : ""}{ind.sentido === "menor_melhor" ? "menor é melhor" : "maior é melhor"}{ind.periodicidade ? ` · ${ind.periodicidade}` : ""}</p>
                      {ind.formula && <p className="text-xs text-grafite mt-1">{ind.formula}</p>}
                      {podeAtualizar && pode("medicoes") && (
                        <FormAcao acao={registrarMedicao.bind(null, id, ind.id)} botao="Medir" className="mt-2 grid grid-cols-2 gap-2">
                          <input name="valor" inputMode="decimal" placeholder="Valor" aria-label={`Medição de ${ind.nome}`} />
                          <input name="referencia" type="date" aria-label="Referência" />
                        </FormAcao>
                      )}
                      {podeAtualizar && pode("medicoes") && meds.length > 0 && (
                        <details className="mt-2">
                          <summary className="rotulo cursor-pointer hover:!text-tinta">corrigir medições</summary>
                          <ul className="mt-2 space-y-2">
                            {meds.slice(0, 6).map((md: { id: number; valor: number; referencia: string }) => (
                              <li key={md.id} className="rounded-[10px] bg-papel p-2">
                                <FormAcao acao={editarMedicao.bind(null, id, md.id)} botao="Salvar" limpar={false} className="grid grid-cols-2 gap-2 [&>div]:col-span-2 [&>div]:mt-0">
                                  <input name="valor" inputMode="decimal" defaultValue={String(md.valor).replace(".", ",")} aria-label={`Valor da medição de ${data(md.referencia)}`} />
                                  <input name="referencia" type="date" defaultValue={md.referencia} aria-label="Referência" />
                                </FormAcao>
                                <div className="mt-1"><BotaoConfirmar acao={excluirMedicao.bind(null, id, md.id)} rotulo="Excluir" pergunta="Excluir esta medição?" confirmar="Excluir" /></div>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </li>
                  );
                })}
                {!indicadores?.length && <li className="text-sm text-grafite">Nenhum indicador personalizado.</li>}
              </ul>
              {ehGerente && pode("indicadores") && (
                <FormAcao acao={criarIndicador.bind(null, id)} botao="Criar indicador" className="mt-4 space-y-2 border-t border-linha pt-4">
                  <div className="grid grid-cols-[1fr_5rem] gap-2">
                    <input name="nome" placeholder="Nome do indicador" aria-label="Nome do indicador" />
                    <input name="unidade" placeholder="%, R$…" aria-label="Unidade" />
                  </div>
                  <input name="formula" placeholder="Como calcular (opcional)" aria-label="Fórmula" />
                  <div className="grid grid-cols-3 gap-2">
                    <input name="meta" inputMode="decimal" placeholder="Meta" aria-label="Meta" />
                    <input name="periodicidade" placeholder="Mensal…" aria-label="Periodicidade" />
                    <select name="sentido" aria-label="Sentido"><option value="maior_melhor">↑ melhor</option><option value="menor_melhor">↓ melhor</option><option value="neutro">neutro</option></select>
                  </div>
                </FormAcao>
              )}
            </section>
            {/* health score */}
            <section className="cartao p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="titulo text-xl font-bold">Health score</h2>
                {healths?.[0] && <SeloHealth nota={healths[0].nota} />}
              </div>
              <p className="text-sm text-grafite mt-1">Saúde da relação com o cliente, de 0 a 100. A partir de 70 é saudável; abaixo de 40, crítico.</p>
              {podeSatisfacao && (
                <FormAcao acao={registrarHealth.bind(null, id)} botao="Registrar health score" className="mt-4">
                  <div className="grid grid-cols-[6rem_1fr] gap-2">
                    <input name="nota" type="number" min="0" max="100" step="1" placeholder="Nota" aria-label="Nota de 0 a 100" />
                    <input name="motivo" placeholder="Por que essa nota?" aria-label="Motivo da nota" />
                  </div>
                </FormAcao>
              )}
              <ul className="mt-4 text-sm divide-y divide-linha">
                {(healths ?? []).slice(0, 6).map((h) => (
                  <li key={h.id} className="py-2">
                    <div className="flex justify-between gap-2"><span className="text-grafite">{dataHora(h.registrado_em)}{h.membros?.nome ? ` · ${h.membros.nome}` : ""}</span><span className="font-semibold tabular-nums">{h.nota}</span></div>
                    {h.motivo && <LerMais texto={h.motivo} limite={120} />}
                    {pode("satisfacao") && (total || (ehCS && h.registrado_por === eu.membro_id)) && (
                      <Corrigir>
                        <FormAcao acao={editarHealth.bind(null, id, h.id)} botao="Salvar" limpar={false}>
                          <div className="grid grid-cols-[6rem_1fr] gap-2">
                            <input name="nota" type="number" min="0" max="100" step="1" defaultValue={h.nota} aria-label="Nota de 0 a 100" />
                            <input name="motivo" defaultValue={h.motivo ?? ""} placeholder="Por que essa nota?" aria-label="Motivo" />
                          </div>
                        </FormAcao>
                        <BotaoConfirmar acao={excluirHealth.bind(null, id, h.id)} rotulo="Excluir" pergunta="Excluir este health score?" confirmar="Excluir" />
                      </Corrigir>
                    )}
                  </li>
                ))}
                {!healths?.length && <li className="py-2 text-grafite">Nenhum health score registrado.</li>}
              </ul>
            </section>
          </div>
        )}
      </main>
    </>
  );
}

type Registro = {
  id: number; tipo: string; titulo: string; descricao: string | null; criado_em: string; updated_at: string; origem: string;
  automatico: boolean; autor_id: number | null; data_referencia: string | null; membros: { nome: string } | null;
};

const MANUAIS = ["nota", "reuniao", "entrega", "feedback_cliente", "risco", "outro"];

function LinhaRegistro({ r, projetoId, corrigir }: { r: Registro; projetoId: number; corrigir: boolean }) {
  const editado = !r.automatico && new Date(r.updated_at).getTime() - new Date(r.criado_em).getTime() > 60000;
  return (
    <li className="pl-5 pb-4 relative">
      <span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${MARCA_REG[r.tipo] ?? "bg-grafite"}`} />
      <p className="rotulo">{TIPO_REG[r.tipo] ?? r.tipo} · {dataHora(r.criado_em)}{r.membros?.nome ? ` · ${r.membros.nome}` : r.origem === "planilha" ? " · planilha" : ""}{editado ? " · editado" : ""}</p>
      <p className="text-sm font-medium"><LerMais texto={r.titulo} /></p>
      {r.descricao && <p className="text-sm text-grafite"><LerMais texto={r.descricao} /></p>}
      {corrigir && (
        <Corrigir>
          <FormAcao acao={editarRegistro.bind(null, projetoId, r.id)} botao="Salvar correção" limpar={false} className="space-y-2">
            <div className="grid sm:grid-cols-[10rem_1fr_9rem] gap-2">
              <select name="tipo" defaultValue={r.tipo} aria-label="Tipo de registro">
                {MANUAIS.map((t) => <option key={t} value={t}>{TIPO_REG[t]}</option>)}
              </select>
              <input name="titulo" defaultValue={r.titulo} aria-label="Título do registro" />
              <input name="data" type="date" defaultValue={r.data_referencia ?? ""} aria-label="Data" />
            </div>
            <textarea name="descricao" rows={2} defaultValue={r.descricao ?? ""} aria-label="Detalhes" />
          </FormAcao>
          <BotaoConfirmar acao={excluirRegistro.bind(null, projetoId, r.id)} rotulo="Excluir registro" pergunta="Excluir este registro do diário?" confirmar="Excluir" />
        </Corrigir>
      )}
    </li>
  );
}

/** Área recolhida para corrigir ou excluir um lançamento. */
function Corrigir({ children }: { children: React.ReactNode }) {
  return (
    <details className="mt-1">
      <summary className="rotulo cursor-pointer hover:!text-tinta">corrigir</summary>
      <div className="mt-2 rounded-[12px] bg-papel p-3 space-y-3">{children}</div>
    </details>
  );
}

function IconeDrive() {
  return (
    <svg width="16" height="14" viewBox="0 0 87.3 78" aria-hidden="true">
      <path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
      <path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
      <path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
      <path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
      <path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
      <path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
    </svg>
  );
}
