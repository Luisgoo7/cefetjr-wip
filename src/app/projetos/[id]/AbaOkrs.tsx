import type { SupabaseClient } from "@supabase/supabase-js";
import { FormAcao } from "@/components/FormAcao";
import { Anel, BarraKR, Medalha } from "@/components/okr/Visual";
import { dataHora, data, num } from "@/lib/formato";
import { gamificacao, progresso, progressoObjetivo, ritmo, type Checkin, type KR, type Objetivo } from "@/lib/okr";
import { criarKR, criarObjetivo, fazerCheckin } from "./actions";

export async function AbaOkrs({ supabase, projetoId, podeEditar, podeCheckin }: {
  supabase: SupabaseClient; projetoId: number; podeEditar: boolean; podeCheckin: boolean;
}) {
  const [{ data: objs }, { data: ks }] = await Promise.all([
    supabase.from("okr_objetivos").select("id, titulo, descricao, periodo").eq("projeto_id", projetoId).order("ordem").order("id"),
    supabase.from("okr_krs").select("*").eq("projeto_id", projetoId).order("ordem").order("id"),
  ]);
  const objetivos = (objs ?? []) as Objetivo[];
  const krs = (ks ?? []) as KR[];
  const { data: cis } = krs.length
    ? await supabase.from("okr_checkins").select("*, membros(nome)").in("kr_id", krs.map((k) => k.id)).order("registrado_em", { ascending: false })
    : { data: [] };
  const checkins = (cis ?? []) as Checkin[];
  return <PainelOkrs {...{ projetoId, podeEditar, podeCheckin, objetivos, krs, checkins }} />;
}

export function PainelOkrs({ projetoId, podeEditar, podeCheckin, objetivos, krs, checkins }: {
  projetoId: number; podeEditar: boolean; podeCheckin: boolean; objetivos: Objetivo[]; krs: KR[]; checkins: Checkin[];
}) {
  const g = gamificacao(objetivos, krs, checkins);
  const krsDe = (o: number) => krs.filter((k) => k.objetivo_id === o);
  const geral = objetivos.length ? objetivos.reduce((a, o) => a + progressoObjetivo(krsDe(o.id)), 0) / objetivos.length : 0;
  const batidos = krs.filter((k) => progresso(k.valor_inicial, k.meta, k.valor_atual) >= 100).length;

  return (
    <div className="space-y-6">
      {/* placar */}
      <section className="escuro relative overflow-hidden bg-tinta text-white rounded-[24px] p-6 md:p-8">
        <div aria-hidden className="absolute -left-24 -bottom-32 w-96 h-96 rounded-full bg-turquesa/15 blur-3xl" />
        <div className="relative grid md:grid-cols-[auto_1fr_auto] gap-8 items-center">
          <Anel pct={geral} tamanho={140} espessura={12} cor="var(--turquesa)">
            <span className="titulo text-3xl">{num(geral)}%</span>
            <span className="rotulo !text-white/60">dos OKRs</span>
          </Anel>
          <div>
            <span className="selo">Nível {g.nivel}</span>
            <h2 className="titulo text-3xl md:text-4xl mt-3">{g.nomeNivel} <span className="destaque">em jogo.</span></h2>
            <div className="mt-4 h-2.5 rounded-full bg-white/15 overflow-hidden">
              <div className="barra-encher h-full rounded-full bg-turquesa" style={{ width: `${g.pctNivel}%` }} />
            </div>
            <p className="text-sm text-white/70 mt-2">
              {g.xp} XP{g.proximo ? ` · faltam ${g.faltam} XP para o nível ${g.nivel + 1}` : " · nível máximo"}
            </p>
          </div>
          <dl className="grid grid-cols-3 md:grid-cols-1 gap-4 md:text-right">
            <div><dt className="rotulo !text-white/60">KRs batidos</dt><dd className="titulo text-2xl text-turquesa">{batidos}/{krs.length}</dd></div>
            <div><dt className="rotulo !text-white/60">Sequência</dt><dd className="titulo text-2xl text-turquesa">{g.sequencia} sem.</dd></div>
            <div><dt className="rotulo !text-white/60">Check-ins</dt><dd className="titulo text-2xl text-turquesa">{checkins.length}</dd></div>
          </dl>
        </div>
        <p className="relative mt-6 text-xs text-white/55">
          Como ganhar XP: check-in +10 · KR passa 25%, 50% e 75% +20 cada · KR batido +50 · objetivo completo +100.
        </p>
      </section>

      {/* conquistas */}
      <section>
        <h3 className="titulo text-xl">Conquistas <span className="rotulo ml-2">{g.conquistas.filter((c) => c.ganha).length}/{g.conquistas.length}</span></h3>
        <ul className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {g.conquistas.map((c) => <Medalha key={c.chave} {...c} />)}
        </ul>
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
              <article key={o.id} className="cartao !rounded-[20px] p-5 md:p-6">
                <header className="flex gap-5 items-center">
                  <Anel pct={p} tamanho={92} espessura={9} cor={p >= 100 ? "var(--ok)" : "var(--petroleo)"}>
                    <span className="titulo text-xl">{num(p)}%</span>
                  </Anel>
                  <div className="min-w-0">
                    <p className="rotulo">Objetivo {idx + 1}{o.periodo ? ` · ${o.periodo}` : ""}{p >= 100 ? " · conquistado ★" : ""}</p>
                    <h3 className="titulo text-2xl leading-tight mt-1">{o.titulo}</h3>
                    {o.descricao && <p className="text-sm text-grafite mt-1">{o.descricao}</p>}
                  </div>
                </header>

                <ul className="mt-6 space-y-6">
                  {!ks2.length && <li className="text-sm text-grafite">Sem resultados-chave. {podeEditar && "Adicione ao lado."}</li>}
                  {ks2.map((k) => {
                    const pk = progresso(k.valor_inicial, k.meta, k.valor_atual);
                    const r = ritmo(k, k.created_at);
                    const ult = checkins.filter((c) => c.kr_id === k.id);
                    return (
                      <li key={k.id}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <p className="font-semibold">{k.titulo}</p>
                          <p className="text-sm tabular-nums">
                            <span className="titulo text-lg">{num(k.valor_atual ?? k.valor_inicial, 2)}</span>
                            <span className="text-grafite"> / {num(k.meta, 2)} {k.unidade ?? ""}</span>
                          </p>
                        </div>
                        <div className="mt-2.5 pr-3"><BarraKR pct={pk} pico={g.pico.get(k.id) ?? pk} cor={r.cor} /></div>
                        <p className="rotulo mt-2">
                          <span style={{ color: r.cor }}>● {r.rotulo}</span> · {num(pk)}%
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
                  <li key={c.id} className="text-sm border-l-2 border-traco pl-3">
                    <p className="font-medium">{k?.titulo}: <span className="tabular-nums">{num(c.valor, 2)} {k?.unidade ?? ""}</span></p>
                    {c.comentario && <p className="text-grafite">{c.comentario}</p>}
                    <p className="rotulo">{c.membros?.nome ?? "—"} · {dataHora(c.registrado_em)}</p>
                  </li>
                );
              })}
              {!checkins.length && <li className="text-sm text-grafite">Nenhum check-in ainda. O primeiro vale a conquista “Primeiro passo”.</li>}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
