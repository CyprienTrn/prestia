import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import {
  Badge,
  Capsules,
  Icone,
  IconeCadenas,
  IconeChevronGauche,
  IconeCoche,
  IconeCrayon,
  IconeMail,
  boutonSecondaire,
  cx,
} from "@/components/espace/EspaceUI";
import { Champ } from "@/components/espace/Formulaire";
import { IconeCle, MethodesConnexion } from "@/components/compte/MethodesConnexion";
import { useAuth } from "@/hooks/useAuth";
import { useMonProfil } from "@/hooks/useMonProfil";
import { formatMoisAnnee } from "@/lib/affichage";
import { initialeCompte, prenomCompte, urlAvatar } from "@/lib/compte";
import { ErreurProfil, enregistrerProfil, type ChangementsProfil } from "@/lib/profilService";
import { recadrerCarre } from "@/lib/images";
import { supabase } from "@/lib/supabase";

type PageArrivee = "/" | "/espace/agenda";
type Retour = { ton: "succes" | "erreur" | "info"; texte: string };
type Reference = { nom: string; email: string; arrivee: PageArrivee };

const TAILLE_MAX = 15 * 1024 * 1024;
const ZOOM_MIN = 1;
const ZOOM_MAX = 2.5;

const emailValide = (valeur: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valeur);

/** Messages Supabase les plus courants, en français. */
function traduire(message: string) {
  const m = message.toLowerCase();
  if (m.includes("different from the old")) return "Le nouveau mot de passe doit être différent de l'actuel.";
  if (m.includes("password should be")) return "Ce mot de passe est trop court ou trop simple.";
  if (m.includes("already been registered") || m.includes("already registered") || m.includes("email_exists"))
    return "Cette adresse e-mail est déjà utilisée par un autre compte.";
  if (m.includes("rate limit")) return "Trop de tentatives en peu de temps. Réessayez dans quelques minutes.";
  if (m.includes("reauthentication") || m.includes("reauthenticate"))
    return "Par sécurité, reconnectez-vous avant de changer votre mot de passe.";
  if (m.includes("invalid") && m.includes("email")) return "Cette adresse e-mail n'est pas valide.";
  return "L'enregistrement n'a pas abouti. Vérifiez votre connexion puis réessayez.";
}

/** Robustesse indicative du mot de passe, de 0 à 4. */
function robustesse(motDePasse: string) {
  if (motDePasse.length < 6) return 0;
  let score = 1;
  if (motDePasse.length >= 10) score++;
  if (/[a-zà-ÿ]/i.test(motDePasse) && /\d/.test(motDePasse)) score++;
  if (/[^a-z0-9à-ÿ]/i.test(motDePasse) || motDePasse.length >= 14) score++;
  return Math.min(score, 4);
}
const LIBELLES_ROBUSTESSE = ["Trop court", "Correct", "Bien", "Solide", "Très solide"];

