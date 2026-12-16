import { redirect } from "next/navigation";
import { Topo } from "@/components/Topo";
import { acessoTotal, exigirEu, NOME_PAPEL } from "@/lib/sessao";
import { PAPEIS_LIMITAVEIS, RECURSOS } from "@/lib/permissoes";
import { AbasMembros } from "../Abas";
import { Chave } from "./Chave";

export default async function Permissoes() {
  const { supabase, eu } = await exigirEu();
  if (!acessoTotal(eu.papel)) redirect("/");
  const { data } = await supabase.from("permissoes_papel").select("papel, recurso").eq("permitido", false);
  const bloqueado = new Set((data ?? []).map((x) => `${x.papel}:${x.recurso}`));
  const editavel = eu.papel === "diretor";
  return (
    <>
      <Topo eu={eu} />
      <main className="max-w-7xl mx-auto px-5 py-8">
        <h1 className="titulo text-4xl">O que cada perfil <span className="destaque">pode fazer.</span></h1>
        <p className="text-grafite mt-2 max-w-2xl">
          {editavel ? "Desligue o que um perfil não deve fazer. Vale na hora, para todo mundo daquele perfil." : "Só a diretoria muda as permissões. Aqui você vê como estão."} A diretoria sempre pode tudo, e gerente e CS só mexem nos próprios projetos.
        </p>
        <AbasMembros atual="permissoes" />
        <div className="cartao mt-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-linha text-left">
              <th className="p-4 font-semibold">Poder</th>
              {PAPEIS_LIMITAVEIS.map((p) => <th key={p} className="p-4 font-semibold text-center w-40">{NOME_PAPEL[p]}</th>)}
            </tr></thead>
            <tbody>
              {RECURSOS.map((r) => (
                <tr key={r.id} className="border-b border-linha last:border-0">
                  <th scope="row" className="p-4 font-medium text-left min-w-52">{r.nome}</th>
                  {PAPEIS_LIMITAVEIS.map((p) => (
                    <td key={p} className="p-3 text-center">
                      {(r.papeis as readonly string[]).includes(p)
                        ? <Chave papel={p} recurso={r.id} inicial={!bloqueado.has(`${p}:${r.id}`)} rotulo={`${NOME_PAPEL[p]}: ${r.nome}`} editavel={editavel} />
                        : <span className="text-grafite" title="Este perfil não tem esse poder">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
