"use client";

import { useActionState } from "react";
import { pedirNovaSenha } from "../login/actions";

export function FormEsqueci({ linkVencido }: { linkVencido: boolean }) {
  const [estado, acao, pendente] = useActionState(pedirNovaSenha, undefined);
  if (estado?.ok) return <p role="status" className="text-sm border-l-2 border-ok pl-3">{estado.ok}</p>;
  return (
    <>
      {linkVencido && !estado && (
        <p className="mb-4 text-sm border-l-2 border-sinal pl-3">O link expirou, já foi usado ou foi aberto em outro navegador. Peça um novo abaixo.</p>
      )}
      <form action={acao} className="space-y-4">
        <label className="block">
          <span className="rotulo">E-mail</span>
          <input name="email" type="email" required autoComplete="email" className="mt-1" />
        </label>
        {estado?.erro && <p role="alert" className="text-sm text-erro">{estado.erro}</p>}
        <button className="btn w-full justify-center" disabled={pendente} aria-busy={pendente}>{pendente ? "Enviando…" : "Enviar link"}</button>
      </form>
    </>
  );
}
