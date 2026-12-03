import { createContext } from "react";
import type { AuthError, User } from "@supabase/supabase-js";

export type AuthContextType = {
  user: User | null;
  profile: { id: string; email: string | null; role: string; full_name: string | null; landing_page: "/" | "/espace/agenda"; avatar_path: string } | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null; role: string | null; landingPage: "/" | "/espace/agenda" }>;
  signUp: (
    email: string,
    password: string,
    meta?: { full_name?: string; role?: "cliente" | "pro" },
  ) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<{ error: AuthError | null }>;
  refreshProfile: () => Promise<void>;
  updateProfileCache: (changement: Partial<{ full_name: string | null; role: string; landing_page: "/" | "/espace/agenda"; avatar_path: string }>) => void;
  isAuthenticated: boolean;
};

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
