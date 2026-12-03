import { useEffect, useState, type ChangeEvent, type PointerEvent, type ReactNode } from "react";
import {
  Badge,
  Capsules,
  IconeCadenas,
  IconeCoche,
  IconeMail,
  IconeTelechargement,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Champ, ChampSelect, ChoixMultiple, Interrupteur, ZoneTexte } from "@/components/espace/Formulaire";
import { recadrerCarre } from "@/lib/images";
import {
  exporterDonnees,
  televerserPhotoProfil,
  supprimerPhotoProfil,
  urlPhotoProfil,
  versSlug,
  type AcompteAnnulation,
  type Reglages,
  type TypeLieu,
} from "@/lib/reglagesService";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";

/* ================================================================== */
/* Constantes partagées                                                */
/* ================================================================== */

/** Préfixe affiché devant l'adresse de la page publique (route /pros/:slug). Domaine à adapter. */
export const PREFIXE_PAGE = "prestia.fr/pros/";

/** Teintes « vernis » proposées pour la page publique : toutes lisibles en texte blanc (≥ 6:1). */
export const TEINTES = [
  { nom: "Prune", valeur: "#7A2E4D" },
  { nom: "Framboise", valeur: "#9B2C5A" },
  { nom: "Bois de rose", valeur: "#8E4458" },
  { nom: "Terracotta", valeur: "#9E4A32" },
  { nom: "Sauge", valeur: "#3F6B55" },
  { nom: "Encre", valeur: "#2F4A6B" },
  { nom: "Nuit", valeur: "#2A1A24" },
] as const;

const SPECIALITES = [
  "Gel",
  "Semi-permanent",
  "Résine",
  "Polygel",
  "Capsules",
  "Nail art",
  "Manucure russe",
  "Pédicure",
  "Soins des mains",
] as const;

const LIEUX: Array<{ valeur: TypeLieu; libelle: string; aide: string }> = [
  { valeur: "salon", libelle: "Au salon", aide: "Vos clients viennent dans votre salon ou votre institut." },
  { valeur: "domicile", libelle: "Chez moi", aide: "Vous recevez à votre domicile. L'adresse n'est jamais publiée." },
  { valeur: "deplacement", libelle: "Je me déplace", aide: "Vous intervenez chez vos clients, dans un rayon défini." },
];

const ACOMPTES: Array<{ valeur: AcompteAnnulation; libelle: string; aide: string }> = [
  { valeur: "conserve", libelle: "Conservé", aide: "L'acompte vous reste acquis." },
  { valeur: "report", libelle: "Reporté", aide: "Il est déduit d'un prochain rendez-vous." },
  { valeur: "rembourse", libelle: "Remboursé", aide: "Le client est remboursée." },
];

export type SectionId = "profil" | "lieu" | "page" | "reservation" | "annulation" | "emails" | "abonnement";

export type Erreurs = Partial<Record<keyof Reglages, string>>;

export type ProprietesSection = {
  reglages: Reglages;
  maj: (changement: Partial<Reglages>) => void;
  erreurs: Erreurs;
};

/* ================================================================== */
/* Libellés                                                            */
/* ================================================================== */

export const libelleDelai = (heures: number) =>
  heures === 0 ? "jusqu'au dernier moment" : heures < 24 || heures % 24 ? `${heures} h` : heures === 24 ? "24 h" : `${heures / 24} jours`;

const libelleHorizon = (jours: number) =>
  jours === 14 ? "2 semaines" : jours % 30 === 0 ? (jours === 30 ? "1 mois" : `${jours / 30} mois`) : `${jours} jours`;

export function lieuPublic(r: Reglages) {
  const zone = [r.quartier.trim(), r.ville.trim()].filter(Boolean).join(", ") || "Votre ville";
  if (r.typeLieu === "deplacement") return `Se déplace autour de ${r.ville.trim() || "votre ville"} · ${r.rayonKm} km`;
  return zone;
}

export function phraseAnnulation(r: Reglages) {
  const base =
    r.annulationDelaiHeures === 0
      ? "Annulation gratuite jusqu'à l'heure du rendez-vous."
      : `Annulation gratuite jusqu'à ${libelleDelai(r.annulationDelaiHeures)} avant le rendez-vous.`;
  const acompte = {
    conserve: "Au-delà, l'éventuel acompte est conservé.",
    report: "Au-delà, l'éventuel acompte est reporté sur un prochain rendez-vous.",
    rembourse: "Au-delà, l'éventuel acompte est remboursé.",
  }[r.acompteAnnulation];
  return r.annulationDelaiHeures === 0 ? base : `${base} ${acompte}`;
}

/* ================================================================== */
/* Briques de mise en page                                             */
/* ================================================================== */

