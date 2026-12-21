import { Abas } from "@/components/Abas";

export function AbasMembros({ atual }: { atual: "membros" | "permissoes" }) {
  return <Abas className="mt-6" rotulo="Acesso ao WIP" atual={atual}
    itens={[{ k: "membros", rot: "Membros", href: "/membros" }, { k: "permissoes", rot: "Permissões", href: "/membros/permissoes" }]} />;
}
