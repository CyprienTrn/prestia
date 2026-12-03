/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Les dates sont calculées à l'heure de Paris, comme pour les utilisateurs de Prestia.
process.env.TZ = "Europe/Paris";

/**
 * Tests unitaires et fonctionnels (Vitest + Testing Library).
 * Aucun appel réseau : le client Supabase et useAuth sont remplacés dans src/tests/outils/setup.ts.
 * Les tests de la base (pgTAP) et de bout en bout (Playwright) ont leurs propres commandes.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/tests/outils/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["node_modules", "dist", "e2e", "supabase"],
    css: false,
    restoreMocks: true,
    clearMocks: true,
    testTimeout: 10_000,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "html"],
      reportsDirectory: "./couverture",
      include: [
        "src/lib/**",
        "src/hooks/**",
        "src/components/fidelite/**",
        "src/components/messagerie/**",
        "src/components/notifications/**",
        "src/components/AccountMenu.tsx",
        "src/components/espace/EspaceNav.tsx",
        "src/pages/**",
      ],
      exclude: ["src/tests/**", "src/**/*.d.ts"],
    },
  },
});
