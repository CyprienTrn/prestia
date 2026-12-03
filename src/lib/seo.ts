/**
 * Référencement de Prestia : textes des balises, données structurées (schema.org), plan du site,
 * robots.txt et contenu des pages pré-rendues.
 *
 * Module pur, sans aucun import à l'exécution : il sert à la fois au site (hook useSeo)
 * et à la compilation (plugin seoPrerendu, appelé depuis vite.config.ts).
 */
import type { SemaineType } from "./exceptionsPlanningService";

export const NOM_SITE = "Prestia";
/** Image de partage par défaut (public/og-prestia.jpg, 1200 × 630). */
export const IMAGE_PAR_DEFAUT = "/og-prestia.jpg";
/** Préfixe des pages ville : /prothesiste-ongulaire/tours. */
export const CHEMIN_VILLES = "/prothesiste-ongulaire";

/* ================================================================== */
/* Types                                                               */
/* ================================================================== */

export type MetaPage = {
  /** Titre complet de l'onglet et du résultat Google. */
  titre: string;
  description: string;
  /** Chemin canonique (sans domaine, sans paramètres). */
  chemin: string;
  /** Image de partage : adresse complète ou chemin du site. */
  image?: string;
  /** false : noindex (la page reste accessible, Google ne la garde pas). */
  indexable?: boolean;
  /** Données structurées JSON-LD. */
  jsonLd?: object[];
};

/** Ce dont le référencement a besoin d'une page publique (PagePublique du site le contient). */
export type FichePourSeo = {
  slug: string;
  nomAtelier: string;
  description: string;
  specialites: string[];
  telephone: string | null;
  instagram: string;
  typeLieu: string;
  ville: string;
  quartier: string;
  adresse: string | null;
  codePostal: string | null;
  rayonKm: number | null;
  semaine: SemaineType | null;
  prestations: Array<{ nom: string; description: string; prixCentimes: number; dureeMinutes: number; categorie: string | null }>;
  realisations: Array<{ url: string; legende: string }>;
};

export type ProDeVille = {
  slug: string;
  nomAtelier: string;
  quartier: string;
  typeLieu: string;
  description: string;
  specialites: string[];
  teinte: string;
  prixMinCentimes: number | null;
  nbPrestations: number;
  /** Adresse complète de la photo, ou null. */
  photo: string | null;
};

export type VillePourSeo = {
  slug: string;
  nom: string;
  pros: ProDeVille[];
  autresVilles: Array<{ slug: string; nom: string; nombre: number }>;
};

export type PlanDuSite = {
  pros: Array<{ slug: string; villeSlug: string | null; majLe: string | null }>;
  villes: Array<{ slug: string; nom: string; nombre: number; majLe: string | null }>;
};

/* ================================================================== */
/* Outils de texte                                                     */
/* ================================================================== */

/** Espaces répétés et retours à la ligne ramenés à un espace ; les espaces insécables (prix) sont gardés. */
const espaces = (texte: string) => texte.replace(/[^\S\u00a0\u202f]+/g, " ").trim();

/** Coupe un texte au dernier mot entier avant `max` caractères (Google affiche ~155 caractères). */
export function couper(texte: string, max = 155) {
  const propre = espaces(texte);
  if (propre.length <= max) return propre;
  const coupe = propre.slice(0, max - 1);
  const dernierEspace = coupe.lastIndexOf(" ");
  return `${(dernierEspace > max * 0.6 ? coupe.slice(0, dernierEspace) : coupe).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** Même règle que slug_ville en base : « Saint-Étienne » → « saint-etienne ». */
export function slugVille(ville: string | null | undefined) {
  return (ville ?? "")
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const cheminVille = (slug: string) => `${CHEMIN_VILLES}/${slug}`;

/** Prix lisible : 4200 → « 42 € », 4250 → « 42,50 € ». */
export function euros(centimes: number) {
  const valeur = centimes / 100;
  return `${valeur.toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(valeur) ? 0 : 2, maximumFractionDigits: 2 })} €`.replace(/\s/g, "\u00a0");
}

export const lienInstagram = (compte: string) =>
  /^https?:\/\//.test(compte) ? compte : `https://www.instagram.com/${compte.replace(/^@/, "").trim()}/`;

