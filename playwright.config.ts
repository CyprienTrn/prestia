import { defineConfig, devices } from "@playwright/test";
import { lireSupabaseLocal } from "./e2e/outils/supabaseLocal";

/**
 * Tests de bout en bout : l'application tourne avec Vite sur le port 5174, branchée sur Supabase local.
 * Prérequis : Docker démarré et « npx supabase start ».
 * Les variables passées au serveur l'emportent sur vos fichiers .env : la base hébergée n'est jamais utilisée.
 */
const supabase = lireSupabaseLocal();
const PORT = 5174;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e/resultats",
  // Les parcours partagent les mêmes comptes : un seul à la fois.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "e2e/rapport", open: "never" }]],

  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    { name: "preparation", testMatch: /preparation\.setup\.ts/ },
    {
      name: "ordinateur",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["preparation"],
      testIgnore: /preparation\.setup\.ts/,
    },
    {
      // Les parcours marqués @mobile sont rejoués sur un écran de téléphone.
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      dependencies: ["preparation"],
      grep: /@mobile/,
      testIgnore: /preparation\.setup\.ts/,
    },
  ],

  webServer: {
    command: `npx vite --port ${PORT} --strictPort --mode test`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      // Noms les plus courants ; gardez celui que lit votre src/lib/supabase.ts.
      VITE_SUPABASE_URL: supabase.url,
      VITE_SUPABASE_ANON_KEY: supabase.anonKey,
      VITE_SUPABASE_PUBLISHABLE_KEY: supabase.anonKey,
      VITE_SUPABASE_KEY: supabase.anonKey,
    },
  },
});
