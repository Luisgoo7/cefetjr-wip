import Link from "next/link";
import { Topo } from "@/components/Topo";
import { FormAcao } from "@/components/FormAcao";
import { LogoProjeto } from "@/components/LogoProjeto";
import { BotaoConfirmar } from "@/components/BotaoConfirmar";
import { BotaoImprimir } from "@/components/BotaoImprimir";
import { redirect } from "next/navigation";
import { exigirEu, soLeitura } from "@/lib/sessao";
import { data, num } from "@/lib/formato";
import { progresso, type KR } from "@/lib/okr";
import { excluirValor, salvarResumoCliente, salvarValor } from "./actions";

type Valor = { id: number; titulo: string; unidade: string | null; antes: number | null; depois: number; descricao: string | null };
const decimal = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));
const comUnidade = (v: number, u: string | null) => (u === "R$" ? `R$ ${num(v, 2)}` : `${num(v, 2)}${u ? (u === "%" ? "%" : ` ${u}`) : ""}`);

function CamposValor({ v }: { v?: Valor }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-[1fr_7rem_7rem_7rem] gap-2">
      <label className="col-span-2 sm:col-span-1"><span className="rotulo">Resultado</span><input name="titulo" defaultValue={v?.titulo} placeholder="Ex.: Vendas por mês" /></label>
      <label><span className="rotulo">Antes</span><input name="antes" inputMode="decimal" defaultValue={v ? decimal(v.antes) : ""} /></label>
      <label><span className="rotulo">Depois</span><input name="depois" inputMode="decimal" defaultValue={v ? decimal(v.depois) : ""} /></label>
      <label><span className="rotulo">Unidade</span><input name="unidade" defaultValue={v?.unidade ?? ""} placeholder="R$, %, h…" /></label>
      <label className="col-span-2 sm:col-span-4"><span className="rotulo">O que mudou para o cliente</span><input name="descricao" defaultValue={v?.descricao ?? ""} /></label>
    </div>
  );
}

/** Comparação antes × depois: duas barras na mesma escala, valores sempre escritos. */
function AntesDepois({ v }: { v: Valor }) {
  const antes = v.antes === null ? null : Number(v.antes), depois = Number(v.depois);
  const max = Math.max(Math.abs(antes ?? 0), Math.abs(depois), 1e-9);
  const varia = antes ? ((depois - antes) / Math.abs(antes)) * 100 : null;
  const linhas: [string, number, string][] = antes === null ? [] : [["Antes", antes, "var(--neutro)"], ["Depois", depois, "var(--traco)"]];
  return (
    <article className="cartao p-5 break-inside-avoid">
      <h3 className="font-semibold">{v.titulo}</h3>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-3">
        <span className="titulo text-4xl tabular-nums">{comUnidade(depois, v.unidade)}</span>
        {varia !== null && <span className="text-sm font-semibold text-petroleo tabular-nums">{varia > 0 ? "+" : ""}{num(varia)}%</span>}
      </p>
      {linhas.length > 0 && (
        <dl className="mt-4 space-y-2">
          {linhas.map(([rot, n, cor]) => (
            <div key={rot} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 text-sm">
              <dt className="text-grafite">{rot}</dt>
              <dd className="h-3"><span className="block h-full rounded-r-[4px] min-w-[2px] [print-color-adjust:exact]" style={{ width: `${(Math.abs(n) / max) * 100}%`, background: cor }} /></dd>
              <dd className="tabular-nums font-semibold">{comUnidade(n, v.unidade)}</dd>
            </div>
          ))}
        </dl>
      )}
      {v.descricao && <p className="mt-3 text-sm text-grafite">{v.descricao}</p>}
    </article>
  );
}

