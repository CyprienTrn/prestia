/**
 * Faux client Supabase pour les tests unitaires et fonctionnels.
 *
 * - `rpc(nom, params)` répond avec le gestionnaire déclaré par `repondreRpc(nom, …)`.
 * - `from(table)…` enregistre la chaîne d'appels (select, eq, insert, upsert…) et répond avec
 *   le gestionnaire déclaré par `repondreTable(table, …)`.
 * - Les canaux temps réel sont simulés : `emettre(table)` déclenche les rappels `postgres_changes`.
 *
 * Tout ce qui n'a pas de gestionnaire répond `{ data: null, error: null }`.
 */

export type ErreurFactice = { message: string; code?: string };
export type Reponse<T = unknown> = { data: T | null; error: ErreurFactice | null; count?: number | null };

export type Operation = { methode: string; args: unknown[] };
export type RequeteTable = {
  table: string;
  operations: Operation[];
  /** Méthode principale : select, insert, update, upsert ou delete. */
  action: string;
  /** Valeurs passées à insert, update ou upsert. */
  valeurs: unknown;
  /** Filtres eq(colonne, valeur), réunis dans un objet. */
  filtres: Record<string, unknown>;
};

type GestionnaireRpc = (params: Record<string, unknown> | undefined) => Reponse | Promise<Reponse>;
type GestionnaireTable = (requete: RequeteTable) => Reponse | Promise<Reponse>;
type RappelChangement = (payload: { eventType: string; new: unknown; old: unknown }) => void;

export const ok = <T>(data: T): Reponse<T> => ({ data, error: null });

/** Erreur d'une fonction Supabase, comme FunctionsHttpError : la réponse HTTP est dans `context`. */
export const echecFonction = (statut: number, corps: unknown) => ({
  data: null,
  error: {
    name: "FunctionsHttpError",
    message: "Edge Function returned a non-2xx status code",
    context: new Response(corps === null ? "Not Found" : JSON.stringify(corps), { status: statut }),
  },
});
export const echec = (message: string, code?: string): Reponse => ({ data: null, error: { message, code } });

const ACTIONS = ["select", "insert", "update", "upsert", "delete"];

class Requete implements PromiseLike<Reponse> {
  private operations: Operation[] = [];
  private readonly client: SupabaseFactice;
  private readonly table: string;

  constructor(client: SupabaseFactice, table: string) {
    this.client = client;
    this.table = table;
    return new Proxy(this, {
      get: (cible, propriete, recepteur) => {
        if (propriete === "then" || propriete in cible) return Reflect.get(cible, propriete, recepteur);
        // Toute méthode de construction (eq, order, limit, maybeSingle…) est enregistrée puis chaînée.
        return (...args: unknown[]) => {
          cible.operations.push({ methode: String(propriete), args });
          return recepteur;
        };
      },
    });
  }

  private decrire(): RequeteTable {
    const principale = this.operations.find((o) => ACTIONS.includes(o.methode));
    const action = principale?.methode ?? "select";
    const filtres: Record<string, unknown> = {};
    for (const o of this.operations) if (o.methode === "eq") filtres[String(o.args[0])] = o.args[1];
    return {
      table: this.table,
      operations: [...this.operations],
      action,
      valeurs: action === "select" || action === "delete" ? undefined : principale?.args[0],
      filtres,
    };
  }

