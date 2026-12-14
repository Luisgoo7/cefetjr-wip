import { FormAcao } from "@/components/FormAcao";
import { NOME_PAPEL, type Papel } from "@/lib/sessao";
import { adicionarNaEquipe, removerDaEquipe } from "./actions";

const FUNCOES: [string, string][] = [
  ["gerente", "Gerente"], ["cs", "CS"], ["consultor", "Consultor(a)"], ["de_mentor", "DE mentor"], ["orientador", "Orientador(a)"],
];

type Vinculo = { funcao: string; membro_id: number; origem: string; membros: { nome: string; papel: Papel } | null };

/** Equipe do projeto editável (diretoria/cyber): remover por pessoa e adicionar com função. */
export function EquipeEditavel({ projetoId, equipe, membros }: {
  projetoId: number; equipe: Vinculo[]; membros: { id: number; nome: string; papel: Papel; ativo: boolean }[];
}) {
  return (
    <section className="cartao !rounded-[20px] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="titulo text-lg">Equipe do projeto</h2>
        <p className="text-xs text-grafite">Quem você remover aqui não volta no próximo sync da planilha.</p>
      </div>
      <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {FUNCOES.map(([f, rot]) => {
          const pessoas = equipe.filter((e) => e.funcao === f);
          return (
            <div key={f}>
              <p className="rotulo">{rot}</p>
              <ul className="mt-1 space-y-1">
                {pessoas.map((e) => (
                  <li key={e.membro_id} className="flex items-center gap-1.5 text-sm">
                    <span className="truncate" title={e.membros?.papel === "consultor" && (f === "gerente" || f === "cs") ? "Sem acesso ao app" : undefined}>
                      {e.membros?.nome ?? "?"}
                    </span>
                    <form action={removerDaEquipe.bind(null, projetoId, e.membro_id, f)}>
                      <button className="text-grafite hover:text-erro px-1 leading-none" aria-label={`Remover ${e.membros?.nome} de ${rot}`} title="Remover">×</button>
                    </form>
                  </li>
                ))}
                {!pessoas.length && <li className="text-sm text-grafite">—</li>}
              </ul>
            </div>
          );
        })}
      </div>
      <FormAcao acao={adicionarNaEquipe.bind(null, projetoId)} botao="Adicionar à equipe"
        className="mt-4 pt-4 border-t border-linha grid sm:grid-cols-[minmax(0,1fr)_11rem_auto] gap-2 items-start [&>div]:mt-0">
        <select name="membro_id" aria-label="Pessoa" defaultValue="">
          <option value="" disabled>Escolha a pessoa…</option>
          {membros.filter((m) => m.ativo).map((m) => <option key={m.id} value={m.id}>{m.nome} · {NOME_PAPEL[m.papel]}</option>)}
        </select>
        <select name="funcao" aria-label="Função no projeto" defaultValue="consultor">
          {FUNCOES.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
      </FormAcao>
      <p className="text-xs text-grafite mt-2">Consultor colocado como gerente ou CS passa a ter acesso ao app com esse papel.</p>
    </section>
  );
}