export function ComptePage() {
  const { user, loading } = useAuth();
  // Profil lu dans la table profiles et partagé avec la bulle du compte (mise à jour sans recharger).
  const { profil, definir } = useMonProfil();
  const estPro = profil.role === "pro" || user?.user_metadata?.role === "pro";

  const [reference, setReference] = useState<Reference>({ nom: "", email: "", arrivee: "/espace/agenda" });
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [arrivee, setArrivee] = useState<PageArrivee>("/espace/agenda");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [voirMotDePasse, setVoirMotDePasse] = useState(false);
  const [emailEnAttente, setEmailEnAttente] = useState<string | null>(null);

  // Photo : fichier choisi, aperçu local, cadrage. `avatarActuel` suit la photo enregistrée sans recharger le profil.
  const [photo, setPhoto] = useState<File | null>(null);
  const [apercu, setApercu] = useState("");
  const [recadrageOuvert, setRecadrageOuvert] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [retirerPhoto, setRetirerPhoto] = useState(false);
  const [avatarActuel, setAvatarActuel] = useState<string | null | undefined>(undefined);

  const [enCours, setEnCours] = useState(false);
  const [retour, setRetour] = useState<Retour | null>(null);

  // Dépend des valeurs, pas des objets : un profil rechargé à l'identique n'efface pas la saisie en cours.
  // Le formulaire se remplit dès que la session est connue : l'e-mail vient du compte, pas du profil.
  const compteCharge = !!user;
  const nomProfil = profil.nom || String(user?.user_metadata?.full_name ?? "").trim();
  const arriveeProfil = (profil.landingPage as PageArrivee | null) ?? "/espace/agenda";
  const emailCompte = user?.email ?? "";
  const emailNouveau = (user as { new_email?: string | null } | null)?.new_email ?? null;
  useEffect(() => {
    if (!compteCharge) return;
    setReference({ nom: nomProfil, email: emailCompte, arrivee: arriveeProfil });
    setNom(nomProfil);
    setEmail(emailCompte);
    setArrivee(arriveeProfil);
    setEmailEnAttente(emailNouveau);
  }, [compteCharge, nomProfil, emailCompte, arriveeProfil, emailNouveau]);

  // Libère l'aperçu local quand on quitte la page.
  const apercuRef = useRef("");
  apercuRef.current = apercu;
  useEffect(() => () => {
    if (apercuRef.current) URL.revokeObjectURL(apercuRef.current);
  }, []);

  if (loading) return <PageLoader variant="global" />;
  if (!user) return null;

  const cheminAvatar = avatarActuel === undefined ? profil.avatarPath : avatarActuel;
  const photoPrete = !!photo && !recadrageOuvert;

  /* ---------------------------------------------------------------- */
  /* État du formulaire                                                */
  /* ---------------------------------------------------------------- */

  const emailSaisi = email.trim();
  const erreurEmail = emailSaisi && !emailValide(emailSaisi) ? "Cette adresse e-mail n'est pas complète." : undefined;
  const erreurMotDePasse =
    motDePasse && motDePasse.length < 6 ? "Choisissez au moins 6 caractères." : undefined;
  const erreurConfirmation =
    confirmation && motDePasse !== confirmation ? "Les deux mots de passe ne correspondent pas." : undefined;
  const confirmationManquante = !!motDePasse && !confirmation;

  const modifie =
    nom.trim() !== reference.nom.trim() ||
    emailSaisi !== reference.email ||
    (estPro && arrivee !== reference.arrivee) ||
    !!motDePasse ||
    photoPrete ||
    retirerPhoto;
  const invalide = !emailSaisi || !!erreurEmail || !!erreurMotDePasse || !!erreurConfirmation || confirmationManquante;

  function apresModification() {
    if (retour?.ton !== "info") setRetour(null);
  }

  /* ---------------------------------------------------------------- */
  /* Photo                                                             */
  /* ---------------------------------------------------------------- */

  function choisirPhoto(event: ChangeEvent<HTMLInputElement>) {
    const fichier = event.target.files?.[0];
    event.target.value = "";
    if (!fichier) return;
    if (!fichier.type.startsWith("image/")) {
      setRetour({ ton: "erreur", texte: "Choisissez une image (JPEG, PNG ou WebP)." });
      return;
    }
    if (fichier.size > TAILLE_MAX) {
      setRetour({ ton: "erreur", texte: "Cette image dépasse 15 Mo. Choisissez une photo plus légère." });
      return;
    }
    setRetour(null);
    if (apercu) URL.revokeObjectURL(apercu);
    setPhoto(fichier);
    setApercu(URL.createObjectURL(fichier));
    setRetirerPhoto(false);
    setZoom(1);
    setPosition({ x: 0, y: 0 });
    setRecadrageOuvert(true);
  }

  function abandonnerPhoto() {
    setPhoto(null);
    setRecadrageOuvert(false);
    if (apercu) URL.revokeObjectURL(apercu);
    setApercu("");
  }

  /* ---------------------------------------------------------------- */
  /* Enregistrement                                                    */
  /* ---------------------------------------------------------------- */

  function annuler() {
    setNom(reference.nom);
    setEmail(reference.email);
    setArrivee(reference.arrivee);
    setMotDePasse("");
    setConfirmation("");
    setRetirerPhoto(false);
    abandonnerPhoto();
    setRetour(null);
  }

  async function enregistrer(event: FormEvent) {
    event.preventDefault();
    if (!user || invalide || !modifie || enCours) return;
    setEnCours(true);
    setRetour(null);
    const ancienChemin = cheminAvatar;

    try {
      // Le profil garde l'adresse actuelle tant que la nouvelle n'est pas confirmée par e-mail.
      const changements: ChangementsProfil = {
        full_name: nom.trim() || null,
        email: user.email ?? null,
      };
      if (estPro) changements.landing_page = arrivee;

      let nouveauChemin: string | null | undefined;
      if (photo) {
        const recadree = await recadrerCarre(photo, zoom, position.x, position.y);
        const chemin = `comptes/${user.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage
          .from("portfolio")
          .upload(chemin, recadree, { upsert: false, contentType: "image/jpeg" });
        if (error) throw error;
        nouveauChemin = chemin;
      } else if (retirerPhoto) {
        nouveauChemin = null;
      }
      if (nouveauChemin !== undefined) changements.avatar_path = nouveauChemin;

      // Vérifie qu'une ligne a bien été écrite (une règle d'accès bloque sans renvoyer d'erreur).
      const enregistre = await enregistrerProfil(user.id, changements);
      definir(enregistre);

      // Ancienne photo supprimée seulement une fois le profil à jour.
      if (nouveauChemin !== undefined && ancienChemin) {
        await supabase.storage.from("portfolio").remove([ancienChemin]);
      }
      if (nouveauChemin !== undefined) setAvatarActuel(nouveauChemin);
      setRetirerPhoto(false);
      abandonnerPhoto();
      setReference((r) => ({ ...r, nom: nom.trim(), arrivee }));
      setNom(nom.trim());

      if (motDePasse) {
        const { error: erreur } = await supabase.auth.updateUser({ password: motDePasse });
        if (erreur) throw erreur;
        setMotDePasse("");
        setConfirmation("");
      }

      if (emailSaisi !== reference.email) {
        const { error: erreur } = await supabase.auth.updateUser({ email: emailSaisi });
        if (erreur) throw erreur;
        setEmailEnAttente(emailSaisi);
        setEmail(reference.email);
        setRetour({
          ton: "info",
          texte: `Un lien de confirmation a été envoyé à ${emailSaisi}. Votre adresse changera une fois ce lien ouvert.`,
        });
      } else {
        setRetour({ ton: "succes", texte: "Modifications enregistrées." });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error ?? "");
      setRetour({ ton: "erreur", texte: error instanceof ErreurProfil ? message : traduire(message) });
    } finally {
      setEnCours(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Affichage                                                         */
  /* ---------------------------------------------------------------- */

  const prenom = prenomCompte(nom || reference.nom);
  const initiale = initialeCompte(nom, user.email);
  const membreDepuis = user.created_at ? formatMoisAnnee(user.created_at) : null;
  const imageAvatar = photoPrete ? apercu : retirerPhoto ? "" : urlAvatar(cheminAvatar);

  let statut: { texte: string; classe: string } | null = null;
  if (retour) {
    statut = {
      texte: retour.texte,
      classe: retour.ton === "erreur" ? "text-alerte" : retour.ton === "succes" ? "font-semibold text-sauge" : "text-ink",
    };
  } else if (confirmationManquante) {
    statut = { texte: "Confirmez votre nouveau mot de passe.", classe: "text-ink-muted" };
  } else if (modifie) {
    statut = { texte: "Modifications non enregistrées", classe: "text-ink-muted" };
  }

  return (
    <main className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-20 border-b border-line bg-raised/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[980px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="font-display text-title-2 font-semibold text-ink no-underline">
            Prestia
          </Link>
          <Link
            to={estPro ? "/espace/agenda" : "/"}
            className={cx(boutonSecondaire, "h-10 rounded-full pl-2.5 pr-4 text-small no-underline")}
          >
            <IconeChevronGauche taille={18} />
            {estPro ? "Mon espace" : "La marketplace"}
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[980px] px-4 pb-8 pt-8 sm:px-6 sm:pt-12">
        <p className="text-label font-semibold uppercase tracking-[0.2em] text-prune">Compte</p>
        <h1 className="mt-2 font-display text-title-1 text-ink sm:text-display">
          {prenom ? `Bonjour ${prenom}` : "Paramètres du compte"}
        </h1>
        <p className="mt-2 max-w-prose text-ink-muted">
          Vos informations de connexion, votre photo et la façon dont Prestia vous accueille.
        </p>

        <form onSubmit={enregistrer} noValidate className="mt-8 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
          {/* ---------- Carte d'identité ---------- */}
          <aside className="overflow-hidden rounded-lg border border-line bg-raised lg:sticky lg:top-24">
            <div className="relative h-24 bg-nude">
              <div className="absolute bottom-0 right-4 origin-bottom-right scale-[0.55] opacity-90">
                <Capsules />
              </div>
            </div>

            <div className="-mt-[72px] px-5 pb-6 text-center">
              <div className="relative mx-auto w-32">
                <Portrait image={imageAvatar} initiale={initiale} cadrage={photoPrete ? { zoom, position } : null} />
                <label
                  className="absolute -bottom-1 -right-2 flex size-10 cursor-pointer items-center justify-center rounded-full border-2 border-raised bg-prune text-on-prune shadow-card transition-transform hover:scale-105 focus-within:ring-2 focus-within:ring-prune focus-within:ring-offset-2"
                  title="Changer la photo"
                >
                  <IconeAppareil />
                  <span className="sr-only">Changer la photo</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={choisirPhoto} />
                </label>
              </div>

              <p className="mt-4 truncate font-display text-title-2 text-ink">{nom.trim() || "Votre nom"}</p>
              <p className="mt-0.5 truncate text-small text-ink-muted">{user.email}</p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <Badge ton={estPro ? "prune" : "nude"}>{estPro ? "Professionnel" : "Client"}</Badge>
                {membreDepuis && <span className="text-small text-ink-muted">depuis {membreDepuis.toLowerCase()}</span>}
              </div>

              <div className="mt-5 border-t border-line pt-4 text-small">
                {photoPrete ? (
                  <p className="text-ink">
                    Nouvelle photo prête.{" "}
                    <button type="button" className={lienDiscret} onClick={() => setRecadrageOuvert(true)}>
                      Recadrer
                    </button>{" "}
                    ·{" "}
                    <button type="button" className={lienDiscret} onClick={abandonnerPhoto}>
                      Annuler
                    </button>
                  </p>
                ) : retirerPhoto ? (
                  <p className="text-ink">
                    La photo sera retirée.{" "}
                    <button type="button" className={lienDiscret} onClick={() => setRetirerPhoto(false)}>
                      La garder
                    </button>
                  </p>
                ) : cheminAvatar ? (
                  <button
                    type="button"
                    className={lienDiscret}
                    onClick={() => {
                      apresModification();
                      setRetirerPhoto(true);
                    }}
                  >
                    Retirer la photo
                  </button>
                ) : (
                  <p className="text-ink-muted">Sans photo, votre initiale s'affiche dans votre bulle de compte.</p>
                )}
              </div>
            </div>
          </aside>

          {/* ---------- Réglages ---------- */}
          <div className="space-y-4 sm:space-y-6">
            <Section icone={<IconeCrayon />} titre="Identité" description="Ce nom accompagne votre bulle de compte et vos échanges.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Champ
                  libelle="Nom du compte"
                  value={nom}
                  autoComplete="name"
                  placeholder="Prénom Nom"
                  onChange={(event) => {
                    apresModification();
                    setNom(event.target.value);
                  }}
                />
                <Champ
                  libelle="E-mail"
                  type="email"
                  value={email}
                  autoComplete="email"
                  inputMode="email"
                  erreur={erreurEmail ?? (!emailSaisi ? "Indiquez une adresse e-mail." : undefined)}
                  aide={
                    emailSaisi !== reference.email && !erreurEmail
                      ? "Un lien de confirmation sera envoyé à cette nouvelle adresse."
                      : undefined
                  }
                  onChange={(event) => {
                    apresModification();
                    setEmail(event.target.value);
                  }}
                />
              </div>
              {emailEnAttente && emailEnAttente !== user.email && (
                <p className="mt-4 flex items-start gap-2 rounded-md bg-nude px-3 py-2.5 text-small text-ink">
                  <span className="mt-0.5 text-prune">
                    <IconeMail taille={16} />
                  </span>
                  <span>
                    Changement en attente vers <strong className="font-semibold">{emailEnAttente}</strong> : ouvrez le lien
                    reçu pour le valider.
                  </span>
                </p>
              )}
            </Section>

            <Section
              icone={<IconeCadenas />}
              titre="Mot de passe"
              description="Laissez ces champs vides pour garder votre mot de passe actuel."
              action={
                <button
                  type="button"
                  className={lienDiscret}
                  aria-pressed={voirMotDePasse}
                  onClick={() => setVoirMotDePasse((v) => !v)}
                >
                  {voirMotDePasse ? "Masquer" : "Afficher"}
                </button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Champ
                    libelle="Nouveau mot de passe"
                    type={voirMotDePasse ? "text" : "password"}
                    value={motDePasse}
                    autoComplete="new-password"
                    erreur={erreurMotDePasse}
                    onChange={(event) => {
                      apresModification();
                      setMotDePasse(event.target.value);
                    }}
                  />
                  {motDePasse && !erreurMotDePasse && <JaugeRobustesse score={robustesse(motDePasse)} />}
                </div>
                <Champ
                  libelle="Confirmation"
                  type={voirMotDePasse ? "text" : "password"}
                  value={confirmation}
                  autoComplete="new-password"
                  disabled={!motDePasse}
                  erreur={erreurConfirmation}
                  aide={
                    motDePasse && confirmation && !erreurConfirmation ? (
                      <span className="inline-flex items-center gap-1 text-sauge">
                        <IconeCoche taille={14} /> Identiques
                      </span>
                    ) : undefined
                  }
                  onChange={(event) => {
                    apresModification();
                    setConfirmation(event.target.value);
                  }}
                />
              </div>
            </Section>

            <Section
              icone={<IconeCle />}
              titre="Moyens de connexion"
              description="Les façons d'ouvrir votre compte Prestia."
            >
              <MethodesConnexion />
            </Section>

            {estPro && (
              <Section
                icone={<IconePorte />}
                titre="Après connexion"
                description="L'écran qui s'ouvre quand vous vous connectez."
              >
                <div role="radiogroup" aria-label="Page d'arrivée après connexion" className="grid gap-3 sm:grid-cols-2">
                  <ChoixArrivee
                    actif={arrivee === "/espace/agenda"}
                    titre="Mon espace professionnel"
                    description="Agenda, clients, prestations et réglages."
                    illustration={<MiniAgenda />}
                    onChoisir={() => {
                      apresModification();
                      setArrivee("/espace/agenda");
                    }}
                  />
                  <ChoixArrivee
                    actif={arrivee === "/"}
                    titre="La marketplace"
                    description="L'annuaire et la recherche des professionnels."
                    illustration={<MiniMarketplace />}
                    onChoisir={() => {
                      apresModification();
                      setArrivee("/");
                    }}
                  />
                </div>
              </Section>
            )}

            {/* Barre d'action : collée en bas d'écran sur mobile, carte flottante sur ordinateur. */}
            <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-raised px-4 py-3 sm:-mx-6 sm:px-6 lg:bottom-4 lg:mx-0 lg:rounded-md lg:border lg:shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p role="status" className={cx("min-h-[18px] max-w-md text-small", statut?.classe)}>
                  {statut?.texte}
                </p>
                <div className="ml-auto flex items-center gap-2">
                  {modifie && !enCours && (
                    <button type="button" className={boutonSecondaire} onClick={annuler}>
                      Annuler
                    </button>
                  )}
                  <Button type="submit" disabled={enCours || invalide || !modifie}>
                    {enCours ? "Enregistrement…" : "Enregistrer"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>

      {recadrageOuvert && photo && (
        <Recadrage
          apercu={apercu}
          zoom={zoom}
          position={position}
          onZoom={setZoom}
          onPosition={setPosition}
          onAnnuler={abandonnerPhoto}
          onValider={() => {
            apresModification();
            setRecadrageOuvert(false);
          }}
        />
      )}
    </main>
  );
}

/* ================================================================== */
/* Éléments de la page                                                 */
/* ================================================================== */

const lienDiscret = cx(
  "rounded-sm font-semibold text-prune underline-offset-2 transition-colors",
  "hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune",
);

type Cadrage = { zoom: number; position: { x: number; y: number } };

/** Même transformation que recadrerCarre : l'aperçu correspond à l'image enregistrée. */
const styleCadrage = ({ zoom, position }: Cadrage) => ({
  transform: `scale(${zoom}) translate(${position.x * -12}%, ${position.y * -12}%)`,
});

/** Photo de compte : une bulle ronde, comme dans l'en-tête. */
function Portrait({ image, initiale, cadrage }: { image: string; initiale: string; cadrage: Cadrage | null }) {
  return (
    <div className="aspect-square w-full overflow-hidden rounded-full border-4 border-raised bg-prune-soft shadow-card">
      {image ? (
        <img src={image} alt="" className="h-full w-full object-cover" style={cadrage ? styleCadrage(cadrage) : undefined} />
      ) : (
        <span className="flex h-full w-full items-center justify-center font-display text-[56px] font-semibold leading-none text-prune">
          {initiale}
        </span>
      )}
    </div>
  );
}

type SectionProps = { icone: ReactNode; titre: string; description: string; action?: ReactNode; children: ReactNode };

function Section({ icone, titre, description, action, children }: SectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-lg border border-line bg-raised p-4 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span aria-hidden="true" className="flex size-10 flex-none items-center justify-center rounded-t-full rounded-b-md bg-prune-soft text-prune">
          {icone}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={id} className="font-display text-title-2 text-ink">
            {titre}
          </h2>
          <p className="mt-0.5 text-small text-ink-muted">{description}</p>
        </div>
        {action && <div className="pt-1 text-small">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Quatre petites capsules qui se « vernissent » selon la robustesse. */
function JaugeRobustesse({ score }: { score: number }) {
  const couleur = score <= 1 ? "bg-corail" : score === 2 ? "bg-prune/60" : "bg-prune";
  return (
    <div className="mt-2 flex items-center gap-2" aria-live="polite">
      <span aria-hidden="true" className="flex items-end gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cx("h-3.5 w-2.5 rounded-t-full transition-colors duration-300", i < score ? couleur : "bg-nude")}
          />
        ))}
      </span>
      <span className="text-small text-ink-muted">{LIBELLES_ROBUSTESSE[score]}</span>
    </div>
  );
}

type ChoixArriveeProps = {
  actif: boolean;
  titre: string;
  description: string;
  illustration: ReactNode;
  onChoisir: () => void;
};

function ChoixArrivee({ actif, titre, description, illustration, onChoisir }: ChoixArriveeProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={actif}
      onClick={onChoisir}
      className={cx(
        "group relative flex flex-col overflow-hidden rounded-md border text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune focus-visible:ring-offset-2",
        actif ? "border-prune bg-prune-soft/60" : "border-line bg-raised hover:border-ink-muted",
      )}
    >
      <span className={cx("block border-b px-4 pt-4", actif ? "border-prune/20" : "border-line bg-surface")}>
        {illustration}
      </span>
      <span className="flex items-start gap-3 p-4">
        <span
          aria-hidden="true"
          className={cx(
            "mt-0.5 flex size-5 flex-none items-center justify-center rounded-full border-2 transition-colors",
            actif ? "border-prune bg-prune text-on-prune" : "border-line bg-raised",
          )}
        >
          {actif && <IconeCoche taille={12} />}
        </span>
        <span>
          <span className="block font-semibold text-ink">{titre}</span>
          <span className="mt-0.5 block text-small text-ink-muted">{description}</span>
        </span>
      </span>
    </button>
  );
}

/** Miniature d'agenda : une semaine, quelques rendez-vous. */
function MiniAgenda() {
  const rdv = [
    [0, 10, 22],
    [1, 26, 18],
    [2, 6, 16],
    [2, 30, 14],
    [3, 16, 24],
    [4, 4, 14],
  ];
  return (
    <svg viewBox="0 0 200 64" aria-hidden="true" className="block h-16 w-full">
      {[0, 1, 2, 3, 4].map((j) => (
        <rect key={j} x={4 + j * 39} y={4} width={34} height={60} rx={4} className="fill-raised stroke-line" />
      ))}
      {rdv.map(([j, y, h], i) => (
        <rect key={i} x={7 + j * 39} y={8 + y} width={28} height={h} rx={3} className={i % 3 === 1 ? "fill-corail" : "fill-prune"} />
      ))}
    </svg>
  );
}

/** Miniature de marketplace : des cartes coiffées d'une arche. */
function MiniMarketplace() {
  return (
    <svg viewBox="0 0 200 64" aria-hidden="true" className="block h-16 w-full">
      <rect x={4} y={4} width={192} height={10} rx={5} className="fill-raised stroke-line" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={4 + i * 49} y={20} width={43} height={44} rx={4} className="fill-raised stroke-line" />
          <path
            d={`M${12 + i * 49} 50 v-12 a13.5 13.5 0 0 1 27 0 v12 z`}
            className={i % 2 ? "fill-prune-soft" : i === 2 ? "fill-corail" : "fill-prune"}
          />
        </g>
      ))}
    </svg>
  );
}

/* ================================================================== */
/* Recadrage de la photo                                               */
/* ================================================================== */

type RecadrageProps = {
  apercu: string;
  zoom: number;
  position: { x: number; y: number };
  onZoom: (zoom: number) => void;
  onPosition: (position: { x: number; y: number } | ((p: { x: number; y: number }) => { x: number; y: number })) => void;
  onAnnuler: () => void;
  onValider: () => void;
};

const limiter = (valeur: number) => Math.max(-1, Math.min(1, valeur));
const borneZoom = (valeur: number) => Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, valeur)) * 100) / 100;

function Recadrage({ apercu, zoom, position, onZoom, onPosition, onAnnuler, onValider }: RecadrageProps) {
  const [glissement, setGlissement] = useState(false);
  const cadreRef = useRef<HTMLDivElement>(null);
  const titreId = useId();
  // La fonction d'annulation change à chaque rendu : on la lit via une référence pour n'installer l'effet qu'une fois.
  const annulerRef = useRef(onAnnuler);
  annulerRef.current = onAnnuler;

  useEffect(() => {
    cadreRef.current?.focus();
    const fermer = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") annulerRef.current();
    };
    document.addEventListener("keydown", fermer);
    const debordement = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", fermer);
      document.body.style.overflow = debordement;
    };
  }, []);

  function clavier(event: KeyboardEvent<HTMLDivElement>) {
    const pas = event.shiftKey ? 0.2 : 0.05;
    const deplacements: Record<string, [number, number]> = {
      ArrowLeft: [pas, 0],
      ArrowRight: [-pas, 0],
      ArrowUp: [0, pas],
      ArrowDown: [0, -pas],
    };
    if (deplacements[event.key]) {
      event.preventDefault();
      const [dx, dy] = deplacements[event.key];
      onPosition((p) => ({ x: limiter(p.x + dx), y: limiter(p.y + dy) }));
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      onZoom(borneZoom(zoom + 0.1));
    } else if (event.key === "-") {
      event.preventDefault();
      onZoom(borneZoom(zoom - 0.1));
    }
  }

  const cadrage = { zoom, position };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/50 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onAnnuler()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titreId}
        className="w-full max-w-md rounded-t-lg bg-raised p-5 shadow-card sm:rounded-lg sm:p-6"
      >
        <h2 id={titreId} className="font-display text-title-2 text-ink">
          Cadrez votre photo
        </h2>
        <p className="mt-1 text-small text-ink-muted">Faites glisser la photo, puis ajustez le zoom.</p>

        <div className="mt-5 flex items-end justify-center gap-5">
          <div
            ref={cadreRef}
            tabIndex={0}
            role="img"
            aria-label="Cadrage de la photo. Flèches pour déplacer, plus et moins pour zoomer."
            onKeyDown={clavier}
            className={cx(
              "relative aspect-square w-full max-w-[240px] touch-none select-none overflow-hidden rounded-full bg-nude",
              "outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-prune",
              glissement ? "cursor-grabbing" : "cursor-grab",
            )}
            onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              setGlissement(true);
            }}
            onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
              if (!glissement) return;
              onPosition((courant) => ({
                x: limiter(courant.x - event.movementX / 120),
                y: limiter(courant.y - event.movementY / 120),
              }));
            }}
            onPointerUp={() => setGlissement(false)}
            onPointerCancel={() => setGlissement(false)}
          >
            <img
              src={apercu}
              alt=""
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              className="h-full w-full select-none object-cover"
              style={styleCadrage(cadrage)}
            />
            {/* Grille des tiers, visible pendant le déplacement. */}
            <span
              aria-hidden="true"
              className={cx(
                "pointer-events-none absolute inset-0 transition-opacity duration-200",
                glissement ? "opacity-100" : "opacity-0",
              )}
              style={{
                backgroundImage:
                  "linear-gradient(to right, transparent 33.1%, rgb(255 255 255 / .55) 33.3%, transparent 33.5%, transparent 66.5%, rgb(255 255 255 / .55) 66.7%, transparent 66.9%), linear-gradient(to bottom, transparent 33.1%, rgb(255 255 255 / .55) 33.3%, transparent 33.5%, transparent 66.5%, rgb(255 255 255 / .55) 66.7%, transparent 66.9%)",
              }}
            />
          </div>

          <div className="hidden flex-none flex-col items-center gap-2 sm:flex" aria-hidden="true">
            <span className="size-14 overflow-hidden rounded-full border-2 border-raised bg-nude shadow-card">
              <img src={apercu} alt="" className="h-full w-full object-cover" style={styleCadrage(cadrage)} />
            </span>
            <span className="text-label text-ink-muted">Bulle</span>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            className={boutonRond}
            aria-label="Dézoomer"
            disabled={zoom <= ZOOM_MIN}
            onClick={() => onZoom(borneZoom(zoom - 0.1))}
          >
            <span aria-hidden="true" className="text-body-lg leading-none">−</span>
          </button>
          <label className="flex-1">
            <span className="sr-only">Zoom</span>
            <input
              type="range"
              min={ZOOM_MIN}
              max={ZOOM_MAX}
              step="0.05"
              value={zoom}
              onChange={(event) => onZoom(Number(event.target.value))}
              className="w-full accent-prune"
            />
          </label>
          <button
            type="button"
            className={boutonRond}
            aria-label="Zoomer"
            disabled={zoom >= ZOOM_MAX}
            onClick={() => onZoom(borneZoom(zoom + 0.1))}
          >
            <span aria-hidden="true" className="text-body-lg leading-none">+</span>
          </button>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onAnnuler} className={boutonSecondaire}>
            Annuler
          </button>
          <Button type="button" onClick={onValider}>
            Utiliser cette photo
          </Button>
        </div>
      </div>
    </div>
  );
}

const boutonRond = cx(
  "flex size-9 flex-none items-center justify-center rounded-full border border-line bg-raised text-ink transition-colors",
  "hover:bg-nude focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune disabled:opacity-40",
);

/* ================================================================== */
/* Icônes propres à la page                                            */
/* ================================================================== */

const IconeAppareil = () => (
  <Icone taille={18}>
    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" />
    <circle cx="12" cy="13" r="3" />
  </Icone>
);

const IconePorte = () => (
  <Icone>
    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    <path d="m10 17 5-5-5-5" />
    <path d="M15 12H3" />
  </Icone>
);
