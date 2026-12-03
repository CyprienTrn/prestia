/**
 * Re-export du hook d'auth pour une importation simple depuis @/hooks.
 */
import { useContext } from "react";
import { AuthContext, type AuthContextType } from "@/contexts/auth-context";

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth doit être utilisé à l'intérieur d'un AuthProvider.");
  }
  return context;
}

export type { AuthContextType };