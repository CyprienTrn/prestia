import { useEffect } from "react";
import { IMAGE_PAR_DEFAUT, NOM_SITE, jsonLdTexte, urlAbsolue, type MetaPage } from "@/lib/seo";

/** Adresse du site : VITE_SITE_URL si elle est définie, sinon l'origine de la page. */
export function siteActuel() {
  const configure = import.meta.env.VITE_SITE_URL as string | undefined;
  if (configure) return configure.replace(/\/+$/, "");
  return typeof window !== "undefined" ? window.location.origin : "";
}

/** Crée ou met à jour une balise <meta> (ou <link>) marquée data-seo dans le <head>. */
function balise(selecteur: string, creer: () => HTMLElement, attribut: string, valeur: string) {
  let el = document.head.querySelector<HTMLElement>(selecteur);
  if (!el) {
    el = creer();
    el.setAttribute("data-seo", "");
    document.head.appendChild(el);
  }
  el.setAttribute(attribut, valeur);
}

const meta = (cle: "name" | "property", nom: string, contenu: string) =>
  balise(
    `meta[${cle}="${nom}"]`,
    () => {
      const m = document.createElement("meta");
      m.setAttribute(cle, nom);
      return m;
    },
    "content",
    contenu,
  );

/**
 * Titre, description, adresse canonique, Open Graph, robots et JSON-LD de la page.
 * Reprend les balises déjà posées par le pré-rendu (data-seo) au lieu de les dupliquer.
 * `null` : rien n'est modifié (page encore en chargement).
 */
export function useSeo(page: MetaPage | null) {
  const cle = page ? JSON.stringify(page) : null;

  useEffect(() => {
    if (!page) return;
    const site = siteActuel();
    const url = urlAbsolue(site, page.chemin);
    const titreCourt = page.titre.replace(new RegExp(`\\s*\\|\\s*${NOM_SITE}$`), "");

    document.title = page.titre;
    meta("name", "description", page.description);
    balise(
      'link[rel="canonical"]',
      () => {
        const l = document.createElement("link");
        l.setAttribute("rel", "canonical");
        return l;
      },
      "href",
      url,
    );
    if (page.indexable === false) meta("name", "robots", "noindex");
    else document.head.querySelector('meta[name="robots"]')?.remove();

    meta("property", "og:type", "website");
    meta("property", "og:site_name", NOM_SITE);
    meta("property", "og:locale", "fr_FR");
    meta("property", "og:title", titreCourt);
    meta("property", "og:description", page.description);
    meta("property", "og:url", url);
    meta("property", "og:image", urlAbsolue(site, page.image || IMAGE_PAR_DEFAUT));
    meta("name", "twitter:card", "summary_large_image");

    // JSON-LD : remplacé entièrement à chaque page.
    document.head.querySelectorAll('script[type="application/ld+json"][data-seo]').forEach((s) => s.remove());
    for (const objet of page.jsonLd ?? []) {
      const s = document.createElement("script");
      s.type = "application/ld+json";
      s.setAttribute("data-seo", "");
      s.textContent = jsonLdTexte(objet);
      document.head.appendChild(s);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cle` résume `page`
  }, [cle]);
}
