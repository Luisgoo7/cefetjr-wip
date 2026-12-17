import Link from "next/link";
import { Moldura } from "./Moldura";
import { FormEntrar } from "./FormEntrar";

const AVISOS: Record<string, string> = {
  "sem-acesso": "Sua conta não está ligada a nenhum membro ativo. Fale com a diretoria.",
  link: "O link de confirmação expirou ou já foi usado. Entre com e-mail e senha.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <Moldura>
      <h2 className="titulo text-2xl font-bold">Entrar</h2>
      <p className="text-sm text-grafite mt-1 mb-6">Use o e-mail cadastrado pela diretoria.</p>
      {erro && AVISOS[erro] && <p className="mb-4 text-sm border-l-2 border-sinal pl-3">{AVISOS[erro]}</p>}
      <FormEntrar />
      <p className="text-sm mt-3">
        <Link href="/esqueci-senha" className="text-traco font-semibold underline-offset-4 hover:underline">Esqueci minha senha</Link>
      </p>
      <p className="text-sm text-grafite mt-6">
        Primeira vez aqui? <Link href="/primeiro-acesso" className="text-traco font-semibold underline-offset-4 hover:underline">Criar minha senha</Link>
      </p>
    </Moldura>
  );
}
