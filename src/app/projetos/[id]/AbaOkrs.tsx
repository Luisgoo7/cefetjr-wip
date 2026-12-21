import type { SupabaseClient } from "@supabase/supabase-js";
import { FormAcao } from "@/components/FormAcao";
import { Anel, BarraKR } from "@/components/okr/Visual";
import { dataHora, data, num } from "@/lib/formato";
import { progresso, progressoObjetivo, ritmo, type Checkin, type KR, type Objetivo } from "@/lib/okr";
import { BotaoConfirmar } from "@/components/BotaoConfirmar";
import { NumeroVivo } from "@/components/NumeroVivo";
import { Visto } from "@/components/Visto";
import { LerMais } from "@/components/LerMais";
import { criarKR, criarObjetivo, editarKR, editarObjetivo, excluirCheckin, excluirKR, excluirObjetivo, fazerCheckin } from "./actions";

export async function AbaOkrs({ supabase, projetoId, podeEditar, podeCheckin, meuId, total }: {
  supabase: SupabaseClient; projetoId: number; podeEditar: boolean; podeCheckin: boolean; meuId: number; total: boolean;
}) {
  const [{ data: objs }, { data: ks }] = await Promise.all([
    supabase.from("okr_objetivos").select("id, titulo, descricao, periodo, pipefy_card_id").eq("projeto_id", projetoId).order("ordem").order("id"),
    supabase.from("okr_krs").select("*").eq("projeto_id", projetoId).order("ordem").order("id"),
  ]);
  const objetivos = (objs ?? []) as Objetivo[];
  const krs = (ks ?? []) as KR[];
  const { data: cis } = krs.length
    ? await supabase.from("okr_checkins").select("*, membros(nome)").in("kr_id", krs.map((k) => k.id)).order("registrado_em", { ascending: false })
    : { data: [] };
  const checkins = (cis ?? []) as Checkin[];
  return <PainelOkrs {...{ projetoId, podeEditar, podeCheckin, objetivos, krs, checkins }}
    podeExcluirCheckin={(c) => total || (podeCheckin && c.registrado_por === meuId)} />;
}

