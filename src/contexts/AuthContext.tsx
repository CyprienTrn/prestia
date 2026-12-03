import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "./auth-context";

export type { AuthContextType };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<{
    id: string;
    email: string | null;
    role: string;
    full_name: string | null;
    landing_page: "/" | "/espace/agenda";
    avatar_path: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  // Détecter la session au montage
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (mounted) {
        setUser(data.session?.user ?? null);
        if (data.session?.user) {
          await loadProfile(data.session.user.id);
        }
        setLoading(false);
      }
    };

    init();

    // Écouter les changements d'auth en temps réel
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (mounted) {
        setUser(session?.user ?? null);
        if (session?.user) {
          await loadProfile(session.user.id);
        } else {
          setProfile(null);
        }
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const loadProfile = async (userId: string) => {
    const resultat = await supabase
      .from("profiles")
      .select("id, email, full_name, role")
      .eq("id", userId)
      .maybeSingle();

    if (resultat.data) {
      const avatar = await supabase
        .from("profiles")
        .select("landing_page, avatar_path")
        .eq("id", userId)
        .maybeSingle();
      setProfile({
        ...resultat.data,
        landing_page: avatar.data?.landing_page === "/" ? "/" : "/espace/agenda",
        avatar_path: avatar.data?.avatar_path ?? "",
      });
    }
  };

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    const userId = data.user?.id;
    let role: string | null = data.user?.user_metadata?.role ?? null;
    let landingPage: "/" | "/espace/agenda" = "/";

    if (userId) {
      const resultatProfil = await supabase
        .from("profiles")
        .select("id, email, full_name, role, landing_page, avatar_path")
        .eq("id", userId)
        .maybeSingle();
      let profileRow = resultatProfil.data;

      if (!profileRow) {
        const profilBase = await supabase
          .from("profiles")
          .select("id, email, full_name, role")
          .eq("id", userId)
          .maybeSingle();
        if (profilBase.data) {
          profileRow = {
            ...profilBase.data,
            landing_page: "/espace/agenda",
            avatar_path: "",
          };
        }
      }

      if (profileRow?.role) role = profileRow.role;
      if (profileRow) {
        setProfile(profileRow as typeof profile);
        if (profileRow.role === "pro") {
          landingPage = profileRow.landing_page === "/" ? "/" : "/espace/agenda";
        }
      }
    }

    return { error, role, landingPage };
  };

  const signUp = async (
    email: string,
    password: string,
    meta?: { full_name?: string; role?: "cliente" | "pro" },
  ) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: meta },
    });
    return { error };
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (!error) {
      setUser(null);
      setProfile(null);
    }
    return { error };
  };

  const refreshProfile = async () => {
    if (user) await loadProfile(user.id);
  };

  const updateProfileCache = (
    changement: Partial<{ full_name: string | null; role: string; landing_page: "/" | "/espace/agenda"; avatar_path: string }>,
  ) => {
    setProfile((courant) => courant ? { ...courant, ...changement } : courant);
  };

  const value = {
    user,
    profile,
    loading,
    signIn,
    signUp,
    signOut,
    refreshProfile,
    updateProfileCache,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
