"use client";

import Link from "next/link";
import { useActionState } from "react";
import { criarAcesso } from "../login/actions";
import { Moldura } from "../login/Moldura";

export default function PrimeiroAcesso() {
  const [estado, acao, pendente] = useActionState(criarAcesso, undefined);
  return (
    <Moldura>
      <h2 className="titulo text-2xl font-bold">Criar minha senha</h2>
      <p className="text-sm text-grafite mt-1 mb-6">
        Funciona só com o e-mail que a diretoria cadastrou para você no WIP.
      </p>
      {estado?.ok ? (
        <p className="text-sm border-l-2 border-ok pl-3">{estado.ok}</p>
      ) : (
        <form action={acao} className="space-y-4">
          <label className="block">
            <span className="rotulo">E-mail</span>
            <input name="email" type="email" required autoComplete="email" className="mt-1" />
          </label>
          <label className="block">
            <span className="rotulo">Senha (mín. 8 caracteres)</span>
            <input name="senha" type="password" required minLength={8} autoComplete="new-password" className="mt-1" />
          </label>
          <label className="block">
            <span className="rotulo">Repita a senha</span>
            <input name="senha2" type="password" required minLength={8} autoComplete="new-password" className="mt-1" />
          </label>
          {estado?.erro && <p role="alert" className="text-sm text-erro">{estado.erro}</p>}
          <button className="btn w-full justify-center" disabled={pendente} aria-busy={pendente}>{pendente ? "Criando…" : "Criar acesso"}</button>
        </form>
      )}
      <p className="text-sm text-grafite mt-6">
        Já tem senha? <Link href="/login" className="text-traco font-semibold underline-offset-4 hover:underline">Entrar</Link>
      </p>
    </Moldura>
  );
}
