import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database.types";

/**
 * Protection des pages d'administration (Next.js 16 : « proxy », ex-middleware).
 *
 * - Rafraîchit la session Supabase (cookies) à chaque requête /admin.
 * - Redirige vers /admin/login si aucun utilisateur n'est connecté.
 * - Redirige un utilisateur déjà connecté de /admin/login vers le tableau de bord.
 *
 * Il s'agit d'une vérification « optimiste » : l'autorisation réelle (rôle owner/admin/staff)
 * est appliquée par la base (RLS + RPC sécurisées) et vérifiée par le layout admin.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLoginPage = pathname === "/admin/login";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Sans Supabase configuré, aucune authentification n'est possible : accès admin fermé
  if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes("votre-projet")) {
    if (isLoginPage) return NextResponse.next();
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // getUser() valide le jeton auprès de Supabase (contrairement à getSession())
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const redirectWithCookies = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (!user && !isLoginPage) {
    return redirectWithCookies("/admin/login");
  }

  if (user && (isLoginPage || pathname === "/admin")) {
    return redirectWithCookies("/admin/dashboard");
  }

  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