export function PainelOkrs({ projetoId, podeEditar, podeCheckin, objetivos, krs, checkins, podeExcluirCheckin = () => false }: {
  projetoId: number; podeEditar: boolean; podeCheckin: boolean; objetivos: Objetivo[]; krs: KR[]; checkins: Checkin[];
  podeExcluirCheckin?: (c: Checkin) => boolean;
}) {
  const krsDe = (o: number) => krs.filter((k) => k.objetivo_id === o);
  const geral = objetivos.length ? objetivos.reduce((a, o) => a + progressoObjetivo(krsDe(o.id)), 0) / objetivos.length : 0;
  const batidos = krs.filter((k) => progresso(k.valor_inicial, k.meta, k.valor_atual) >= 100).length;
  const atras = krs.filter((k) => ["Atrás do ritmo", "Prazo vencido"].includes(ritmo(k, k.created_at).rotulo)).length;

  return (
    <div className="space-y-6">
      {/* resumo */}
      <section className="cartao !rounded-[20px] p-5 md:p-6 grid md:grid-cols-[auto_1fr] gap-6 items-center">
        <Anel pct={geral} tamanho={112} espessura={10} cor="var(--petroleo)">
          <span className="titulo text-2xl"><NumeroVivo valor={`${num(geral)}%`} /></span>
          <span className="rotulo">geral</span>
        </Anel>
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            ["Objetivos", objetivos.length],
            ["KRs batidos", `${batidos} de ${krs.length}`],
            ["KRs atrás do ritmo", atras],
            ["Último check-in", checkins[0] ? dataHora(checkins[0].registrado_em) : "—"],
          ].map(([k, v]) => (
            <div key={k as string}><dt className="rotulo">{k}</dt><dd className="titulo text-xl mt-1">{v}</dd></div>
          ))}
        </dl>
      </section>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem] gap-6 items-start">
        {/* objetivos e KRs */}
        <div className="space-y-5">
          {!objetivos.length && (
            <div className="cartao !rounded-[20px] p-8 text-center">
              <p className="titulo text-2xl">Nenhum objetivo <span className="destaque">ainda.</span></p>
              <p className="text-grafite mt-2 text-sm">
                {podeEditar ? "Comece definindo o que o projeto quer conquistar e quebre em resultados-chave mensuráveis." : "O gerente ainda não definiu os OKRs deste projeto."}
              </p>
            </div>
          )}
          {objetivos.map((o, idx) => {
            const ks2 = krsDe(o.id);
            const p = progressoObjetivo(ks2);
            return (
              <article key={o.id} data-linha className="cartao !rounded-[20px] p-5 md:p-6">
                <header className="flex gap-5 items-center">
                  <Anel pct={p} tamanho={92} espessura={9} cor={p >= 100 ? "var(--ok)" : "var(--petroleo)"}>
                    <span className="titulo text-xl"><NumeroVivo valor={`${num(p)}%`} /></span>
                  </Anel>
                  <div className="min-w-0">
                    <p className="rotulo">Objetivo {idx + 1}{o.periodo ? ` · ${o.periodo}` : ""}{p >= 100 ? " · concluído" : ""}</p>
                    <h3 className="titulo text-2xl leading-tight mt-1">{o.titulo}</h3>
                    {o.descricao && <p className="text-sm text-grafite mt-1"><LerMais texto={o.descricao} /></p>}
                  </div>
                </header>
                {podeEditar && (
                  <details className="mt-3">
                    <summary className="text-sm font-semibold text-petroleo cursor-pointer hover:underline underline-offset-4">Editar objetivo</summary>
                    <div className="mt-3 rounded-[12px] bg-papel p-4 space-y-3">
                      <FormAcao acao={editarObjetivo.bind(null, projetoId, o.id)} botao="Salvar objetivo" limpar={false}>
                        {o.pipefy_card_id
                          ? <p className="text-sm text-grafite mb-2">O título vem do Pipefy e é atualizado por lá.</p>
                          : <label className="block mb-2"><span className="rotulo">Objetivo</span><input name="titulo" defaultValue={o.titulo} /></label>}
                        <div className="grid sm:grid-cols-[1fr_8rem] gap-2">
                          <label><span className="rotulo">Por que importa</span><textarea name="descricao" rows={2} defaultValue={o.descricao ?? ""} /></label>
                          <label><span className="rotulo">Período</span><input name="periodo" defaultValue={o.periodo ?? ""} /></label>
                        </div>
                      </FormAcao>
                      {!o.pipefy_card_id && (
                        <BotaoConfirmar acao={excluirObjetivo.bind(null, projetoId, o.id)} rotulo="Excluir objetivo"
                          pergunta={`Excluir este objetivo${ks2.length ? `, ${ks2.length} KR(s) e os check-ins` : ""}? Não dá para desfazer.`} confirmar="Excluir" />
                      )}
                    </div>
                  </details>
                )}

                <ul className="mt-6 space-y-6">
                  {!ks2.length && <li className="text-sm text-grafite">Sem resultados-chave. {podeEditar && "Adicione ao lado."}</li>}
                  {ks2.map((k) => {
                    const pk = progresso(k.valor_inicial, k.meta, k.valor_atual);
                    const r = ritmo(k, k.created_at);
                    const ult = checkins.filter((c) => c.kr_id === k.id);
                    return (
                      <li key={k.id} data-linha>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <p className="font-semibold">{k.titulo}{pk >= 100 && <Visto className="ml-1.5 text-ok align-[-2px]" />}</p>
                          <p className="text-sm tabular-nums">
                            <span className="titulo text-lg"><NumeroVivo valor={num(k.valor_atual ?? k.valor_inicial, 2)} /></span>
                            <span className="text-grafite"> / {num(k.meta, 2)} {k.unidade ?? ""}</span>
                          </p>
                        </div>
                        <div className="mt-2.5 pr-3"><BarraKR pct={pk} cor={r.cor} /></div>
                        <p className="rotulo mt-2">
                          <span aria-hidden style={{ color: r.cor }}>●</span> {r.rotulo} · {num(pk)}%
                          {k.prazo && ` · prazo ${data(k.prazo)}`}
                          {ult[0] && ` · último check-in ${dataHora(ult[0].registrado_em)}`}
                        </p>
                        {podeCheckin && pk < 100 && (
                          <details className="mt-2 group">
                            <summary className="text-sm font-semibold text-traco cursor-pointer list-none hover:underline underline-offset-4">+ Fazer check-in</summary>
                            <FormAcao acao={fazerCheckin.bind(null, projetoId, k.id)} botao="Registrar avanço" className="mt-2 grid sm:grid-cols-[8rem_1fr_9rem] gap-2">
                              <input name="valor" inputMode="decimal" placeholder={`Valor (${k.unidade ?? "atual"})`} aria-label={`Valor atual de ${k.titulo}`} />
                              <input name="comentario" placeholder="O que avançou?" aria-label="Comentário" />
                              <select name="confianca" aria-label="Confiança em bater a meta" defaultValue="">
                                <option value="">Confiança…</option>
                                <option value="5">Muito alta</option><option value="4">Alta</option><option value="3">Média</option>
                                <option value="2">Baixa</option><option value="1">Muito baixa</option>
                              </select>
                            </FormAcao>
                          </details>
                        )}
                        {podeEditar && (
                          <details className="mt-2">
                            <summary className="text-sm font-semibold text-petroleo cursor-pointer hover:underline underline-offset-4">Editar KR</summary>
                            <div className="mt-2 rounded-[12px] bg-papel p-4 space-y-3">
                              <FormAcao acao={editarKR.bind(null, projetoId, k.id)} botao="Salvar KR" limpar={false}>
                                <label className="block"><span className="rotulo">Resultado-chave</span><input name="titulo" defaultValue={k.titulo} /></label>
                                <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
                                  <label><span className="rotulo">Início</span><input name="valor_inicial" inputMode="decimal" defaultValue={String(k.valor_inicial).replace(".", ",")} /></label>
                                  <label><span className="rotulo">Meta</span><input name="meta" inputMode="decimal" defaultValue={String(k.meta).replace(".", ",")} /></label>
                                  <label><span className="rotulo">Unidade</span><input name="unidade" defaultValue={k.unidade ?? ""} /></label>
                                  <label><span className="rotulo">Prazo</span><input name="prazo" type="date" defaultValue={k.prazo ?? ""} /></label>
                                  <label><span className="rotulo">Peso</span><input name="peso" inputMode="decimal" defaultValue={String(k.peso).replace(".", ",")} /></label>
                                </div>
                              </FormAcao>
                              <BotaoConfirmar acao={excluirKR.bind(null, projetoId, k.id)} rotulo="Excluir KR"
                                pergunta="Excluir este KR e os check-ins dele? Não dá para desfazer." confirmar="Excluir" />
                            </div>
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>

        {/* lateral: criar + histórico */}
        <aside className="space-y-5">
          {podeEditar && (
            <section className="cartao !rounded-[20px] p-5">
              <h3 className="titulo text-lg">Novo objetivo</h3>
              <FormAcao acao={criarObjetivo.bind(null, projetoId)} botao="Criar objetivo" className="mt-3 space-y-2">
                <input name="titulo" placeholder="Ex.: Dobrar a conversão de vendas" aria-label="Objetivo" />
                <div className="grid grid-cols-[1fr_7rem] gap-2">
                  <input name="descricao" placeholder="Por que importa? (opcional)" aria-label="Descrição" />
                  <input name="periodo" placeholder="2026.2" aria-label="Período" />
                </div>
              </FormAcao>
            </section>
          )}
          {podeEditar && objetivos.length > 0 && (
            <section className="cartao !rounded-[20px] p-5">
              <h3 className="titulo text-lg">Novo resultado-chave</h3>
              <FormAcao acao={criarKR.bind(null, projetoId)} botao="Adicionar KR" className="mt-3 space-y-2">
                <select name="objetivo_id" aria-label="Objetivo do KR">
                  {objetivos.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
                </select>
                <input name="titulo" placeholder="Ex.: Leads qualificados por mês" aria-label="Resultado-chave" />
                <div className="grid grid-cols-3 gap-2">
                  <label><span className="rotulo">Início</span><input name="valor_inicial" inputMode="decimal" defaultValue="0" /></label>
                  <label><span className="rotulo">Meta</span><input name="meta" inputMode="decimal" /></label>
                  <label><span className="rotulo">Unidade</span><input name="unidade" placeholder="%, R$…" /></label>
                </div>
                <div className="grid grid-cols-[1fr_5rem] gap-2">
                  <label><span className="rotulo">Prazo</span><input name="prazo" type="date" /></label>
                  <label><span className="rotulo">Peso</span><input name="peso" type="number" min="0.1" step="0.1" defaultValue="1" /></label>
                </div>
                <p className="text-xs text-grafite">Se a meta for menor que o início (ex.: reduzir prazo de 48h para 12h), o progresso conta ao contrário.</p>
              </FormAcao>
            </section>
          )}
          <section className="cartao !rounded-[20px] p-5">
            <h3 className="titulo text-lg">Últimos check-ins</h3>
            <ol className="mt-3 space-y-3">
              {checkins.slice(0, 8).map((c) => {
                const k = krs.find((x) => x.id === c.kr_id);
                return (
                  <li key={c.id} data-linha className="text-sm border-l-2 border-traco pl-3">
                    <p className="font-medium">{k?.titulo}: <span className="tabular-nums">{num(c.valor, 2)} {k?.unidade ?? ""}</span></p>
                    {c.comentario && <p className="text-grafite"><LerMais texto={c.comentario} limite={100} /></p>}
                    <p className="rotulo">{c.membros?.nome ?? "—"} · {dataHora(c.registrado_em)}</p>
                    {podeExcluirCheckin(c) && (
                      <BotaoConfirmar acao={excluirCheckin.bind(null, projetoId, c.id)} rotulo="Excluir check-in"
                        pergunta="Excluir? O KR volta ao valor do check-in anterior." confirmar="Excluir" />
                    )}
                  </li>
                );
              })}
              {!checkins.length && <li className="text-sm text-grafite">Nenhum check-in ainda.</li>}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