export const titreAvecSite = (titre: string) => (titre.endsWith(`| ${NOM_SITE}`) ? titre : `${titre} | ${NOM_SITE}`);

/** Adresse complète d'un chemin du site. */
export function urlAbsolue(site: string, chemin: string) {
  if (/^https?:\/\//.test(chemin)) return chemin;
  const base = site.replace(/\/+$/, "");
  return chemin === "/" ? `${base}/` : `${base}${chemin.startsWith("/") ? "" : "/"}${chemin}`;
}

/* ================================================================== */
/* Pages à ne pas indexer                                              */
/* ================================================================== */

/** Préfixes privés ou sans intérêt pour Google : robots.txt les écarte, et la page porte « noindex ». */
export const CHEMINS_NON_INDEXES = [
  "/espace",
  "/compte",
  "/aide/demandes",
  "/messages",
  "/fidelite",
  "/emails",
  "/callback",
  "/connexion",
  "/login",
  "/register",
  "/acces-interdit",
  "/widget",
  "/apercu-signature",
  "/collaborateur",
  "/rejoindre",
] as const;

export function cheminIndexable(chemin: string) {
  const propre = chemin.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (CHEMINS_NON_INDEXES.some((p) => propre === p || propre.startsWith(`${p}/`))) return false;
  // Parcours de réservation : la page du pro est la page de référence.
  if (/^\/pros\/[^/]+\/.+/.test(propre)) return false;
  return true;
}

/* ================================================================== */
/* Métadonnées par page                                                */
/* ================================================================== */

export function metaAccueil(site: string): MetaPage {
  return {
    titre: titreAvecSite("Prothésistes ongulaires près de chez vous, réservation en ligne"),
    description:
      "Trouvez un prothésiste ongulaire près de chez vous : réalisations, tarifs et créneaux libres. Réservation en ligne, sans créer de compte.",
    chemin: "/",
    jsonLd: [
      { "@context": "https://schema.org", "@type": "WebSite", name: NOM_SITE, url: urlAbsolue(site, "/"), inLanguage: "fr-FR" },
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: NOM_SITE,
        url: urlAbsolue(site, "/"),
        logo: urlAbsolue(site, IMAGE_PAR_DEFAUT),
      },
    ],
  };
}

export function metaAide(): MetaPage {
  return {
    titre: titreAvecSite("Aide et contact"),
    description: "Questions fréquentes sur la réservation, les comptes et l'espace professionnel, et contact de l'équipe Prestia.",
    chemin: "/aide",
  };
}

const lieuDe = (f: { ville: string; quartier?: string }) =>
  f.ville ? ` à ${f.ville}${f.quartier && f.quartier.toLowerCase() !== f.ville.toLowerCase() ? ` (${f.quartier})` : ""}` : "";

export function titrePagePro(f: Pick<FichePourSeo, "nomAtelier" | "ville">) {
  return titreAvecSite(`${f.nomAtelier}, prothésiste ongulaire${f.ville ? ` à ${f.ville}` : ""}`);
}

export function descriptionPagePro(f: Pick<FichePourSeo, "nomAtelier" | "description" | "ville" | "quartier" | "prestations">) {
  const presentation = espaces(f.description);
  if (presentation.length >= 50) return couper(presentation);
  const noms = f.prestations.slice(0, 3).map((p) => p.nom.toLowerCase());
  const prix = f.prestations.map((p) => p.prixCentimes).filter((c) => c > 0);
  const offre = noms.length ? ` ${noms.join(", ").replace(/^./, (c) => c.toUpperCase())}${prix.length ? ` dès ${euros(Math.min(...prix))}` : ""}.` : "";
  return couper(`${f.nomAtelier}, prothésiste ongulaire${lieuDe(f)}.${offre} Réservation en ligne, sans créer de compte.`);
}

export const cheminPagePro = (slug: string) => `/pros/${slug.toLowerCase()}`;

export function metaPagePro(f: FichePourSeo, site: string): MetaPage {
  return {
    titre: titrePagePro(f),
    description: descriptionPagePro(f),
    chemin: cheminPagePro(f.slug),
    image: f.realisations[0]?.url,
    jsonLd: jsonLdPagePro(f, site),
  };
}