export default async function Cliente({ searchParams }: { searchParams: Promise<{ projeto?: string }> }) {
  const { supabase, eu, pode } = await exigirEu();
  if (soLeitura(eu.papel)) redirect("/");
  const pedido = Number((await searchParams).projeto);
  const { data: projs } = await supabase.from("painel_projetos")
    .select("projeto_id, nome, servico, inicio, termino, logo_path, nps_atual, csat_atual").order("nome");
  const lista = projs ?? [];
  const p = lista.find((x) => x.projeto_id === pedido);

  const seletor = (
    <form className="flex gap-2 w-full sm:w-auto print:hidden">
      <select name="projeto" defaultValue={p?.projeto_id ?? ""} aria-label="Projeto" className="sm:!w-72">
        <option value="" disabled>Escolha o projeto…</option>
        {lista.map((x) => <option key={x.projeto_id} value={x.projeto_id}>{x.nome}</option>)}
      </select>
      <button className="btn">Abrir</button>
    </form>
  );

  if (!p) {
    return (
      <>
        <Topo eu={eu} />
        <main className="max-w-7xl mx-auto px-5 py-8">
          <h1 className="titulo text-4xl">O valor que geramos <span className="destaque">para cada cliente.</span></h1>
          <p className="text-grafite mt-2 max-w-2xl">Escolha um projeto para ver os resultados, as entregas e a opinião do cliente. A página foi feita para ser mostrada a ele.</p>
          <div className="mt-6">{seletor}</div>
          {!lista.length && <p className="cartao mt-6 p-8 text-center text-grafite">Você ainda não está em nenhum projeto.</p>}
        </main>
      </>
    );
  }

  const id = p.projeto_id as number;
  const [{ data: resumo }, { data: vals }, { data: itens }, { data: ks }, logo] = await Promise.all([
    supabase.from("projeto_cliente").select("desafio, solucao, depoimento, depoimento_autor").eq("projeto_id", id).maybeSingle(),
    supabase.from("valor_gerado").select("id, titulo, unidade, antes, depois, descricao").eq("projeto_id", id).order("id"),
    supabase.from("escopo_itens").select("id, pai_id, tipo, titulo, status").eq("projeto_id", id).order("ordem"),
    supabase.from("okr_krs").select("*").eq("projeto_id", id).order("ordem").order("id"),
    p.logo_path ? supabase.storage.from("projetos").createSignedUrl(p.logo_path, 3600) : null,
  ]);
  const valores = (vals ?? []) as Valor[];
  const entregas = (itens ?? []).filter((i) => i.tipo === "entrega" && i.status === "concluido");
  const macros = (itens ?? []).filter((i) => i.tipo === "macroetapa");
  const grupos = [
    ...macros.map((m) => ({ id: m.id, nome: m.titulo, feitas: entregas.filter((e) => e.pai_id === m.id) })),
    { id: 0, nome: macros.length ? "Outras entregas" : "Entregas", feitas: entregas.filter((e) => !e.pai_id) },
  ].filter((g) => g.feitas.length);
  const metas = ((ks ?? []) as KR[]).filter((k) => k.valor_atual !== null).map((k) => ({ k, pct: progresso(k.valor_inicial, k.meta, k.valor_atual) }));
  const podeEditar = pode("cliente");

  return (
    <>
      <div className="print:hidden"><Topo eu={eu} /></div>
      <main className="max-w-7xl mx-auto px-5 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          {seletor}
          <div className="flex gap-2"><Link href={`/projetos/${id}`} className="btn btn-linha">Ver projeto</Link><BotaoImprimir /></div>
        </div>

        <section className="escuro bg-tinta text-white rounded-[24px] p-6 md:p-10 grid md:grid-cols-[auto_1fr] gap-6 md:gap-8 items-center [print-color-adjust:exact]">
          <LogoProjeto url={logo?.data?.signedUrl ?? null} nome={p.nome} className="w-32 h-32 rounded-[20px]" />
          <div>
            <h1 className="titulo text-4xl md:text-5xl text-balance">{p.nome} <span className="destaque">e CEFET Jr.</span></h1>
            <p className="mt-3 text-white/75">{p.servico ?? "Projeto de consultoria"}{p.inicio ? ` · ${data(p.inicio)}${p.termino ? ` a ${data(p.termino)}` : ""}` : ""}</p>
            <p className="mt-4 text-turquesa font-semibold">
              {[entregas.length ? `${entregas.length} entregas concluídas` : null, p.csat_atual !== null ? `C-SAT ${num(p.csat_atual, 1)}` : null, p.nps_atual !== null ? `NPS ${num(p.nps_atual, 1)}` : null].filter(Boolean).join(" · ")}
            </p>
          </div>
        </section>

        {(resumo?.desafio || resumo?.solucao) && (
          <section className="grid md:grid-cols-2 gap-8">
            {resumo.desafio && <div><h2 className="titulo text-2xl">O desafio</h2><p className="mt-2 whitespace-pre-line max-w-prose">{resumo.desafio}</p></div>}
            {resumo.solucao && <div><h2 className="titulo text-2xl">O que fizemos</h2><p className="mt-2 whitespace-pre-line max-w-prose">{resumo.solucao}</p></div>}
          </section>
        )}

        <section className={valores.length ? "" : "print:hidden"}>
          <h2 className="titulo text-2xl">Resultados</h2>
          {valores.length
            ? <div className="mt-4 grid md:grid-cols-2 xl:grid-cols-3 gap-5">{valores.map((v) => <AntesDepois key={v.id} v={v} />)}</div>
            : <p className="mt-2 text-grafite">{podeEditar ? "Adicione abaixo o primeiro resultado, com o número de antes e o de depois." : "Nenhum resultado registrado ainda."}</p>}
        </section>

        {metas.length > 0 && (
          <section className="cartao p-5 md:p-6 break-inside-avoid">
            <h2 className="titulo text-2xl">Metas do projeto</h2>
            <ul className="mt-4 space-y-4">
              {metas.map(({ k, pct }) => (
                <li key={k.id} className="grid sm:grid-cols-[minmax(0,1fr)_14rem_8rem] gap-x-4 gap-y-1.5 items-center">
                  <span>{k.titulo}</span>
                  <span className="h-2.5 rounded-full bg-linha/70 [print-color-adjust:exact]"><span className="block h-full rounded-full bg-petroleo" style={{ width: `${pct}%` }} /></span>
                  <span className="text-sm sm:text-right tabular-nums font-semibold">{pct >= 100 ? "✓ Meta batida" : `${num(pct)}% da meta`}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {grupos.length > 0 && (
          <section>
            <h2 className="titulo text-2xl">O que entregamos</h2>
            <div className="mt-4 columns-1 md:columns-2 xl:columns-3 gap-8">
              {grupos.map((g) => (
                <div key={g.id} className="break-inside-avoid mb-6">
                  <h3 className="font-semibold">{g.nome}</h3>
                  <ul className="mt-1.5 space-y-1 text-sm">{g.feitas.map((e) => <li key={e.id} className="flex gap-2"><span aria-hidden className="text-traco font-bold">✓</span>{e.titulo}</li>)}</ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {resumo?.depoimento && (
          <figure className="max-w-3xl break-inside-avoid">
            <blockquote className="destaque text-3xl leading-snug whitespace-pre-line !text-petroleo">“{resumo.depoimento}”</blockquote>
            {resumo.depoimento_autor && <figcaption className="mt-3 font-semibold">{resumo.depoimento_autor}</figcaption>}
          </figure>
        )}

        {podeEditar && (
          <details className="cartao p-5 md:p-6 print:hidden" open={!valores.length}>
            <summary className="titulo text-lg cursor-pointer">Editar esta página</summary>
            <div className="mt-5 grid lg:grid-cols-2 gap-10">
              <div>
                <h3 className="font-semibold mb-3">Resultados</h3>
                <ul className="divide-y divide-linha">
                  {valores.map((v) => (
                    <li key={v.id} data-linha className="py-3 first:pt-0">
                      <details>
                        <summary className="cursor-pointer font-medium">{v.titulo} <span className="text-sm text-petroleo underline underline-offset-4 ml-1">editar</span></summary>
                        <FormAcao acao={salvarValor.bind(null, id, v.id)} botao="Salvar resultado" limpar={false} className="mt-3"><CamposValor v={v} /></FormAcao>
                        <div className="mt-3"><BotaoConfirmar acao={excluirValor.bind(null, id, v.id)} rotulo="Excluir resultado" pergunta="Excluir este resultado? Não dá para desfazer." confirmar="Excluir" /></div>
                      </details>
                    </li>
                  ))}
                </ul>
                <FormAcao acao={salvarValor.bind(null, id, null)} botao="Adicionar resultado" className="mt-4"><CamposValor /></FormAcao>
              </div>
              <div>
                <h3 className="font-semibold mb-3">Resumo e depoimento</h3>
                <FormAcao acao={salvarResumoCliente.bind(null, id)} botao="Salvar resumo" limpar={false} className="space-y-3">
                  <label className="block"><span className="rotulo">O desafio</span><textarea name="desafio" rows={3} defaultValue={resumo?.desafio ?? ""} /></label>
                  <label className="block"><span className="rotulo">O que fizemos</span><textarea name="solucao" rows={3} defaultValue={resumo?.solucao ?? ""} /></label>
                  <label className="block"><span className="rotulo">Depoimento do cliente</span><textarea name="depoimento" rows={3} defaultValue={resumo?.depoimento ?? ""} /></label>
                  <label className="block"><span className="rotulo">Quem disse</span><input name="depoimento_autor" defaultValue={resumo?.depoimento_autor ?? ""} placeholder="Nome, cargo" /></label>
                </FormAcao>
              </div>
            </div>
          </details>
        )}
      </main>
    </>
  );
}
