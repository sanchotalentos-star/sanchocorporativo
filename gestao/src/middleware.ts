import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLICAS = ["/login", "/auth"];

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chave) return res; // sem Supabase configurado (ex.: build local)

  const sb = createServerClient(url, chave, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        lista.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await sb.auth.getUser();
  const publica = PUBLICAS.some((p) => req.nextUrl.pathname.startsWith(p));
  // senha provisória: obriga a trocar antes de usar o app
  if (user?.user_metadata?.trocar_senha === true && !req.nextUrl.pathname.startsWith("/trocar-senha")) {
    return redirecionar(req, "/trocar-senha");
  }
  if (!user && !publica) return redirecionar(req, "/login");
  return res;
}

function redirecionar(req: NextRequest, caminho: string) {
  const u = req.nextUrl.clone();
  u.pathname = caminho;
  u.search = "";
  return NextResponse.redirect(u);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sancho-logo.svg|icone.svg|manifest.webmanifest|api/cron).*)"],
};