export function metaVille(v: Pick<VillePourSeo, "slug" | "nom" | "pros">, site: string): MetaPage {
  const n = v.pros.length;
  return {
    titre: titreAvecSite(`Prothésiste ongulaire à ${v.nom} : ${n} professionnel${n > 1 ? "s" : ""}`),
    description: couper(
      `${n > 1 ? `Comparez ${n} prothésistes ongulaires` : "Un prothésiste ongulaire"} à ${v.nom} : réalisations, tarifs et créneaux libres. Réservation en ligne, sans créer de compte.`,
    ),
    chemin: cheminVille(v.slug),
    image: v.pros.find((p) => p.photo)?.photo ?? undefined,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `Prothésistes ongulaires à ${v.nom}`,
        itemListElement: v.pros.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: urlAbsolue(site, cheminPagePro(p.slug)), name: p.nomAtelier })),
      },
      filAriane(site, [
        { nom: NOM_SITE, chemin: "/" },
        { nom: `Prothésistes ongulaires à ${v.nom}`, chemin: cheminVille(v.slug) },
      ]),
    ],
  };
}

/* ================================================================== */
/* Données structurées                                                 */
/* ================================================================== */

function filAriane(site: string, etapes: Array<{ nom: string; chemin: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: etapes.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.nom, item: urlAbsolue(site, e.chemin) })),
  };
}

const JOURS_SCHEMA = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.round(minutes % 60)).padStart(2, "0")}`;

/** Horaires schema.org : les jours aux plages identiques sont regroupés. */
export function horairesSchema(semaine: SemaineType | null) {
  if (!semaine) return [];
  const groupes = new Map<string, { jours: number[]; debut: number; fin: number }>();
  for (const jour of [1, 2, 3, 4, 5, 6, 0]) {
    if (!semaine.joursOuverts.includes(jour)) continue;
    const plages = semaine.plagesParJour?.[jour] ?? [{ debut: semaine.heureOuverture * 60, fin: semaine.heureFermeture * 60 }];
    for (const p of plages) {
      if (!(p.fin > p.debut)) continue;
      const cle = `${p.debut}-${p.fin}`;
      const groupe = groupes.get(cle) ?? { jours: [], debut: p.debut, fin: p.fin };
      groupe.jours.push(jour);
      groupes.set(cle, groupe);
    }
  }
  return [...groupes.values()].map((g) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: g.jours.map((j) => JOURS_SCHEMA[j]),
    opens: hhmm(g.debut),
    closes: hhmm(g.fin),
  }));
}

/** Fiche de l'atelier au format schema.org NailSalon (type dédié aux prothésistes ongulaires). */
export function jsonLdPagePro(f: FichePourSeo, site: string): object[] {
  const url = urlAbsolue(site, cheminPagePro(f.slug));
  const prix = f.prestations.map((p) => p.prixCentimes).filter((c) => c > 0);
  const horaires = horairesSchema(f.semaine);
  const salon: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "NailSalon",
    "@id": `${url}#atelier`,
    name: f.nomAtelier,
    url,
    description: descriptionPagePro(f),
    currenciesAccepted: "EUR",
  };
  if (f.realisations.length) salon.image = f.realisations.slice(0, 6).map((r) => r.url);
  if (f.telephone) salon.telephone = f.telephone;
  if (f.ville) {
    salon.address = {
      "@type": "PostalAddress",
      ...(f.adresse ? { streetAddress: f.adresse } : {}),
      ...(f.codePostal ? { postalCode: f.codePostal } : {}),
      addressLocality: f.ville,
      addressCountry: "FR",
    };
  }
  if (f.typeLieu === "deplacement" && f.ville) {
    salon.areaServed = {
      "@type": "GeoCircle",
      geoMidpoint: { "@type": "Place", name: f.ville },
      ...(f.rayonKm ? { geoRadius: `${f.rayonKm} km` } : {}),
    };
  }
  if (f.instagram) salon.sameAs = [lienInstagram(f.instagram)];
  if (prix.length) salon.priceRange = Math.min(...prix) === Math.max(...prix) ? euros(prix[0]) : `${euros(Math.min(...prix))} – ${euros(Math.max(...prix))}`;
  if (horaires.length) salon.openingHoursSpecification = horaires;
  if (f.specialites.length) salon.knowsAbout = f.specialites;
  if (f.prestations.length) {
    salon.hasOfferCatalog = {
      "@type": "OfferCatalog",
      name: "Prestations",
      itemListElement: f.prestations.map((p) => ({
        "@type": "Offer",
        price: (p.prixCentimes / 100).toFixed(2),
        priceCurrency: "EUR",
        itemOffered: {
          "@type": "Service",
          name: p.nom,
          ...(p.description ? { description: couper(p.description, 300) } : {}),
          ...(p.categorie ? { category: p.categorie } : {}),
        },
      })),
    };
  }
  const ariane = [{ nom: NOM_SITE, chemin: "/" }];
  const villeSlug = slugVille(f.ville);
  if (villeSlug) ariane.push({ nom: `Prothésistes ongulaires à ${f.ville}`, chemin: cheminVille(villeSlug) });
  ariane.push({ nom: f.nomAtelier, chemin: cheminPagePro(f.slug) });
  return [salon, filAriane(site, ariane)];
}

