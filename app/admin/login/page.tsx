"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, Mail, ArrowLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { disableDevicePush } from "@/lib/orderAlerts";

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Adresse e-mail ou mot de passe incorrect.";
  if (m.includes("email not confirmed")) return "Votre adresse e-mail n'a pas encore été confirmée.";
  if (m.includes("rate limit") || m.includes("too many")) return "Trop de tentatives. Réessayez dans quelques minutes.";
  if (m.includes("fetch") || m.includes("network")) return "Connexion impossible. Vérifiez votre connexion internet.";
  return message;
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabaseReady = isSupabaseConfigured();
  const { settings } = useSiteSettings();

  // V5.14 : personne n'est connecté sur cet appareil → aucune notification de commande ne doit
  // continuer d'arriver (session expirée, déconnexion depuis un autre onglet…)
  useEffect(() => {
    if (!supabaseReady) return;
    void createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!data.session) void disableDevicePush(false);
      });
  }, [supabaseReady]);

  const handleLogin =async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!supabaseReady) {
      setError("Supabase n'est pas configuré : la connexion à l'administration est impossible.");
      return;
    }
    if (!email.trim() || !password) {
      setError("Veuillez remplir tous les champs.");
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError || !data.user) {
        setError(translateAuthError(authError?.message || "Connexion refusée."));
        return;
      }

      // Seuls les membres du personnel du restaurant peuvent accéder à l'administration
      const { data: membership, error: staffError } = await supabase
        .from("restaurant_staff")
        .select("role")
        .eq("restaurant_id", RESTAURANT_ID)
        .eq("user_id", data.user.id)
        .maybeSingle();

      if (staffError || !membership) {
        await supabase.auth.signOut();
        setError(
          "Ce compte n'est pas autorisé à accéder à l'administration de ce restaurant. Contactez le propriétaire."
        );
        return;
      }

      router.replace("/admin/dashboard");
      router.refresh();
    } catch (err) {
      setError(translateAuthError(err instanceof Error ? err.message : "Erreur de connexion."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 bg-surface-hover">
      
      {/* Bouton modernisé « Retour au restaurant » avec animation subtile au survol */}
      <Link
        href="/"
        className="group inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-surface border border-border hover:border-primary-500/50 text-muted hover:text-foreground text-sm font-semibold shadow-sm hover:shadow-md transition-all duration-300 transform hover:-translate-x-1 active:scale-95 mb-6"
      >
        <ArrowLeft className="w-4 h-4 text-primary-600 transition-transform duration-300 group-hover:-translate-x-1" />
        <span>Retour au restaurant</span>
      </Link>

      {/* Carte du Formulaire de Connexion */}
      <div className="w-full max-w-md bg-surface border border-border rounded-2xl shadow-xl overflow-hidden">
        
        {/* En-tête de la carte */}
        <div className="p-8 text-center bg-primary-50 dark:bg-primary-900/10 border-b border-border">
          <div className="w-16 h-16 bg-white dark:bg-surface rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm border border-border">
            <Lock className="w-8 h-8 text-primary-600" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Accès Restreint</h1>
          <p className="text-sm text-muted mt-2">
            Connectez-vous pour accéder à l&apos;administration de {settings.name}.
          </p>
        </div>

        {/* Formulaire */}
        <div className="p-8">
          <form onSubmit={handleLogin} className="space-y-6">
            
            {error && (
              <div className="p-3 bg-danger/10 border border-danger/20 text-danger rounded-lg text-sm text-center">
                {error}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-sm font-medium text-foreground">Adresse e-mail</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="h-5 w-5 text-muted" />
                </div>
                <input
                  type="email"
                  className="block w-full pl-10 pr-3 py-2 bg-surface border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary-500 transition-shadow"
                  placeholder="votre-email@exemple.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <label className="text-sm font-medium text-foreground">Mot de passe</label>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-muted" />
                </div>
                <input
                  type="password"
                  className="block w-full pl-10 pr-3 py-2 bg-surface border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary-500 transition-shadow"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading ? "Connexion en cours..." : "Se connecter"}
            </button>

            {!supabaseReady && (
              <div className="mt-4 text-center">
                <p className="text-xs text-danger">
                  Supabase n&apos;est pas configuré (fichier .env.local) : l&apos;administration est indisponible.
                </p>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
