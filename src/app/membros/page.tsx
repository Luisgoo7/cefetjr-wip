import { redirect } from "next/navigation";
import { Topo } from "@/components/Topo";
import { FormAcao } from "@/components/FormAcao";
import { acessoTotal, exigirEu, NOME_PAPEL, type Papel } from "@/lib/sessao";
import { BotaoConfirmar } from "@/components/BotaoConfirmar";
import { desligarMembro, novoMembro, salvarMembro } from "./actions";
import { AbasMembros } from "./Abas";
import { EditarNome } from "./EditarNome";

type Membro = { id: number; nome: string; email: string | null; cargo: string | null; papel: Papel; ativo: boolean; user_id: string | null };
const PAPEIS: Papel[] = ["diretor", "cyber", "gerente", "cs", "consultor"];

export default async function Membros({ searchParams }: { searchParams: Promise<{ q?: string; papel?: string }> }) {
  const { supabase, eu } = await exigirEu();
  if (!acessoTotal(eu.papel)) redirect("/");
  const { q, papel } = await searchParams;

  let c = supabase.from("membros").select("id, nome, email, cargo, papel, ativo, user_id").order("ativo", { ascending: false }).order("nome");
  if (q) c = c.ilike("nome", `%${q}%`);
  if (papel) c = c.eq("papel", papel);
  const { data } = await c.returns<Membro[]>();
  const membros = data ?? [];

  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-7xl mx-auto px-5 py-8">
        <p className="rotulo">Acesso ao WIP</p>
        <h1 className="titulo text-4xl mt-1">Quem acessa <span className="destaque">o WIP.</span></h1>
        <p className="text-sm text-grafite mt-2 max-w-2xl">
          Para liberar o acesso: coloque o e-mail da pessoa e o papel. Depois ela entra em <strong>Criar minha senha</strong> com esse e-mail.
          Gerente e CS veem só os projetos em que estão; consultores só leem os projetos da equipe deles.
          Quem sai da empresa: use <strong>Desligar</strong>. A pessoa perde o acesso e sai das equipes dos projetos em andamento, mas o histórico fica.
        </p>

        <AbasMembros atual="membros" />

        <form className="mt-5 flex flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="Buscar por nome" aria-label="Buscar por nome" className="!w-64" />
          <select name="papel" defaultValue={papel ?? ""} aria-label="Filtrar papel" className="!w-44">
            <option value="">Todos os papéis</option>
            {PAPEIS.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
          </select>
          <button className="btn btn-linha">Filtrar</button>
        </form>

        <div className="cartao mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-linha">
                {["Nome", "E-mail de acesso", "Papel", "Ativo", "Login", ""].map((h) => <th key={h} className="rotulo font-normal p-3">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {membros.map((m) => (
                <tr key={m.id} className="border-b border-linha last:border-0 align-top">
                  <td className="p-3">
                    <EditarNome id={m.id} nome={m.nome} className={`font-medium ${m.ativo ? "" : "text-grafite"}`} />
                    <span className="rotulo block">{m.ativo ? m.cargo ?? "—" : "desligado(a)"}</span>
                    {m.ativo && m.id !== eu.membro_id && (m.papel !== "diretor" || eu.papel === "diretor") && (
                      <div className="mt-1.5">
                        <BotaoConfirmar acao={desligarMembro.bind(null, m.id)} rotulo="Desligar"
                          pergunta={`Desligar ${m.nome}? Perde o acesso e sai das equipes em andamento.`} confirmar="Segure para desligar" segurar />
                      </div>
                    )}
                  </td>
                  <td colSpan={5} className="p-2">
                    <FormAcao acao={salvarMembro.bind(null, m.id)} botao="Salvar" limpar={false}
                      className="grid grid-cols-[minmax(12rem,1fr)_10rem_4rem_6rem_auto] items-center gap-2 [&>div]:mt-0">
                      <input name="email" type="email" defaultValue={m.email ?? ""} placeholder="email@…" aria-label={`E-mail de ${m.nome}`} />
                      <select name="papel" defaultValue={m.papel} aria-label={`Papel de ${m.nome}`}>
                        {PAPEIS.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
                      </select>
                      <input name="ativo" type="checkbox" defaultChecked={m.ativo} aria-label={`${m.nome} ativo`} className="!w-4 h-4 justify-self-center" />
                      <span className={`rotulo ${m.user_id ? "!text-ok" : ""}`}>{m.user_id ? "com acesso" : !m.ativo ? "sem acesso" : m.email ? "aguardando" : "sem e-mail"}</span>
                    </FormAcao>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="cartao p-5 mt-6 max-w-2xl">
          <h2 className="titulo text-xl font-bold">Cadastrar membro</h2>
          <FormAcao acao={novoMembro} botao="Cadastrar" className="mt-3 grid sm:grid-cols-2 gap-2">
            <input name="nome" placeholder="Nome completo" aria-label="Nome completo" />
            <input name="email" type="email" placeholder="E-mail" aria-label="E-mail" />
            <input name="cargo" placeholder="Cargo (ex.: Gerente)" aria-label="Cargo" />
            <select name="papel" aria-label="Papel" defaultValue="consultor">
              {PAPEIS.map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
            </select>
          </FormAcao>
        </section>
      </main>
    </>
  );
}
