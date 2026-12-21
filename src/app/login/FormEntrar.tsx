"use client";

import { useActionState } from "react";
import { entrar } from "./actions";

export function FormEntrar() {
  const [estado, acao, pendente] = useActionState(entrar, undefined);
  return (
    <form action={acao} className="space-y-4">
      <label className="block">
        <span className="rotulo">E-mail</span>
        <input name="email" type="email" required autoComplete="email" className="mt-1" />
      </label>
      <label className="block">
        <span className="rotulo">Senha</span>
        <input name="senha" type="password" required autoComplete="current-password" className="mt-1" />
      </label>
      {estado?.erro && <p role="alert" className="text-sm text-erro">{estado.erro}</p>}
      <button className="btn w-full justify-center" disabled={pendente} aria-busy={pendente}>{pendente ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
