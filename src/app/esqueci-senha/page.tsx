import Link from "next/link";
import { Moldura } from "../login/Moldura";
import { FormEsqueci } from "./FormEsqueci";

export default async function EsqueciSenha({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <Moldura>
      <h2 className="titulo text-2xl font-bold">Esqueci minha senha</h2>
      <p className="text-sm text-grafite mt-1 mb-6">
        Informe o e-mail com que você entra no WIP. Vamos mandar um link para você criar uma senha nova.
      </p>
      <FormEsqueci linkVencido={erro === "link"} />
      <p className="text-sm text-grafite mt-6">
        Lembrou? <Link href="/login" className="text-traco font-semibold underline-offset-4 hover:underline">Entrar</Link>
      </p>
    </Moldura>
  );
}
