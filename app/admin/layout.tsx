"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, User, ArrowLeft, Loader2, LogOut, ShieldAlert } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { AdminSessionProvider, AdminUser, ROLE_LABELS } from "@/components/admin/AdminSession";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { disableDevicePush } from "@/lib/orderAlerts";
import type { StaffRole } from "@/types/database.types";

type SessionState =
  | { status: "loading" }
  | { status: "ready"; user: AdminUser }
  | { status: "forbidden"; email: string | null; reason: string };

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/admin/login";

  const [session, setSession] = useState<SessionState>({ status: "loading" });
  const siteName = useSiteSettings().settings.name;

  useEffect(() => {
    if (isLoginPage) return;
    let cancelled = false;

    const fetchSession = async () => {
      if (!isSupabaseConfigured()) {
        router.replace("/admin/login");
        return;
      }

      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/admin/login");
        return;
      }

      // Rôle réel lu dans la base (et non dans les métadonnées modifiables par l'utilisateur)
      const { data: membership, error } = await supabase
        .from("restaurant_staff")
        .select("role, branch_slugs")
        .eq("restaurant_id", RESTAURANT_ID)
        .eq("user_id", user.id)
        .maybeSingle();

      if (cancelled) return;

      if (error || !membership) {
        setSession({
          status: "forbidden",
          email: user.email ?? null,
          reason: error
            ? `Impossible de vérifier vos droits : ${error.message}`
            : "Ce compte n'est pas enregistré comme membre du personnel de ce restaurant.",
        });
        return;
      }

      const meta = user.user_metadata as { full_name?: string; name?: string } | undefined;
      setSession({
        status: "ready",
        user: {
          id: user.id,
          email: user.email ?? "",
          name: meta?.full_name || meta?.name || null,
          role: membership.role,
          branchSlugs: membership.role === "staff" ? membership.branch_slugs : null,
        },
      });
    };

    void fetchSession();

    // Déconnexion depuis un autre onglet / expiration de la session
    const supabase = isSupabaseConfigured() ? createClient() : null;
    const subscription = supabase?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/admin/login");
    }).data.subscription;

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, [isLoginPage, router]);

  // V5.17 : branches du membre Staff modifiées pendant qu'il est connecté → prises en compte aussitôt
  // (les droits eux-mêmes sont appliqués par la base, RLS)
  const userId = session.status === "ready" ? session.user.id : null;
  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`shakpot-membership-${userId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "restaurant_staff", filter: `user_id=eq.${userId}` },
        (payload) => {
          const row = payload.new as { restaurant_id?: string; role?: StaffRole; branch_slugs?: string[] | null };
          if (row.restaurant_id !== RESTAURANT_ID) return;
          setSession((prev) =>
            prev.status === "ready"
              ? { ...prev, user: { ...prev.user, branchSlugs: row.role === "staff" ? row.branch_slugs ?? null : null } }
              : prev
          );
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const handleSignOut = async () => {
    if (isSupabaseConfigured()) {
      // V5.14 : plus aucune notification de commande sur cet appareil après la déconnexion
      await disableDevicePush(false);
      await createClient().auth.signOut();
    }
    router.replace("/admin/login");
    router.refresh();
  };

  // Sur la page de connexion, ne pas afficher l'en-tête administratif secondaire
  if (isLoginPage) {
    return <>{children}</>;
  }

  if (session.status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-hover">
        <div className="flex items-center gap-3 text-muted text-sm font-semibold">
          <Loader2 className="w-5 h-5 animate-spin text-primary-600" />
          <span>Vérification de votre accès…</span>
        </div>
      </div>
    );
  }

  if (session.status === "forbidden") {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-surface-hover">
        <div className="w-full max-w-md bg-surface border border-border rounded-2xl shadow-xl p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-danger/10 text-danger flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-foreground">Accès refusé</h1>
          <p className="text-sm text-muted">{session.reason}</p>
          {session.email && (
            <p className="text-xs text-muted">
              Connecté en tant que <strong className="text-foreground">{session.email}</strong>
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted hover:text-foreground"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour au restaurant</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentUser = session.user;
  const isAdminRole = currentUser.role !== "staff";

  // Sur le tableau de bord et les autres pages admin, afficher le 2ème header amélioré
  return (
    <AdminSessionProvider value={currentUser}>
      <div className="min-h-screen flex flex-col bg-surface-hover">
        <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-md">
          <div className="container mx-auto px-4 h-16 flex items-center justify-between gap-4">

            {/* Nom du restaurant (retour au site) */}
            <Link href="/" className="flex items-center group flex-shrink-0">
              <span className="text-lg sm:text-xl font-black text-foreground tracking-tight group-hover:text-primary-600 transition-colors">
                {siteName}
              </span>
            </Link>

            {/* Section Droite : Identité connectée + Boutons d'action */}
            <div className="flex items-center gap-3 sm:gap-4">

              {/* Identité de l'utilisateur connecté */}
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-surface border border-border shadow-xs">
                <div className="w-8 h-8 rounded-lg bg-primary-500/10 dark:bg-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-xs border border-primary-500/20 flex-shrink-0">
                  {currentUser.name ? (
                    currentUser.name.charAt(0).toUpperCase()
                  ) : isAdminRole ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>

                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1.5">
                    {currentUser.name && (
                      <span className="text-xs font-bold text-foreground truncate max-w-[100px] sm:max-w-[150px]">
                        {currentUser.name}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-wide ${
                        isAdminRole
                          ? "bg-primary-500/15 text-primary-700 dark:text-primary-300 border border-primary-500/30"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                      }`}
                    >
                      {isAdminRole ? (
                        <ShieldCheck className="w-2.5 h-2.5 flex-shrink-0" />
                      ) : (
                        <User className="w-2.5 h-2.5 flex-shrink-0" />
                      )}
                      <span>{ROLE_LABELS[currentUser.role]}</span>
                    </span>
                  </div>
                  <span
                    className="text-[11px] text-muted truncate max-w-[110px] sm:max-w-[180px]"
                    title={currentUser.email}
                  >
                    {currentUser.email}
                  </span>
                </div>
              </div>

              <ThemeToggle />

              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium text-muted hover:text-foreground hover:bg-surface-hover border border-transparent hover:border-border transition-all"
                title="Retourner au restaurant"
              >
                <ArrowLeft className="w-4 h-4 text-primary-600" />
                <span className="hidden sm:inline">Retour au restaurant</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 flex flex-col p-4 md:p-8">
          {children}
        </main>
      </div>
    </AdminSessionProvider>
  );
}
