import type { ReactNode } from "react";
import { Icone, cx } from "@/components/espace/EspaceUI";
import { initialeCompte } from "@/lib/compte";

/* ================================================================== */
/* Dates                                                               */
/* ================================================================== */

const heure = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const jourCourt = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const dateCourte = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" });
const dateCourteAnnee = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" });
const jourLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const jourLongAnnee = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const debutJour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const ecartJours = (d: Date, maintenant = new Date()) => Math.round((debutJour(maintenant) - debutJour(d)) / 86_400_000);

export const formatHeureMessage = (iso: string) => heure.format(new Date(iso));

/** Dans la liste : « 14:32 », « Hier », « lun. », « 12/11 », « 12/11/25 ». */
export function formatDateListe(iso: string) {
  const d = new Date(iso);
  const ecart = ecartJours(d);
  if (ecart <= 0) return heure.format(d);
  if (ecart === 1) return "Hier";
  if (ecart < 7) return jourCourt.format(d);
  return d.getFullYear() === new Date().getFullYear() ? dateCourte.format(d) : dateCourteAnnee.format(d);
}

/** Séparateur du fil : « Aujourd'hui », « Hier », « samedi 15 novembre ». */
export function formatJourFil(iso: string) {
  const d = new Date(iso);
  const ecart = ecartJours(d);
  if (ecart <= 0) return "Aujourd'hui";
  if (ecart === 1) return "Hier";
  return d.getFullYear() === new Date().getFullYear() ? jourLong.format(d) : jourLongAnnee.format(d);
}

/** « de Léa », « d'Atelier Cyp », « d'Inès » : élision devant une voyelle. */
export const deNom = (nom: string) => (/^[aeiouyàâäéèêëîïôöûüœ]/i.test(nom) ? `d'${nom}` : `de ${nom}`);

export const memeJour = (a: string, b: string) => debutJour(new Date(a)) === debutJour(new Date(b));

/* ================================================================== */
/* Avatar en arche                                                     */
/* ================================================================== */

type AvatarProps = {
  nom: string;
  url?: string;
  teinte?: string | null;
  taille?: "s" | "m" | "l" | "xl";
  enLigne?: boolean;
};

const TAILLES = {
  s: "size-7 text-[12px]",
  m: "size-10 text-body",
  l: "size-12 text-body-lg",
  xl: "size-20 text-title-1",
};

/** Bas de l'arche, quand il n'y a pas de photo. */
const BASES_ARCHE = { s: "rounded-b-[6px]", m: "rounded-b-[8px]", l: "rounded-b-[10px]", xl: "rounded-b-[14px]" };

/** Photo dans une bulle ronde ; sans photo, initiale dans l'arche signature, colorée par la teinte du professionnel. */
export function Avatar({ nom, url, teinte, taille = "m", enLigne }: AvatarProps) {
  return (
    <span className="relative inline-flex flex-none">
      <span
        aria-hidden="true"
        className={cx(
          "flex justify-center overflow-hidden font-display font-semibold leading-none",
          TAILLES[taille],
          url
            ? "rounded-full"
            : cx("items-end rounded-t-full", BASES_ARCHE[taille], taille === "s" ? "pb-1" : taille === "xl" ? "pb-3" : "pb-1.5"),
          !url && !teinte && "bg-prune-soft text-prune",
        )}
        style={!url && teinte ? { backgroundColor: `${teinte}26`, color: teinte } : undefined}
      >
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initialeCompte(nom)}
      </span>
      {enLigne && (
        <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-raised bg-sauge">
          <span className="sr-only">En ligne</span>
        </span>
      )}
    </span>
  );
}

/* ================================================================== */
/* Texte des messages                                                  */
/* ================================================================== */

const LIEN = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/g;

/** Typographie française : espace insécable avant « ? ! : ; » et à l'intérieur des guillemets. */
const insecables = (texte: string) =>
  texte.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

/** Texte brut avec liens cliquables (jamais de HTML injecté). */
export function TexteAvecLiens({ texte, classeLien }: { texte: string; classeLien: string }) {
  const morceaux: ReactNode[] = [];
  let dernier = 0;
  for (const correspondance of texte.matchAll(LIEN)) {
    const debut = correspondance.index ?? 0;
    if (debut > dernier) morceaux.push(insecables(texte.slice(dernier, debut)));
    const url = correspondance[0];
    morceaux.push(
      <a
        key={debut}
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className={classeLien}
        onClick={(event) => event.stopPropagation()}
      >
        {url.replace(/^https?:\/\/(www\.)?/, "")}
      </a>,
    );
    dernier = debut + url.length;
  }
  if (dernier < texte.length) morceaux.push(insecables(texte.slice(dernier)));
  return <>{morceaux}</>;
}

/** Un à trois emojis seuls : affichés en grand, sans bulle. */
export function estEmojiSeul(texte: string) {
  const t = texte.trim();
  if (!t || t.length > 24) return false;
  if (!/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Emoji_Component}|\u200D|\uFE0F|\s)+$/u.test(t)) return false;
  // Les chiffres, # et * sont des « composants d'emoji » : il faut au moins un vrai pictogramme.
  const pictogrammes = (t.match(/\p{Extended_Pictographic}/gu) ?? []).length;
  return pictogrammes >= 1 && pictogrammes <= 3;
}

/* ================================================================== */
/* Icônes                                                              */
/* ================================================================== */

export const IconeEnvoyer = () => (
  <Icone>
    <path d="M12 19V5" />
    <path d="m5 12 7-7 7 7" />
  </Icone>
);

export const IconeMessage = ({ taille = 20 }: { taille?: number }) => (
  <Icone taille={taille}>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
  </Icone>
);

export const IconePlusActions = () => (
  <Icone>
    <circle cx="5" cy="12" r="1" />
    <circle cx="12" cy="12" r="1" />
    <circle cx="19" cy="12" r="1" />
  </Icone>
);

export const IconeDrapeau = ({ taille = 16 }: { taille?: number }) => (
  <Icone taille={taille}>
    <path d="M5 21V4" />
    <path d="M5 4h11l-2 4 2 4H5" />
  </Icone>
);

export const IconeBloquer = ({ taille = 16 }: { taille?: number }) => (
  <Icone taille={taille}>
    <circle cx="12" cy="12" r="9" />
    <path d="m5.6 5.6 12.8 12.8" />
  </Icone>
);

export const IconeCopier = ({ taille = 16 }: { taille?: number }) => (
  <Icone taille={taille}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </Icone>
);

export const IconeFlecheBas = () => (
  <Icone taille={16}>
    <path d="M12 5v14" />
    <path d="m19 12-7 7-7-7" />
  </Icone>
);
