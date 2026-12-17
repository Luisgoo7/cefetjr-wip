import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Links do e-mail (fluxo PKCE): confirmação de cadastro e redefinição de senha (?next=/redefinir-senha). */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next");
  // só caminhos internos: evita redirecionar para outro site
  const destino = next && /^\/(?!\/)[\w\-/?=&]*$/.test(next) ? next : "/";
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(destino, request.url));
  }
  return NextResponse.redirect(new URL(destino === "/redefinir-senha" ? "/esqueci-senha?erro=link" : "/login?erro=link", request.url));
}