/* ================================================================== */
/* Lecture des fonctions SQL (compilation et site)                     */
/* ================================================================== */

type Brut = Record<string, unknown>;
const txt = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const nb = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** page_publique(slug) → fiche. `urlPhoto` donne l'adresse publique d'un fichier du portfolio. */
export function ficheDepuisRpc(donnees: Brut, urlPhoto: (chemin: string) => string): FichePourSeo {
  const page = (donnees.page ?? {}) as Brut;
  const s = (donnees.semaine ?? {}) as Brut;
  const categories = new Map(((donnees.categories as Brut[] | undefined) ?? []).map((c) => [txt(c.id), txt(c.nom ?? c.name)]));
  return {
    slug: txt(page.slug),
    nomAtelier: txt(page.nom_atelier),
    description: txt(page.description),
    specialites: Array.isArray(page.specialites) ? page.specialites.map(txt) : [],
    telephone: page.telephone ? txt(page.telephone) : null,
    instagram: txt(page.instagram),
    typeLieu: txt(page.type_lieu) || "salon",
    ville: txt(page.ville),
    quartier: txt(page.quartier),
    adresse: page.adresse ? txt(page.adresse) : null,
    codePostal: page.code_postal ? txt(page.code_postal) : null,
    rayonKm: page.rayon_km == null ? null : nb(page.rayon_km),
    semaine:
      Array.isArray(s.jours_ouverts) && s.heure_ouverture != null && s.heure_fermeture != null
        ? { joursOuverts: s.jours_ouverts.map(Number), heureOuverture: nb(s.heure_ouverture), heureFermeture: nb(s.heure_fermeture) }
        : null,
    prestations: ((donnees.prestations as Brut[] | undefined) ?? []).map((p) => ({
      nom: txt(p.nom ?? p.name),
      description: txt(p.description),
      prixCentimes: p.prix_centimes != null ? Math.round(nb(p.prix_centimes)) : Math.round(nb(p.prix) * 100),
      dureeMinutes: nb(p.duree_minutes ?? p.duree) || 60,
      categorie: txt(p.categorie) || (p.categorie_id ? categories.get(txt(p.categorie_id)) || null : null),
    })),
    realisations: ((donnees.realisations as Brut[] | undefined) ?? [])
      .filter((r) => txt(r.chemin))
      .map((r) => ({ url: urlPhoto(txt(r.chemin)), legende: txt(r.legende) })),
  };
}

export function villeDepuisRpc(donnees: Brut, urlPhoto: (chemin: string) => string): VillePourSeo {
  return {
    slug: txt(donnees.slug),
    nom: txt(donnees.nom),
    pros: ((donnees.pros as Brut[] | undefined) ?? []).map((p) => ({
      slug: txt(p.slug),
      nomAtelier: txt(p.nom_atelier),
      quartier: txt(p.quartier),
      typeLieu: txt(p.type_lieu) || "salon",
      description: txt(p.description),
      specialites: Array.isArray(p.specialites) ? p.specialites.map(txt) : [],
      teinte: txt(p.teinte) || "#7A2E4D",
      prixMinCentimes: p.prix_min_centimes == null ? null : nb(p.prix_min_centimes),
      nbPrestations: nb(p.nb_prestations),
      photo: p.photo ? urlPhoto(txt(p.photo)) : null,
    })),
    autresVilles: ((donnees.autres_villes as Brut[] | undefined) ?? []).map((v) => ({ slug: txt(v.slug), nom: txt(v.nom), nombre: nb(v.nombre) })),
  };
}