  then<R1 = Reponse, R2 = never>(
    reussite?: ((valeur: Reponse) => R1 | PromiseLike<R1>) | null,
    echecPromesse?: ((raison: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    const requete = this.decrire();
    this.client.journal.push({ type: "table", nom: this.table, requete });
    const gestionnaire = this.client.gestionnairesTables.get(this.table);
    return Promise.resolve(gestionnaire ? gestionnaire(requete) : ok(null)).then(reussite, echecPromesse);
  }
}

class CanalFactice {
  readonly rappels: Array<{ table?: string; rappel: RappelChangement }> = [];
  readonly diffusions: Array<{ evenement: string; rappel: (payload: unknown) => void }> = [];
  readonly presences: Array<() => void> = [];
  etat: Record<string, unknown[]> = {};
  /** Présence annoncée par ce canal (track / untrack). */
  suivi = false;
  options: unknown;
  readonly nom: string;
  private readonly client: SupabaseFactice;

  constructor(nom: string, client: SupabaseFactice, options?: unknown) {
    this.nom = nom;
    this.client = client;
    this.options = options;
  }

  on(type: string, filtre: Record<string, unknown>, rappel: (payload: never) => void) {
    if (type === "postgres_changes") this.rappels.push({ table: filtre.table as string | undefined, rappel: rappel as RappelChangement });
    if (type === "broadcast") this.diffusions.push({ evenement: String(filtre.event), rappel: rappel as (p: unknown) => void });
    if (type === "presence") this.presences.push(rappel as () => void);
    return this;
  }

  subscribe(rappel?: (statut: string) => void) {
    if (rappel) queueMicrotask(() => rappel("SUBSCRIBED"));
    return this;
  }

  send(message: unknown) {
    this.client.envois.push({ canal: this.nom, message });
    return Promise.resolve("ok");
  }

  track() {
    this.suivi = true;
    return Promise.resolve("ok");
  }

  untrack() {
    this.suivi = false;
    return Promise.resolve("ok");
  }

  presenceState() {
    return this.etat;
  }

  unsubscribe() {
    return Promise.resolve("ok");
  }
}

export class SupabaseFactice {
  readonly gestionnairesRpc = new Map<string, GestionnaireRpc>();
  readonly gestionnairesTables = new Map<string, GestionnaireTable>();
  readonly journal: Array<
    { type: "rpc"; nom: string; params: Record<string, unknown> | undefined } | { type: "table"; nom: string; requete: RequeteTable }
  > = [];
  /** Appels reçus par supabase.auth, dans l'ordre (à part du journal des données). */
  readonly journalAuth: Array<{ nom: string; params: unknown }> = [];
  /** Réponses des fonctions Supabase (supabase.functions.invoke), remplaçables par un test. */
  readonly gestionnairesFonctions = new Map<string, (corps: unknown) => { data: unknown; error: unknown } | Promise<{ data: unknown; error: unknown }>>();
  readonly journalFonctions: Array<{ nom: string; corps: unknown }> = [];
  /** Réponses des méthodes d'authentification (signInWithOAuth, getSession…), remplaçables par un test. */
  readonly gestionnairesAuth = new Map<string, (params: unknown) => Reponse | { data: unknown; error: ErreurFactice | null }>();
  readonly canaux: CanalFactice[] = [];
  readonly envois: Array<{ canal: string; message: unknown }> = [];
  /** Fichiers envoyés au stockage et supprimés, dans l'ordre. */
  readonly stockage: Array<{ action: "upload" | "remove"; seau: string; chemins: string[] }> = [];
  /** Réponse des envois de fichiers (remplaçable par un test). */
  reponseEnvoi: Reponse = ok({ path: "fichier" });

  /* ---------------- Configuration par les tests ---------------- */

  repondreRpc(nom: string, gestionnaire: GestionnaireRpc | Reponse) {
    this.gestionnairesRpc.set(nom, typeof gestionnaire === "function" ? gestionnaire : () => gestionnaire);
    return this;
  }

  repondreTable(table: string, gestionnaire: GestionnaireTable | Reponse) {
    this.gestionnairesTables.set(table, typeof gestionnaire === "function" ? gestionnaire : () => gestionnaire);
    return this;
  }

  /**
   * Réponse d'une fonction Supabase. `repondreFonction("paiement-stripe", { url: "…" })` pour un succès,
   * `repondreFonction("paiement-stripe", echecFonction(409, { erreur: "deja_abonne" }))` pour une erreur.
   */
  repondreFonction(nom: string, gestionnaire: ((corps: unknown) => { data: unknown; error: unknown }) | { data: unknown; error: unknown }) {
    this.gestionnairesFonctions.set(nom, typeof gestionnaire === "function" ? gestionnaire : () => gestionnaire);
    return this;
  }

  /** Appels reçus par supabase.functions.invoke. */
  appelsFonction(nom?: string) {
    return this.journalFonctions.filter((j) => !nom || j.nom === nom);
  }

  /** Réponse d'une méthode de supabase.auth (« getSession », « signInWithOAuth », « getUserIdentities »…). */
  repondreAuth(methode: string, gestionnaire: ((params: unknown) => Reponse) | Reponse) {
    this.gestionnairesAuth.set(methode, typeof gestionnaire === "function" ? gestionnaire : () => gestionnaire);
    return this;
  }

  /** Appels reçus par supabase.auth, dans l'ordre. */
  appelsAuth(methode?: string) {
    return this.journalAuth.filter((j) => !methode || j.nom === methode);
  }

  /** Appels RPC reçus, dans l'ordre. */
  appelsRpc(nom?: string) {
    return this.journal.filter((j): j is Extract<typeof j, { type: "rpc" }> => j.type === "rpc" && (!nom || j.nom === nom));
  }

  /** Requêtes reçues sur une table, dans l'ordre. */
  requetes(table?: string) {
    return this.journal
      .filter((j): j is Extract<typeof j, { type: "table" }> => j.type === "table" && (!table || j.nom === table))
      .map((j) => j.requete);
  }

  /** Canaux ouverts portant ce nom. */
  canauxNommes(nom: string) {
    return this.canaux.filter((c) => c.nom === nom);
  }

  /** Simule un message éphémère (broadcast) reçu sur un canal. */
  diffuser(nomCanal: string, evenement: string, payload: unknown) {
    for (const canal of this.canauxNommes(nomCanal)) {
      for (const d of canal.diffusions) if (d.evenement === evenement) d.rappel({ type: "broadcast", event: evenement, payload });
    }
  }

  /** Simule les personnes présentes sur un canal (clés de présence). */
  definirPresents(nomCanal: string, cles: string[]) {
    for (const canal of this.canauxNommes(nomCanal)) {
      canal.etat = Object.fromEntries(cles.map((c) => [c, [{}]]));
      for (const rappel of canal.presences) rappel();
    }
  }

  /** Simule un changement en base reçu en temps réel. */
  emettre(table: string, payload: Partial<{ eventType: string; new: unknown; old: unknown }> = {}) {
    for (const canal of this.canaux) {
      for (const { table: t, rappel } of canal.rappels) {
        if (!t || t === table) rappel({ eventType: "INSERT", new: {}, old: {}, ...payload });
      }
    }
  }

  reinitialiser() {
    this.gestionnairesRpc.clear();
    this.gestionnairesTables.clear();
    this.gestionnairesAuth.clear();
    this.gestionnairesFonctions.clear();
    this.journalFonctions.length = 0;
    this.journal.length = 0;
    this.journalAuth.length = 0;
    this.canaux.length = 0;
    this.envois.length = 0;
    this.stockage.length = 0;
    this.reponseEnvoi = ok({ path: "fichier" });
  }

  /* ---------------- Surface utilisée par l'application ---------------- */

  rpc = (nom: string, params?: Record<string, unknown>) => {
    this.journal.push({ type: "rpc", nom, params });
    const gestionnaire = this.gestionnairesRpc.get(nom);
    return Promise.resolve(gestionnaire ? gestionnaire(params) : ok(null));
  };

  from = (table: string) => new Requete(this, table);

  channel = (nom: string, options?: unknown) => {
    const canal = new CanalFactice(nom, this, options);
    this.canaux.push(canal);
    return canal;
  };

  removeChannel = (canal: CanalFactice) => {
    const i = this.canaux.indexOf(canal);
    if (i >= 0) this.canaux.splice(i, 1);
    return Promise.resolve("ok");
  };

  storage = {
    from: (seau: string) => ({
      getPublicUrl: (chemin: string) => ({ data: { publicUrl: `https://stockage.test/${seau}/${chemin}` } }),
      upload: (chemin: string) => {
        this.stockage.push({ action: "upload", seau, chemins: [chemin] });
        return Promise.resolve(this.reponseEnvoi);
      },
      remove: (chemins: string[]) => {
        this.stockage.push({ action: "remove", seau, chemins });
        return Promise.resolve(ok([]));
      },
      createSignedUrl: (chemin: string) => Promise.resolve(ok({ signedUrl: `https://stockage.test/${seau}/${chemin}?signe` })),
    }),
  };

  private appelAuth(nom: string, params: unknown, parDefaut: Reponse) {
    this.journalAuth.push({ nom, params });
    const gestionnaire = this.gestionnairesAuth.get(nom);
    return Promise.resolve(gestionnaire ? gestionnaire(params) : parDefaut);
  }

  functions = {
    invoke: async (nom: string, options?: { body?: unknown }) => {
      this.journalFonctions.push({ nom, corps: options?.body });
      const gestionnaire = this.gestionnairesFonctions.get(nom);
      // Sans réponse prévue : comme une fonction pas encore déployée (404).
      return gestionnaire ? gestionnaire(options?.body) : echecFonction(404, null);
    },
  };

  auth = {
    getUser: () => this.appelAuth("getUser", undefined, ok({ user: null })),
    getSession: () => this.appelAuth("getSession", undefined, ok({ session: null })),
    refreshSession: () => this.appelAuth("refreshSession", undefined, ok({ session: null, user: null })),
    signInWithOAuth: (params: unknown) => this.appelAuth("signInWithOAuth", params, ok({ provider: "google", url: "https://fournisseur.test" })),
    linkIdentity: (params: unknown) => this.appelAuth("linkIdentity", params, ok({ provider: "google", url: "https://fournisseur.test" })),
    unlinkIdentity: (params: unknown) => this.appelAuth("unlinkIdentity", params, ok({})),
    getUserIdentities: () => this.appelAuth("getUserIdentities", undefined, ok({ identities: [] })),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signOut: () => this.appelAuth("signOut", undefined, { data: null, error: null }),
  };
}

export const supabaseFactice = new SupabaseFactice();
