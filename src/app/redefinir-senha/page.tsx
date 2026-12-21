"use client";

import { useActionState } from "react";
import { definirNovaSenha } from "../login/actions";
import { Moldura } from "../login/Moldura";

/** Aberta pelo link do e-mail de redefinição: a pessoa já chega logada e só escolhe a senha nova. */
export default function RedefinirSenha() {
  const [estado, acao, pendente] = useActionState(definirNovaSenha, undefined);
  return (
    <Moldura>
      <h2 className="titulo text-2xl font-bold">Criar nova senha</h2>
      <p className="text-sm text-grafite mt-1 mb-6">Escolha a senha que você vai usar para entrar no WIP daqui em diante.</p>
      <form action={acao} className="space-y-4">
        <label className="block">
          <span className="rotulo">Nova senha (mín. 8 caracteres)</span>
          <input name="senha" type="password" required minLength={8} autoComplete="new-password" className="mt-1" />
        </label>
        <label className="block">
          <span className="rotulo">Repita a senha</span>
          <input name="senha2" type="password" required minLength={8} autoComplete="new-password" className="mt-1" />
        </label>
        {estado?.erro && <p role="alert" className="text-sm text-erro">{estado.erro}</p>}
        <button className="btn w-full justify-center" disabled={pendente} aria-busy={pendente}>{pendente ? "Salvando…" : "Salvar nova senha"}</button>
      </form>
    </Moldura>
  );
}