export function planDepuisRpc(donnees: Brut | null): PlanDuSite {
  const d = donnees ?? {};
  return {
    pros: ((d.pros as Brut[] | undefined) ?? []).map((p) => ({ slug: txt(p.slug), villeSlug: p.ville_slug ? txt(p.ville_slug) : null, majLe: p.maj_le ? txt(p.maj_le) : null })),
    villes: ((d.villes as Brut[] | undefined) ?? []).map((v) => ({ slug: txt(v.slug), nom: txt(v.nom), nombre: nb(v.nombre), majLe: v.maj_le ? txt(v.maj_le) : null })),
  };
}

/* ================================================================== */
/* Fichiers de la compilation : sitemap.xml et robots.txt              */
/* ================================================================== */

const echapperXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jour = (iso: string | null) => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toISOString().slice(0, 10) : null);

export function sitemapXml(site: string, plan: PlanDuSite) {
  const entrees: Array<{ chemin: string; majLe: string | null }> = [
    { chemin: "/", majLe: null },
    { chemin: "/aide", majLe: null },
    ...plan.villes.map((v) => ({ chemin: cheminVille(v.slug), majLe: v.majLe })),
    ...plan.pros.map((p) => ({ chemin: cheminPagePro(p.slug), majLe: p.majLe })),
  ];
  const lignes = entrees.map((e) => {
    const lastmod = jour(e.majLe);
    return `  <url><loc>${echapperXml(urlAbsolue(site, e.chemin))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lignes.join("\n")}\n</urlset>\n`;
}

export function robotsTxt(site: string) {
  // « /widget/ » et non « /widget » : le script public/widget.js doit rester lisible par Google.
  const interdits = CHEMINS_NON_INDEXES.map((c) => `Disallow: ${c === "/widget" ? "/widget/" : c}`);
  return ["User-agent: *", "Allow: /", ...interdits, "", `Sitemap: ${urlAbsolue(site, "/sitemap.xml")}`, ""].join("\n");
}

/* ================================================================== */
/* Pages pré-rendues                                                   */
/* ================================================================== */

export const echapperHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** JSON-LD dans une balise script, sans possibilité d'en sortir (« </script> »). */
export const jsonLdTexte = (objet: object) => JSON.stringify(objet).replace(/</g, "\\u003c");

/** Balises <head> d'une page, marquées data-seo pour que le site les reprenne au lieu de les dupliquer. */
export function balisesHead(meta: MetaPage, site: string) {
  const url = urlAbsolue(site, meta.chemin);
  const image = urlAbsolue(site, meta.image || IMAGE_PAR_DEFAUT);
  const titreCourt = meta.titre.replace(new RegExp(`\\s*\\|\\s*${NOM_SITE}$`), "");
  const lignes = [
    `<title>${echapperHtml(meta.titre)}</title>`,
    `<meta name="description" content="${echapperHtml(meta.description)}" data-seo>`,
    `<link rel="canonical" href="${echapperHtml(url)}" data-seo>`,
    meta.indexable === false ? `<meta name="robots" content="noindex" data-seo>` : "",
    `<meta property="og:type" content="website" data-seo>`,
    `<meta property="og:site_name" content="${NOM_SITE}" data-seo>`,
    `<meta property="og:locale" content="fr_FR" data-seo>`,
    `<meta property="og:title" content="${echapperHtml(titreCourt)}" data-seo>`,
    `<meta property="og:description" content="${echapperHtml(meta.description)}" data-seo>`,
    `<meta property="og:url" content="${echapperHtml(url)}" data-seo>`,
    `<meta property="og:image" content="${echapperHtml(image)}" data-seo>`,
    `<meta name="twitter:card" content="summary_large_image" data-seo>`,
    ...(meta.jsonLd ?? []).map((o) => `<script type="application/ld+json" data-seo>${jsonLdTexte(o)}</script>`),
  ];
  return lignes.filter(Boolean).join("\n    ");
}

/**
 * Insère les balises et le contenu d'une page dans index.html compilé.
 * Les balises par défaut du gabarit qui feraient doublon sont retirées.
 */
export function injecterDansGabarit(gabarit: string, head: string, corps: string) {
  let html = gabarit
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta\s+(?:name|property)="(?:description|robots|og:[^"]+|twitter:[^"]+)"[^>]*>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\s*/gi, "");
  html = html.replace(/<\/head>/i, `    ${head}\n  </head>`);
  const racine = /<div id="root">\s*<\/div>/i;
  if (!racine.test(html)) throw new Error('index.html ne contient pas <div id="root"></div>');
  return html.replace(racine, `<div id="root">${corps}</div>`);
}

/**
 * Contenu lisible de la page d'un pro, visible jusqu'au démarrage de l'application (et par tous les robots).
 * Même contenu que la page réelle : nom, présentation, prestations et tarifs.
 */
export function corpsPagePro(f: FichePourSeo) {
  const villeSlug = slugVille(f.ville);
  const prestations = f.prestations
    .map(
      (p) =>
        `<li class="flex items-baseline justify-between gap-4 border-b border-line py-3"><span><span class="font-semibold">${echapperHtml(p.nom)}</span>${
          p.description ? `<span class="block text-small text-ink-muted">${echapperHtml(couper(p.description, 140))}</span>` : ""
        }</span><span class="whitespace-nowrap">${euros(p.prixCentimes)}</span></li>`,
    )
    .join("");
  return `<main class="mx-auto max-w-[720px] px-4 py-10 text-ink">
<nav aria-label="Fil d'Ariane" class="text-small text-ink-muted"><a href="/">${NOM_SITE}</a>${
    villeSlug ? ` › <a href="${cheminVille(villeSlug)}">Prothésistes ongulaires à ${echapperHtml(f.ville)}</a>` : ""
  }</nav>
<h1 class="mt-4 font-display text-[34px] leading-tight">${echapperHtml(f.nomAtelier)}</h1>
<p class="mt-2 text-ink-muted">Prothésiste ongulaire${echapperHtml(lieuDe(f))}</p>
${f.description ? `<p class="mt-4">${echapperHtml(espaces(f.description))}</p>` : ""}
${prestations ? `<h2 class="mt-8 font-display text-title-2">Prestations et tarifs</h2><ul class="mt-2">${prestations}</ul>` : ""}
<p class="mt-8"><a href="${cheminPagePro(f.slug)}/reserver" class="inline-flex h-12 items-center rounded-full bg-prune px-6 font-semibold text-on-prune">Réserver en ligne</a></p>
</main>`;
}

export function corpsVille(v: VillePourSeo) {
  const cartes = v.pros
    .map(
      (p) =>
        `<li class="rounded-lg border border-line bg-raised p-4"><a href="${cheminPagePro(p.slug)}" class="font-semibold">${echapperHtml(p.nomAtelier)}</a>${
          p.prixMinCentimes ? `<span class="text-small text-ink-muted"> · dès ${euros(p.prixMinCentimes)}</span>` : ""
        }${p.description ? `<p class="mt-1 text-small text-ink-muted">${echapperHtml(couper(p.description, 160))}</p>` : ""}</li>`,
    )
    .join("");
  const autres = v.autresVilles.map((a) => `<li><a href="${cheminVille(a.slug)}">${echapperHtml(a.nom)}</a></li>`).join("");
  return `<main class="mx-auto max-w-[1180px] px-4 py-10 text-ink">
<nav aria-label="Fil d'Ariane" class="text-small text-ink-muted"><a href="/">${NOM_SITE}</a> › ${echapperHtml(v.nom)}</nav>
<h1 class="mt-4 font-display text-[34px] leading-tight">Prothésistes ongulaires à ${echapperHtml(v.nom)}</h1>
<ul class="mt-6 grid gap-4">${cartes}</ul>
${autres ? `<h2 class="mt-10 font-display text-title-2">Autres villes</h2><ul class="mt-2 flex flex-wrap gap-3">${autres}</ul>` : ""}
</main>`;
}
