import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { criteresDepuisParams, parametresDe, rechercher, type Bornes, type Coordonnees, type Criteres, type ProAnnuaire } from "@/lib/marketplace";
import { chargerAnnuaire, CLE_ANNUAIRE } from "@/lib/marketplaceService";

/** Tout l'annuaire, en une requête (gardé 5 minutes). */
export function useAnnuaire() {
  return useQuery({ queryKey: CLE_ANNUAIRE, queryFn: chargerAnnuaire, staleTime: 5 * 60_000 });
}

export type Affichage = "liste" | "carte";
export type EtatLocalisation = "repos" | "recherche" | "refusee";

/** Position du visiteur, via le navigateur. */
function maPosition(): Promise<Coordonnees> {
  return new Promise((resoudre, rejeter) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return rejeter(new Error("indisponible"));
    navigator.geolocation.getCurrentPosition(
      (p) => resoudre({ lat: p.coords.latitude, lng: p.coords.longitude }),
      rejeter,
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  });
}

/** Vrai quand la media query correspond (mis à jour au redimensionnement). */
export function useMediaQuery(requete: string) {
  const lire = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(requete).matches;
  const [ok, setOk] = useState(lire);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(requete);
    const maj = () => setOk(mq.matches);
    maj();
    mq.addEventListener("change", maj);
    return () => mq.removeEventListener("change", maj);
  }, [requete]);
  return ok;
}

/**
 * Recherche dans l'annuaire : critères (repris de l'adresse /?q=Tours&lieu=domicile et tenus à jour),
 * « Autour de moi », zone de la carte, pro choisi et affichage liste / carte (téléphone).
 * Même comportement que l'application mobile.
 */
export function useRechercheAnnuaire(pros: ProAnnuaire[]) {
  const [params, setParams] = useSearchParams();
  const [criteres, setCriteres] = useState<Criteres>(() => criteresDepuisParams(Object.fromEntries(params)));
  const [depuis, setDepuis] = useState<Coordonnees | null>(null);
  const [localisation, setLocalisation] = useState<EtatLocalisation>("repos");
  const [bornes, setBornes] = useState<Bornes | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [affichage, setAffichage] = useState<Affichage>("liste");
  /** Change à chaque nouvelle recherche : la carte se recadre sur les résultats. */
  const [cadrage, setCadrage] = useState(0);

  const resultat = rechercher(pros, criteres, { depuis, bornes });

  function changer(suite: Partial<Criteres>, { recadrer = true }: { recadrer?: boolean } = {}) {
    const nouveaux = { ...criteres, ...suite };
    setCriteres(nouveaux);
    const p = new URLSearchParams();
    for (const [cle, valeur] of Object.entries(parametresDe(nouveaux))) if (valeur) p.set(cle, valeur);
    setParams(p, { replace: true, preventScrollReset: true });
    if (recadrer) setCadrage((n) => n + 1);
  }

  return {
    criteres,
    ...resultat,
    depuis,
    localisation,
    bornes,
    selection,
    affichage,
    cadrage,
    /** Aucune recherche en cours : l'accueil montre une sélection plutôt qu'une ville imposée. */
    decouverte: !criteres.texte && !depuis && !bornes,
    setSelection,
    setAffichage,
    /** Nouvelle recherche par texte : la position et la zone de la carte sont oubliées. */
    rechercherTexte(texte: string) {
      setDepuis(null);
      setBornes(null);
      setSelection(null);
      if (localisation === "refusee") setLocalisation("repos");
      changer({ texte: texte.trim(), tri: criteres.tri === "distance" ? "recommandes" : criteres.tri });
    },
    filtrer(suite: Partial<Pick<Criteres, "specialite" | "lieu" | "tri">>) {
      changer(suite, { recadrer: suite.tri === undefined });
    },
    /** Retire la spécialité et le lieu (et la zone de la carte). */
    toutRevoir() {
      setBornes(null);
      changer({ specialite: null, lieu: null });
    },
    async autourDeMoi() {
      setLocalisation("recherche");
      try {
        const position = await maPosition();
        setDepuis(position);
        setBornes(null);
        setSelection(null);
        setLocalisation("repos");
        changer({ texte: "", tri: "distance" });
      } catch {
        setLocalisation("refusee");
      }
    },
    /** « Rechercher dans cette zone » (après un déplacement de la carte). */
    chercherDansZone(zone: Bornes) {
      setBornes(zone);
      setSelection(null);
    },
    oublierZone() {
      setBornes(null);
      setCadrage((n) => n + 1);
    },
  };
}
