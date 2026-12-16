import Link from "next/link";

export function AbasMembros({ atual }: { atual: "membros" | "permissoes" }) {
  return (
    <nav className="mt-6 flex gap-1 border-b border-linha" aria-label="Acesso ao WIP">
      {([["membros", "Membros", "/membros"], ["permissoes", "Permissões", "/membros/permissoes"]] as const).map(([k, rot, href]) => (
        <Link key={k} href={href} aria-current={atual === k ? "page" : undefined}
          className={`px-4 py-2.5 -mb-px border-b-2 text-sm font-semibold ${atual === k ? "border-traco text-tinta" : "border-transparent text-grafite hover:text-tinta"}`}>{rot}</Link>
      ))}
    </nav>
  );
}