export function CarteSection({
  id,
  titre,
  description,
  apercu,
  children,
}: {
  id: SectionId;
  titre: string;
  description: string;
  apercu?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`titre-${id}`} className="scroll-mt-24 rounded-lg border border-line bg-raised">
      <header className="border-b border-line px-4 py-4 sm:px-6">
        <h2 id={`titre-${id}`} className="font-display text-title-2 text-ink">
          {titre}
        </h2>
        <p className="mt-1 text-small text-ink-muted">{description}</p>
      </header>
      <div className="space-y-6 px-4 py-5 sm:px-6">{children}</div>
      {apercu && (
        <div className="rounded-b-lg border-t border-line bg-surface px-4 py-4 sm:px-6">
          <p className="text-label text-ink-muted">Ce que voient vos clients</p>
          <div className="mt-2">{apercu}</div>
        </div>
      )}
    </section>
  );
}

function MentionPrivee({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md bg-nude px-4 py-3 text-small text-ink">
      <span className="mt-px flex-none text-prune">
        <IconeCadenas taille={16} />
      </span>
      <span>{children}</span>
    </p>
  );
}

/** Cartes de choix exclusif (même modèle que le type d'exception). */
function CartesChoix<T extends string>({
  libelle,
  options,
  valeur,
  onChange,
}: {
  libelle: string;
  options: Array<{ valeur: T; libelle: string; aide: string }>;
  valeur: T;
  onChange: (valeur: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={libelle} className="grid gap-2 sm:grid-cols-3">
      {options.map((option) => {
        const actif = option.valeur === valeur;
        return (
          <button
            key={option.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(option.valeur)}
            className={cx(
              "rounded-md p-3 text-left transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
              actif ? "border-2 border-prune bg-raised" : "border border-line bg-raised hover:bg-nude",
            )}
          >
            <span className="flex items-center justify-between gap-2 font-semibold text-ink">
              {option.libelle}
              {actif && (
                <span className="text-prune">
                  <IconeCoche taille={16} />
                </span>
              )}
            </span>
            <span className="mt-1 block text-small text-ink-muted">{option.aide}</span>
          </button>
        );
      })}
    </div>
  );
}

function Segments<T extends string | number>({
  libelle,
  options,
  valeur,
  onChange,
}: {
  libelle: string;
  options: Array<{ valeur: T; libelle: string }>;
  valeur: T;
  onChange: (valeur: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-small font-semibold text-ink">{libelle}</span>
      <div role="radiogroup" aria-label={libelle} className="inline-flex w-fit rounded-full bg-nude p-1">
        {options.map((option) => {
          const actif = option.valeur === valeur;
          return (
            <button
              key={String(option.valeur)}
              type="button"
              role="radio"
              aria-checked={actif}
              onClick={() => onChange(option.valeur)}
              className={cx(
                "h-9 rounded-full px-4 text-small tabular-nums transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
                actif ? "bg-raised font-semibold text-ink shadow-card" : "text-ink hover:text-prune",
              )}
            >
              {option.libelle}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Vitrine : aperçu direct de l'en-tête de la page publique            */
/* ================================================================== */

export function Vitrine({ reglages: r }: { reglages: Reglages }) {
  const nom = r.nomAtelier.trim() || "Votre atelier";
  const lieu = { salon: "Au salon", domicile: "À domicile", deplacement: "Se déplace" }[r.typeLieu];
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="relative h-28 bg-nude sm:h-32">
        {/* Capsules signature, dans la teinte choisie */}
        <div aria-hidden="true" className="absolute bottom-0 right-6 flex items-end gap-2">
          {[60, 84, 74, 52].map((hauteur, i) => (
            <span
              key={i}
              className="w-[20px] rounded-t-full transition-colors duration-300"
              style={{ height: hauteur, backgroundColor: i === 1 ? "#E07A63" : i === 3 ? `${r.teinte}33` : r.teinte }}
            />
          ))}
        </div>
        <p className="absolute left-4 top-3 text-label text-ink-muted sm:left-6">Aperçu de votre page</p>
      </div>
      <div className="relative px-4 pb-5 sm:px-6">
        <div
          aria-hidden="true"
          className="-mt-8 flex h-16 w-16 items-center justify-center rounded-full border-4 border-surface bg-raised font-display text-title-2 transition-colors"
          style={{ color: r.teinte }}
        >
          {nom.charAt(0).toUpperCase()}
        </div>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-title-1 text-ink">{nom}</p>
            <p className="text-ink-muted">Prothésiste ongulaire · {lieuPublic(r)}</p>
          </div>
          <span
            aria-hidden="true"
            className="inline-flex h-11 items-center rounded-md px-4 font-semibold text-on-prune transition-colors duration-300"
            style={{ backgroundColor: r.teinte }}
          >
            Choisir un créneau
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full border border-line bg-raised px-2.5 py-1 text-label text-ink">{lieu}</span>
          {r.specialites.slice(0, 4).map((s) => (
            <span key={s} className="rounded-full border border-line bg-raised px-2.5 py-1 text-label text-ink">
              {s}
            </span>
          ))}
          {r.specialites.length > 4 && (
            <span className="rounded-full px-1 py-1 text-label text-ink-muted">+{r.specialites.length - 4}</span>
          )}
        </div>
        {r.description.trim() && <p className="mt-3 line-clamp-2 max-w-prose text-small text-ink">{r.description}</p>}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Sections                                                            */
/* ================================================================== */

export function SectionProfil({ reglages: r, maj, erreurs, onNom, proId }: ProprietesSection & { onNom: (nom: string) => void; proId: string }) {
  const { user, profile } = useAuth();
  const [televersement, setTeleversement] = useState(false);
  const [erreurPhoto, setErreurPhoto] = useState<string | null>(null);
  const [pageArrivee, setPageArrivee] = useState<"/" | "/espace/agenda">(profile?.landing_page ?? "/espace/agenda");
  const [erreurCompte, setErreurCompte] = useState<string | null>(null);
  const [photoARecadrer, setPhotoARecadrer] = useState<File | null>(null);
  const [aperçuPhoto, setAperçuPhoto] = useState("");
  const [zoomPhoto, setZoomPhoto] = useState(1);
  const [positionPhoto, setPositionPhoto] = useState({ x: 0, y: 0 });
  const [glissementPhoto, setGlissementPhoto] = useState(false);

  useEffect(() => {
    setPageArrivee(profile?.landing_page ?? "/espace/agenda");
  }, [profile?.landing_page]);

  async function changerPageArrivee(valeur: "/" | "/espace/agenda") {
    if (!user) return;
    setPageArrivee(valeur);
    setErreurCompte(null);
    const { error } = await supabase
      .from("profiles")
      .update({ landing_page: valeur })
      .eq("id", user.id);
    if (error) setErreurCompte("La page d'arrivée n'a pas pu être enregistrée.");
  }

  function choisirPhoto(event: ChangeEvent<HTMLInputElement>) {
    const fichier = event.target.files?.[0];
    event.target.value = "";
    if (!fichier) return;
    setErreurPhoto(null);
    if (aperçuPhoto) URL.revokeObjectURL(aperçuPhoto);
    setPhotoARecadrer(fichier);
    setAperçuPhoto(URL.createObjectURL(fichier));
    setZoomPhoto(1);
    setPositionPhoto({ x: 0, y: 0 });
  }

  async function confirmerPhoto() {
    if (!photoARecadrer) return;
    setTeleversement(true);
    setErreurPhoto(null);
    try {
      const recadree = await recadrerCarre(photoARecadrer, zoomPhoto, positionPhoto.x, positionPhoto.y);
      const chemin = await televerserPhotoProfil(proId, recadree, r.photoProfilPath);
      maj({ photoProfilPath: chemin });
      setPhotoARecadrer(null);
      URL.revokeObjectURL(aperçuPhoto);
      setAperçuPhoto("");
    } catch (error) {
      setErreurPhoto(error instanceof Error ? error.message : "La photo n'a pas pu être envoyée.");
    } finally {
      setTeleversement(false);
    }
  }

  async function retirerPhotoProfil() {
    if (!r.photoProfilPath) return;
    setTeleversement(true);
    setErreurPhoto(null);
    try {
      await supprimerPhotoProfil(proId, r.photoProfilPath);
      maj({ photoProfilPath: "" });
    } catch (error) {
      setErreurPhoto(error instanceof Error ? error.message : "La photo n'a pas pu être retirée.");
    } finally {
      setTeleversement(false);
    }
  }

  return (
    <CarteSection id="profil" titre="Profil" description="Votre nom et votre présentation, en tête de votre page publique.">
      <div>
        <p className="text-small font-semibold text-ink">Photo de profil</p>
        <p className="mt-1 text-small text-ink-muted">Elle sera affichée en priorité sur votre page publique. Sans photo, votre réalisation de présentation prendra le relais.</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-prune-soft font-display text-2xl font-semibold text-prune">
            {r.photoProfilPath ? (
              <img src={urlPhotoProfil(r.photoProfilPath)} alt="" className="h-full w-full object-cover" />
            ) : (
              r.nomAtelier.charAt(0).toUpperCase() || "P"
            )}
          </div>
          <label className={cx(boutonSecondaire, "cursor-pointer")}>
            {televersement ? "Envoi…" : r.photoProfilPath ? "Changer la photo" : "Ajouter une photo"}
            <input type="file" accept="image/*" className="sr-only" onChange={choisirPhoto} disabled={televersement} />
          </label>
          {r.photoProfilPath && (
            <button type="button" className={boutonSecondaire} onClick={retirerPhotoProfil} disabled={televersement}>
              Retirer la photo
            </button>
          )}
        </div>
        {photoARecadrer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="dialog" aria-modal="true" aria-labelledby="titre-recadrage">
            <div className="w-full max-w-md rounded-lg bg-raised p-5 shadow-card">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 id="titre-recadrage" className="font-display text-title-2 text-ink">Recadrez votre photo</h3>
                  <p className="mt-1 text-small text-ink-muted">Faites glisser la photo pour choisir le cadrage.</p>
                </div>
                <button type="button" className={boutonSecondaire} onClick={() => setPhotoARecadrer(null)} disabled={televersement}>Fermer</button>
              </div>
              <div
                className={cx(
                  "mx-auto mt-4 aspect-square max-w-[300px] touch-none select-none overflow-hidden rounded-full bg-nude",
                  glissementPhoto ? "cursor-grabbing" : "cursor-grab",
                )}
                onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setGlissementPhoto(true);
                }}
                onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
                  if (!glissementPhoto) return;
                  const limiter = (valeur: number) => Math.max(-1, Math.min(1, valeur));
                  setPositionPhoto((position) => ({
                    x: limiter(position.x - event.movementX / 120),
                    y: limiter(position.y - event.movementY / 120),
                  }));
                }}
                onPointerUp={() => setGlissementPhoto(false)}
                onPointerCancel={() => setGlissementPhoto(false)}
              >
              <img
                src={aperçuPhoto}
                alt="Aperçu du recadrage"
                draggable={false}
                onDragStart={(event) => event.preventDefault()}
                className="h-full w-full select-none object-cover"
                style={{ transform: `scale(${zoomPhoto}) translate(${positionPhoto.x * -12}%, ${positionPhoto.y * -12}%)` }}
              />
              </div>
              <label className="mt-5 block text-small">
                Zoom
                <input type="range" min="1" max="2.5" step="0.05" value={zoomPhoto} onChange={(event) => setZoomPhoto(Number(event.target.value))} className="mt-1 w-full accent-prune" />
              </label>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" className={boutonSecondaire} onClick={() => setPhotoARecadrer(null)} disabled={televersement}>Annuler</button>
                <button type="button" className={boutonSecondaire} onClick={confirmerPhoto} disabled={televersement}>
                  {televersement ? "Envoi…" : "Utiliser cette photo"}
                </button>
              </div>
            </div>
          </div>
        )}
        {erreurPhoto && <p className="mt-2 text-small text-alerte" role="alert">{erreurPhoto}</p>}
      </div>
      <fieldset>
        <legend className="text-small font-semibold text-ink">Page d’arrivée après connexion</legend>
        <p className="mt-1 text-small text-ink-muted">Choisissez où vous arrivez après vous être connecté à Prestia.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {([
            { valeur: "/espace/agenda" as const, titre: "Mon espace professionnel", aide: "Agenda, clients, prestations et réglages" },
            { valeur: "/" as const, titre: "Marketplace", aide: "Annuaire et recherche des professionnels" },
          ]).map((option) => {
            const actif = pageArrivee === option.valeur;
            return (
              <button
                key={option.valeur}
                type="button"
                aria-pressed={actif}
                onClick={() => changerPageArrivee(option.valeur)}
                className={cx(
                  "rounded-md border p-4 text-left transition-colors",
                  actif ? "border-prune bg-prune-soft" : "border-line bg-raised hover:bg-nude",
                )}
              >
                <span className="flex items-center justify-between gap-3 font-semibold text-ink">
                  {option.titre}
                  {actif && <span className="text-prune"><IconeCoche taille={16} /></span>}
                </span>
                <span className="mt-1 block text-small text-ink-muted">{option.aide}</span>
              </button>
            );
          })}
        </div>
        {erreurCompte && <p className="mt-2 text-small text-alerte" role="alert">{erreurCompte}</p>}
      </fieldset>
      <Champ
        libelle="Nom de l'atelier"
        value={r.nomAtelier}
        onChange={(e) => onNom(e.target.value)}
        placeholder="Atelier Léa"
        maxLength={60}
        erreur={erreurs.nomAtelier}
      />
      <ZoneTexte
        libelle="Présentation"
        facultatif
        rows={3}
        maxLength={300}
        value={r.description}
        onChange={(e) => maj({ description: e.target.value })}
        placeholder="Poses gel, semi-permanent et nail art minimaliste. Je vous accueille sur rendez-vous uniquement."
      />
      <ChoixMultiple
        libelle="Spécialités"
        options={SPECIALITES}
        valeur={r.specialites}
        onChange={(specialites) => maj({ specialites })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3">
          <Champ
            libelle="Téléphone"
            facultatif
            type="tel"
            inputMode="tel"
            value={r.telephonePublic}
            onChange={(e) => maj({ telephonePublic: e.target.value })}
            placeholder="06 12 34 56 78"
            erreur={erreurs.telephonePublic}
          />
          <Interrupteur
            compact
            actif={r.afficherTelephone}
            onChange={(afficherTelephone) => maj({ afficherTelephone })}
            libelle="Afficher sur ma page"
          />
        </div>
        <Champ
          libelle="Instagram"
          facultatif
          value={r.instagram}
          onChange={(e) => maj({ instagram: e.target.value.replace(/\s/g, "") })}
          placeholder="@atelier.lea"
          maxLength={40}
        />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border border-dashed border-line bg-surface px-4 py-3">
        <p className="text-small text-ink-muted">Photo de profil et bannière personnalisée.</p>
        <Badge ton="prune">Bientôt</Badge>
      </div>
    </CarteSection>
  );
}

export function SectionLieu({ reglages: r, maj, erreurs }: ProprietesSection) {
  const adresseAffichee = r.typeLieu === "salon" && r.afficherAdresse && r.adresse.trim();
  return (
    <CarteSection
      id="lieu"
      titre="Lieu"
      description="Où se passent vos rendez-vous, et ce que vous choisissez d'en montrer."
      apercu={
        <p className="rounded-md border border-line bg-raised px-4 py-3 text-small">
          <span className="text-ink-muted">Lieu</span> · {lieuPublic(r)}
          {r.typeLieu !== "deplacement" &&
            (adresseAffichee ? ` — ${r.adresse.trim()}` : " — adresse exacte envoyée à la confirmation")}
        </p>
      }
    >
      <CartesChoix libelle="Type de lieu" options={LIEUX} valeur={r.typeLieu} onChange={(typeLieu) => maj({ typeLieu })} />

      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <Champ libelle="Ville" value={r.ville} onChange={(e) => maj({ ville: e.target.value })} placeholder="Tours" erreur={erreurs.ville} />
        <Champ
          libelle="Code postal"
          facultatif
          inputMode="numeric"
          value={r.codePostal}
          onChange={(e) => maj({ codePostal: e.target.value.replace(/[^\d]/g, "").slice(0, 5) })}
          placeholder="37100"
        />
      </div>

      {r.typeLieu === "deplacement" ? (
        <ChampSelect
          libelle="Zone d'intervention"
          value={r.rayonKm}
          onChange={(e) => maj({ rayonKm: Number(e.target.value) })}
          options={[5, 10, 15, 20, 30, 50].map((km) => ({ valeur: km, libelle: `${km} km autour de ${r.ville.trim() || "votre ville"}` }))}
        />
      ) : (
        <>
          <Champ
            libelle="Quartier"
            facultatif
            value={r.quartier}
            onChange={(e) => maj({ quartier: e.target.value })}
            placeholder="Tours Nord"
            aide="Affiché sur votre page à la place de l'adresse exacte."
          />
          <Champ
            libelle="Adresse exacte"
            facultatif={!(r.typeLieu === "salon" && r.afficherAdresse)}
            value={r.adresse}
            onChange={(e) => maj({ adresse: e.target.value })}
            placeholder="12 rue des Lilas"
            erreur={erreurs.adresse}
          />
          {r.typeLieu === "salon" ? (
            <Interrupteur
              actif={r.afficherAdresse}
              onChange={(afficherAdresse) => maj({ afficherAdresse })}
              libelle="Afficher l'adresse exacte sur ma page"
              description="Sinon, elle est envoyée uniquement dans l'e-mail de confirmation."
            />
          ) : (
            <MentionPrivee>
              Vous recevez chez vous : votre adresse n'apparaît jamais sur votre page. Elle est envoyée uniquement dans l'e-mail de
              confirmation, après la réservation.
            </MentionPrivee>
          )}
        </>
      )}
    </CarteSection>
  );
}

export function SectionPagePublique({
  reglages: r,
  maj,
  erreurs,
  etatSlug,
  onSlugManuel,
}: ProprietesSection & { etatSlug: "verification" | "libre" | "pris" | null; onSlugManuel: () => void }) {
  const [copie, setCopie] = useState(false);
  const lien = `${PREFIXE_PAGE}${r.slug}`;

  async function copier() {
    try {
      await navigator.clipboard.writeText(`https://${lien}`);
      setCopie(true);
      window.setTimeout(() => setCopie(false), 2000);
    } catch {
      /* presse-papiers indisponible : rien à faire */
    }
  }

  return (
    <CarteSection id="page" titre="Page publique" description="Son adresse, sa teinte et sa présence dans l'annuaire.">
      <div className="flex flex-col gap-1">
        <label htmlFor="slug" className="text-small font-semibold text-ink">
          Adresse de votre page
        </label>
        <div className="flex flex-wrap gap-2">
          <div
            className={cx(
              "flex h-12 min-w-0 flex-1 items-center rounded-sm border bg-raised transition-colors focus-within:border-prune focus-within:ring-2 focus-within:ring-prune-soft",
              erreurs.slug ? "border-alerte" : "border-line",
            )}
          >
            <span className="flex-none pl-3 text-ink-muted">{PREFIXE_PAGE}</span>
            <input
              id="slug"
              value={r.slug}
              aria-invalid={erreurs.slug ? true : undefined}
              aria-describedby="slug-aide"
              onChange={(e) => {
                onSlugManuel();
                maj({
                  slug: e.target.value
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/\p{Diacritic}/gu, "")
                    .replace(/[^a-z0-9-]/g, "-")
                    .replace(/-{2,}/g, "-")
                    .slice(0, 40),
                });
              }}
              placeholder="atelier-lea"
              className="h-full min-w-0 flex-1 bg-transparent pr-3 text-ink focus:outline-none"
            />
          </div>
          <button type="button" className={boutonSecondaire} onClick={copier} disabled={!r.slug || etatSlug === "pris"}>
            {copie ? "Lien copié" : "Copier le lien"}
          </button>
        </div>
        <p id="slug-aide" className={cx("text-small", erreurs.slug ? "text-alerte" : etatSlug === "libre" ? "text-sauge" : "text-ink-muted")} aria-live="polite">
          {erreurs.slug ??
            (etatSlug === "verification"
              ? "Vérification de la disponibilité…"
              : etatSlug === "libre"
                ? "Cette adresse est disponible."
                : "Lettres minuscules, chiffres et tirets.")}
        </p>
        {!r.slug && r.nomAtelier.trim() && (
          <button
            type="button"
            className="w-fit text-small font-semibold text-prune hover:underline"
            onClick={() => maj({ slug: versSlug(r.nomAtelier) })}
          >
            Utiliser « {versSlug(r.nomAtelier)} »
          </button>
        )}
      </div>

      {/* Teintes : des capsules de vernis */}
      <div className="flex flex-col gap-2">
        <span id="libelle-teinte" className="text-small font-semibold text-ink">
          Teinte de votre page
        </span>
        <div role="radiogroup" aria-labelledby="libelle-teinte" className="flex flex-wrap gap-3">
          {TEINTES.map((teinte) => {
            const active = r.teinte.toLowerCase() === teinte.valeur.toLowerCase();
            return (
              <button
                key={teinte.valeur}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={teinte.nom}
                onClick={() => maj({ teinte: teinte.valeur })}
                className="group flex w-14 flex-col items-center gap-1.5 rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
              >
                <span
                  className={cx(
                    "relative flex h-12 w-8 items-end justify-center rounded-b-[8px] rounded-t-full pb-2 transition-transform group-hover:-translate-y-0.5",
                    active && "ring-2 ring-ink ring-offset-2 ring-offset-raised",
                  )}
                  style={{ backgroundColor: teinte.valeur }}
                >
                  {active && (
                    <span className="text-on-prune">
                      <IconeCoche taille={14} />
                    </span>
                  )}
                </span>
                <span className={cx("text-[12px] leading-4", active ? "font-semibold text-ink" : "text-ink-muted")}>{teinte.nom}</span>
              </button>
            );
          })}
        </div>
        <p className="text-small text-ink-muted">Utilisée pour le bouton de réservation et les détails de votre page. L'aperçu en haut se met à jour.</p>
      </div>

      <Interrupteur
        actif={r.visibleAnnuaire}
        onChange={(visibleAnnuaire) => maj({ visibleAnnuaire })}
        libelle="Apparaître dans l'annuaire Prestia"
        description="Les clients vous trouvent en cherchant par ville. Votre page reste accessible par son lien dans tous les cas."
      />
    </CarteSection>
  );
}

export function SectionReservation({ reglages: r, maj }: ProprietesSection) {
  const exemples = Array.from({ length: 6 }, (_, i) => 9 * 60 + i * r.pasCreneauxMinutes);
  return (
    <CarteSection
      id="reservation"
      titre="Réservation"
      description="Les règles appliquées à chaque réservation en ligne."
      apercu={
        <div>
          <p className="text-small text-ink">
            Vos clients réservent{" "}
            {r.delaiMinHeures === 0 ? "jusqu'au dernier moment" : `au plus tard ${libelleDelai(r.delaiMinHeures)} avant`}, et jusqu'à{" "}
            {libelleHorizon(r.horizonJours)} à l'avance. Pas besoin de compte pour réserver.
          </p>
          <div className="mt-3 grid max-w-sm grid-cols-3 gap-2" aria-hidden="true">
            {exemples.map((minutes, i) => (
              <span
                key={minutes}
                className={cx(
                  "flex h-11 items-center justify-center rounded-md text-small font-semibold tabular-nums",
                  i === 1 ? "bg-nude font-normal text-ink-muted line-through" : "border border-line bg-raised text-ink",
                )}
              >
                {String(Math.floor(minutes / 60)).padStart(2, "0")}:{String(minutes % 60).padStart(2, "0")}
              </span>
            ))}
          </div>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ChampSelect
          libelle="Délai minimum"
          value={r.delaiMinHeures}
          onChange={(e) => maj({ delaiMinHeures: Number(e.target.value) })}
          options={[0, 1, 2, 4, 12, 24, 48].map((h) => ({ valeur: h, libelle: h === 0 ? "Aucun" : `${libelleDelai(h)} avant` }))}
          aide="Le temps de vous organiser avant un rendez-vous."
        />
        <ChampSelect
          libelle="Réservable jusqu'à"
          value={r.horizonJours}
          onChange={(e) => maj({ horizonJours: Number(e.target.value) })}
          options={[14, 30, 60, 90, 180].map((j) => ({ valeur: j, libelle: `${libelleHorizon(j)} à l'avance` }))}
        />
      </div>
      <Segments
        libelle="Créneaux proposés toutes les"
        valeur={r.pasCreneauxMinutes}
        onChange={(pasCreneauxMinutes) => maj({ pasCreneauxMinutes })}
        options={[15, 30, 60].map((m) => ({ valeur: m, libelle: m === 60 ? "1 h" : `${m} min` }))}
      />
      <ChampSelect
        libelle="Temps entre deux rendez-vous"
        value={r.battementMinutes}
        onChange={(e) => maj({ battementMinutes: Number(e.target.value) })}
        options={[0, 5, 10, 15, 20, 30].map((m) => ({ valeur: m, libelle: m === 0 ? "Aucun" : `${m} min` }))}
        aide="S'ajoute à la pause propre à chaque prestation. Jamais affiché à le client."
        className="sm:max-w-[50%]"
      />
    </CarteSection>
  );
}

export function SectionAnnulation({ reglages: r, maj }: ProprietesSection) {
  return (
    <CarteSection
      id="annulation"
      titre="Annulation"
      description="Votre politique, affichée avant la confirmation et rappelée dans les e-mails."
      apercu={
        <div className="rounded-md border border-line bg-raised px-4 py-3">
          <p className="text-small text-ink-muted">{phraseAnnulation(r)}</p>
          {r.politiqueTexte.trim() && <p className="mt-1 text-small text-ink-muted">{r.politiqueTexte.trim()}</p>}
          <span
            aria-hidden="true"
            className="mt-3 flex h-11 items-center justify-center rounded-md font-semibold text-on-prune"
            style={{ backgroundColor: r.teinte }}
          >
            Confirmer le rendez-vous
          </span>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ChampSelect
          libelle="Annulation gratuite"
          value={r.annulationDelaiHeures}
          onChange={(e) => maj({ annulationDelaiHeures: Number(e.target.value) })}
          options={[0, 12, 24, 48, 72].map((h) => ({
            valeur: h,
            libelle: h === 0 ? "Jusqu'à l'heure du rendez-vous" : `Jusqu'à ${libelleDelai(h)} avant`,
          }))}
        />
      </div>
      <Interrupteur
        actif={r.annulationEnLigne}
        onChange={(annulationEnLigne) => maj({ annulationEnLigne })}
        libelle="Vos clients peuvent annuler en ligne"
        description="Depuis le lien de leur e-mail de confirmation, dans le délai ci-dessus. Sinon, ils doivent vous contacter."
      />
      {r.annulationDelaiHeures > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-small font-semibold text-ink">Acompte en cas d'annulation tardive ou d'absence</span>
          <CartesChoix
            libelle="Acompte en cas d'annulation tardive ou d'absence"
            options={ACOMPTES}
            valeur={r.acompteAnnulation}
            onChange={(acompteAnnulation) => maj({ acompteAnnulation })}
          />
          <p className="text-small text-ink-muted">S'applique aux prestations pour lesquelles vous demandez un acompte.</p>
        </div>
      )}
      <ZoneTexte
        libelle="Précisions"
        facultatif
        rows={2}
        maxLength={400}
        value={r.politiqueTexte}
        onChange={(e) => maj({ politiqueTexte: e.target.value })}
        placeholder="Au-delà de 15 minutes de retard, le rendez-vous pourra être écourté."
      />
    </CarteSection>
  );
}

export function SectionEmails({ reglages: r, maj }: ProprietesSection) {
  const optionsRappel = [
    { valeur: "", libelle: "Pas de rappel" },
    { valeur: 48, libelle: "48 h avant" },
    { valeur: 24, libelle: "La veille (24 h avant)" },
    { valeur: 2, libelle: "2 h avant" },
  ];
  const nom = r.nomAtelier.trim() || "Votre atelier";
  return (
    <CarteSection
      id="emails"
      titre="E-mails et rappels"
      description="Ce que reçoivent vos clients, sans que vous ayez à y penser."
      apercu={
        <div className="overflow-hidden rounded-md border border-line bg-raised text-small">
          <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-ink-muted">
            <IconeMail taille={16} />
            <span className="truncate">
              {nom} via Prestia · {r.rappelHeures === 2 ? "Rappel : votre rendez-vous à 14:30" : "Rappel : votre rendez-vous demain à 14:30"}
            </span>
          </div>
          <div className="space-y-2 px-4 py-3 text-ink">
            <p>
              Bonjour Clara, nous vous attendons {r.rappelHeures === 2 ? "aujourd'hui" : "jeudi 26 novembre"} à 14:30 pour votre pose
              complète gel.
            </p>
            {r.messageEmails.trim() && <p className="rounded-sm bg-nude px-3 py-2">{r.messageEmails.trim()}</p>}
            <p className="text-ink-muted">{phraseAnnulation(r)}</p>
            <p className="font-semibold" style={{ color: r.teinte }}>
              {r.annulationEnLigne ? "Annuler ou déplacer mon rendez-vous" : "Me contacter pour toute modification"}
            </p>
          </div>
        </div>
      }
    >
      <div className="flex items-center justify-between gap-3 rounded-md border border-line px-4 py-3">
        <div className="min-w-0">
          <p className="font-semibold text-ink">E-mail de confirmation</p>
          <p className="text-small text-ink-muted">Envoyé dès la réservation, avec l'adresse et votre politique d'annulation.</p>
        </div>
        <Badge ton="sauge">
          <IconeCoche taille={12} />
          Toujours actif
        </Badge>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChampSelect
          libelle="Rappel"
          value={r.rappelHeures ?? ""}
          onChange={(e) => {
            const valeur = e.target.value === "" ? null : Number(e.target.value);
            maj({ rappelHeures: valeur, secondRappelHeures: valeur === null || valeur === r.secondRappelHeures ? null : r.secondRappelHeures });
          }}
          options={optionsRappel}
        />
        {r.rappelHeures !== null && (
          <ChampSelect
            libelle="Second rappel"
            facultatif
            value={r.secondRappelHeures ?? ""}
            onChange={(e) => maj({ secondRappelHeures: e.target.value === "" ? null : Number(e.target.value) })}
            options={optionsRappel
              .filter((o) => o.valeur !== r.rappelHeures)
              .map((o) => (o.valeur === "" ? { ...o, libelle: "Aucun" } : o))}
          />
        )}
      </div>
      <ZoneTexte
        libelle="Message ajouté à vos e-mails"
        facultatif
        rows={2}
        maxLength={300}
        value={r.messageEmails}
        onChange={(e) => maj({ messageEmails: e.target.value })}
        placeholder="Merci de venir sans vernis. Le parking est gratuit dans la cour."
      />
      <div className="space-y-3 border-t border-line pt-5">
        <Interrupteur
          actif={r.relancesActives}
          onChange={(relancesActives) => maj({ relancesActives })}
          libelle="Proposer de reprendre rendez-vous"
          description="Un e-mail invite le client à réserver de nouveau. Seuls ceux qui l'acceptent le reçoivent."
        />
        {r.relancesActives && (
          <ChampSelect
            libelle="Par défaut, après"
            value={r.relanceDefautSemaines}
            onChange={(e) => maj({ relanceDefautSemaines: Number(e.target.value) })}
            options={[2, 3, 4, 5, 6, 8].map((s) => ({ valeur: s, libelle: `${s} semaines` }))}
            aide="Chaque prestation peut avoir son propre délai, à régler dans Prestations."
            className="sm:max-w-[50%]"
          />
        )}
      </div>
    </CarteSection>
  );
}

export function SectionAbonnement({ proId }: { proId: string }) {
  const [etat, setEtat] = useState<"repos" | "en-cours" | "fait" | "erreur">("repos");
  const [ignorees, setIgnorees] = useState<string[]>([]);

  async function exporter() {
    setEtat("en-cours");
    try {
      const { blob, ignorees: manquantes } = await exporterDonnees(proId);
      const url = URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = `prestia-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
      lien.click();
      URL.revokeObjectURL(url);
      setIgnorees(manquantes);
      setEtat("fait");
    } catch {
      setEtat("erreur");
    }
  }

  return (
    <CarteSection id="abonnement" titre="Abonnement et données" description="Votre formule, et la maîtrise de vos données.">
      <div className="relative overflow-hidden rounded-lg bg-nude p-5 sm:p-6">
        <Capsules className="absolute -bottom-2 right-6 hidden scale-75 sm:flex" />
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-display text-title-2 text-ink">Prestia Pro</p>
          <Badge ton="prune">Bientôt</Badge>
        </div>
        <p className="mt-2 max-w-md text-small text-ink">
          La gestion de l'abonnement et des factures arrive avec l'intégration du paiement en ligne.
        </p>
      </div>

      <div>
        <h3 className="text-label text-ink-muted">Si votre abonnement s'arrête</h3>
        <ul className="mt-2 space-y-2 text-small text-ink">
          {[
            "Votre page publique n'accepte plus de nouvelles réservations.",
            "Vos rendez-vous déjà pris, vos fiches clients et vos prestations restent consultables.",
            "Vous pouvez exporter toutes vos données à tout moment, ici même.",
          ].map((texte) => (
            <li key={texte} className="flex items-start gap-2">
              <span className="mt-0.5 flex-none text-prune">
                <IconeCoche taille={16} />
              </span>
              {texte}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line px-4 py-3">
        <div className="min-w-0">
          <p className="font-semibold text-ink">Exporter mes données</p>
          <p className="text-small text-ink-muted">
            Réglages, prestations, clients, rendez-vous et congés, dans un fichier JSON. Vos clients existent aussi au format
            tableur depuis la page Clients.
          </p>
        </div>
        <button type="button" className={boutonSecondaire} onClick={exporter} disabled={etat === "en-cours"}>
          <IconeTelechargement taille={18} />
          {etat === "en-cours" ? "Préparation…" : "Télécharger"}
        </button>
      </div>
      {etat === "fait" && (
        <p className="text-small text-sauge" aria-live="polite">
          Export téléchargé.
          {ignorees.length > 0 && <span className="text-ink-muted"> Non inclus : {ignorees.join(", ")}.</span>}
        </p>
      )}
      {etat === "erreur" && (
        <p className="text-small text-alerte" role="alert">
          L'export n'a pas abouti. Réessayez dans un instant.
        </p>
      )}
    </CarteSection>
  );
}
