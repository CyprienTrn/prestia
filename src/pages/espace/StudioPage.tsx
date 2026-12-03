import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EtatCarte, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { Champ } from "@/components/espace/Formulaire";
import { Button } from "@/components/ui/Button";
import { PageLoader } from "@/components/ui/PageLoader";
import { ApercuVisuel } from "@/components/studio/ApercuVisuel";
import { ChoixPhoto, type PhotoChoisie } from "@/components/studio/ChoixPhoto";
import { useHistorique } from "@/components/studio/Controles";
import { Miniature } from "@/components/studio/Miniature";
import { PanneauLibre, type CiblePhoto } from "@/components/studio/PanneauLibre";
import { PanneauRapide, type Comptes } from "@/components/studio/PanneauRapide";
import { useMyPro } from "@/hooks/useMyPro";
import { useTitle } from "@/hooks/useTitle";
import { FORMATS, imageVide, lireDocument, majCalque, memeDocument, mettreEnPageCarte, nettoyerPseudo, nomFichier, prestationsDeLaCarte, pseudosVides, type DocumentVisuel, type DonneesVisuel, type TypeVisuel } from "@/lib/studio";
import { creerDocument, paletteDe, reglagesParDefaut, type ReglagesRapides } from "@/lib/studioModeles";
import { ErreurExport, chargerImages, chargerPolices, chargerSources, exporterVisuel, mesureurDe, partageDisponible, partager, sourcesDuDocument, telecharger, type Images } from "@/lib/studioRendu";
import {
  ErreurStudio,
  cleModeles,
  cleStudio,
  donneesStudio,
  enregistrerInstagramCliente,
  enregistrerModele,
  listModeles,
  supprimerModele,
  type DonneesStudio,
  type ModeleEnregistre,
} from "@/lib/studioService";

/** Espace pro : Studio (route /espace/studio?type=carte|photo&photo=<id de réalisation>). */
export function StudioPage() {
  useTitle("Studio");
  const pro = useMyPro();
  const proId = pro.data?.id;
  const slug = (pro.data as { slug?: string } | undefined)?.slug;
  const donnees = useQuery({ queryKey: cleStudio(proId ?? ""), queryFn: () => donneesStudio(proId!, slug), enabled: !!proId });
  const [params, setParams] = useSearchParams();
  const type = params.get("type") === "carte" || params.get("type") === "photo" ? (params.get("type") as TypeVisuel) : null;

  if (pro.isLoading || donnees.isLoading) return <PageLoader variant="global" pleinEcran={false} />;
  if (pro.error || donnees.error || !proId || !donnees.data) {
    return (
      <main className="px-4 py-16 sm:px-6">
        <EtatCarte ton="alerte" titre="Le Studio n'a pas pu s'ouvrir">
          {donnees.error instanceof Error ? donnees.error.message : "Réessayez dans un instant."}
        </EtatCarte>
      </main>
    );
  }
  if (!type) return <Accueil donnees={donnees.data} onChoisir={(t) => setParams({ type: t })} />;
  return <Studio key={type} type={type} proId={proId} donnees={donnees.data} photoDemandee={params.get("photo")} onType={(t) => setParams({ type: t })} />;
}

/* ================================================================== */
/* Accueil : que créer ?                                               */
/* ================================================================== */

function Accueil({ donnees, onChoisir }: { donnees: DonneesStudio; onChoisir: (t: TypeVisuel) => void }) {
  const donneesVisuel: DonneesVisuel = { nomAtelier: donnees.nomAtelier, instagramAtelier: donnees.instagram, instagramCliente: "", prestations: donnees.prestations };
  const photo = donnees.photos[0]?.url ?? null;
  const exemples = useMemo(
    () => ({
      carte: creerDocument("carte", reglagesParDefaut("carte", donnees.nomAtelier), donnees.teinte),
      photo: creerDocument("photo", reglagesParDefaut("photo", donnees.nomAtelier, photo), donnees.teinte),
    }),
    [donnees, photo],
  );
  const [images, setImages] = useState<Images>(new Map());
  useEffect(() => {
    let actif = true;
    void chargerImages(exemples.photo).then((i) => actif && setImages(i));
    return () => {
      actif = false;
    };
  }, [exemples]);

  const choix: Array<{ type: TypeVisuel; titre: string; texte: string }> = [
    { type: "carte", titre: "Votre carte des prestations", texte: "Vos prestations et vos prix, prêts à publier ou à épingler en story." },
    { type: "photo", titre: "La photo d'une pose", texte: "Une photo de cliente mise en valeur, avec votre @ et le sien." },
  ];
  return (
    <main className="mx-auto max-w-[960px] px-4 py-8 sm:px-6 lg:py-12">
      <p className="text-label uppercase tracking-[0.14em] text-prune">Studio</p>
      <h1 className="mt-1 font-display text-title-1 text-ink">Créez vos visuels Instagram et TikTok</h1>
      <p className="mt-2 max-w-[620px] text-ink-muted">Choisissez un modèle, ajustez en quelques secondes, ou composez librement. L'image est prête à publier.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {choix.map((c) => (
          <button
            key={c.type}
            type="button"
            onClick={() => onChoisir(c.type)}
            className="group grid grid-cols-[110px_minmax(0,1fr)] items-center gap-5 rounded-lg border border-line bg-raised p-5 text-left transition-colors hover:border-prune focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-prune"
          >
            <span className="overflow-hidden rounded-md shadow-card">
              <Miniature doc={exemples[c.type]} donnees={donneesVisuel} images={images} largeur={110} />
            </span>
            <span>
              <span className="block font-display text-title-2 text-ink">{c.titre}</span>
              <span className="mt-1 block text-small text-ink-muted">{c.texte}</span>
              <span className="mt-3 inline-block text-small font-semibold text-prune group-hover:underline">Commencer</span>
            </span>
          </button>
        ))}
      </div>
    </main>
  );
}

/* ================================================================== */
/* Studio                                                              */
/* ================================================================== */

type Mode = "rapide" | "libre";
type Brouillon = { mode: Mode; reglages: ReglagesRapides; doc: unknown };
const cleBrouillon = (proId: string, type: TypeVisuel) => `prestia-studio-${proId}-${type}`;

function lireBrouillon(proId: string, type: TypeVisuel): { mode: Mode; reglages: ReglagesRapides; doc: DocumentVisuel } | null {
  try {
    const brut = JSON.parse(localStorage.getItem(cleBrouillon(proId, type)) ?? "null") as Brouillon | null;
    const doc = brut ? lireDocument(brut.doc) : null;
    if (!brut || !doc || doc.type !== type) return null;
    return { mode: brut.mode === "libre" ? "libre" : "rapide", reglages: brut.reglages, doc };
  } catch {
    return null;
  }
}

function Studio({ type, proId, donnees, photoDemandee, onType }: { type: TypeVisuel; proId: string; donnees: DonneesStudio; photoDemandee: string | null; onType: (t: TypeVisuel) => void }) {
  const queryClient = useQueryClient();
  const photoInitiale = donnees.photos.find((p) => p.id === photoDemandee) ?? (type === "photo" ? donnees.photos.find((p) => p.clienteId) ?? donnees.photos[0] : null) ?? null;
  const [depart] = useState(() => {
    const brouillon = photoDemandee ? null : lireBrouillon(proId, type);
    if (brouillon) return { ...brouillon, repris: true };
    const reglages = reglagesParDefaut(type, donnees.nomAtelier, type === "carte" ? null : (photoInitiale?.url ?? null));
    if (type === "photo" && photoInitiale?.legende) reglages.legende = photoInitiale.legende;
    if (type === "carte") reglages.photo = donnees.photos[0]?.url ?? null;
    return { mode: "rapide" as Mode, reglages, doc: creerDocument(type, reglages, donnees.teinte), repris: false };
  });
  const [mode, setMode] = useState<Mode>(depart.mode);
  const [reglages, setReglages] = useState<ReglagesRapides>(depart.reglages);
  const historique = useHistorique<DocumentVisuel>(depart.doc);
  const [repris, setRepris] = useState(depart.repris);
  const [selection, setSelection] = useState<string | null>(null);
  const [cible, setCible] = useState<{ rapide: "photo" | "photo2" } | CiblePhoto | null>(null);
  const [confirmerRapide, setConfirmerRapide] = useState(false);

  // Le document affiché : en mode rapide, le modèle rempli ; en mode libre, celui qu'on compose.
  const docRapide = useMemo(() => creerDocument(type, reglages, donnees.teinte), [type, reglages, donnees.teinte]);
  const doc = mode === "rapide" ? docRapide : historique.present;

  /* ---------------- Comptes Instagram ---------------- */
  const [atelier, setAtelier] = useState(donnees.instagram);
  const [clienteId, setClienteId] = useState<string | null>(type === "photo" ? (photoInitiale?.clienteId ?? null) : null);
  const ficheCliente = donnees.clientes.find((c) => c.id === clienteId) ?? null;
  const [cliente, setCliente] = useState(ficheCliente?.instagram ?? "");
  const [memorisation, setMemorisation] = useState<Comptes["memorisation"]>("repos");
  const changerCliente = (id: string | null) => {
    setClienteId(id);
    setCliente(donnees.clientes.find((c) => c.id === id)?.instagram ?? "");
    setMemorisation("repos");
  };
  const comptes: Comptes = {
    atelier,
    onAtelier: setAtelier,
    atelierDeReglages: !!donnees.instagram && nettoyerPseudo(atelier) === donnees.instagram,
    cliente,
    onCliente: (v) => {
      setCliente(v);
      setMemorisation("repos");
    },
    clienteId,
    onClienteId: changerCliente,
    clienteAMemoriser: !!clienteId && nettoyerPseudo(cliente) !== (ficheCliente?.instagram ?? ""),
    memorisation,
    onMemoriser: async () => {
      if (!clienteId) return;
      setMemorisation("envoi");
      try {
        const compte = await enregistrerInstagramCliente(clienteId, cliente);
        queryClient.setQueryData<DonneesStudio>(cleStudio(proId), (d) => (d ? { ...d, clientes: d.clientes.map((c) => (c.id === clienteId ? { ...c, instagram: compte } : c)) } : d));
        setCliente(compte);
        setMemorisation("fait");
      } catch {
        setMemorisation("erreur");
      }
    },
  };
  const donneesVisuel: DonneesVisuel = useMemo(
    () => ({ nomAtelier: donnees.nomAtelier, instagramAtelier: atelier, instagramCliente: cliente, prestations: donnees.prestations }),
    [donnees.nomAtelier, donnees.prestations, atelier, cliente],
  );

  /* ---------------- Images et polices ---------------- */
  const [images, setImages] = useState<Images>(new Map());
  const [versionPolices, setVersionPolices] = useState(0);
  const sources = JSON.stringify([doc.fond.image?.source, ...doc.calques.map((c) => (c.type === "image" ? c.image.source : null)), reglages.photo, reglages.photo2]);
  useEffect(() => {
    let actif = true;
    // Celles du visuel, et les photos choisies (pour les miniatures des modèles).
    void chargerSources([...sourcesDuDocument(doc), reglages.photo, reglages.photo2]).then((i) => actif && setImages(i));
    return () => {
      actif = false;
    };
    // Les images ne dépendent que des adresses utilisées.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources]);
  const polices = JSON.stringify(doc.calques.map((c) => (c.type === "carte" ? c.carte.police + c.carte.policePrix : "style" in c ? c.style.police : "")));
  useEffect(() => {
    let actif = true;
    void chargerPolices(doc).then(() => actif && setVersionPolices((v) => v + 1));
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polices]);

  /* ---------------- Brouillon gardé sur l'appareil ---------------- */
  useEffect(() => {
    const minuteur = window.setTimeout(() => {
      try {
        localStorage.setItem(cleBrouillon(proId, type), JSON.stringify({ mode, reglages, doc } satisfies Brouillon));
      } catch {
        /* stockage plein ou refusé : tant pis */
      }
    }, 400);
    return () => window.clearTimeout(minuteur);
  }, [proId, type, mode, reglages, doc]);

  function repartirDeZero() {
    const r = reglagesParDefaut(type, donnees.nomAtelier, type === "carte" ? (donnees.photos[0]?.url ?? null) : (photoInitiale?.url ?? null));
    setReglages(r);
    historique.remplacer(creerDocument(type, r, donnees.teinte));
    setMode("rapide");
    setSelection(null);
    setRepris(false);
  }

  /* ---------------- Modes ---------------- */
  function passerEnLibre() {
    historique.remplacer(docRapide);
    setMode("libre");
  }
  function passerEnRapide() {
    if (!memeDocument(historique.present, docRapide) && !confirmerRapide) {
      setConfirmerRapide(true);
      return;
    }
    setConfirmerRapide(false);
    setSelection(null);
    setMode("rapide");
  }

  const majReglages = (modif: Partial<ReglagesRapides>) => setReglages((r) => ({ ...r, ...modif }));
  const modifier = useCallback((suivant: DocumentVisuel, cle?: string) => historique.modifier(suivant, cle), [historique]);

  // Annuler / rétablir au clavier (mode libre), hors des champs de saisie.
  useEffect(() => {
    if (mode !== "libre") return;
    const touche = (e: KeyboardEvent) => {
      const champ = (e.target as HTMLElement | null)?.closest("input, textarea, select");
      if (champ || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      if (e.shiftKey) historique.refaire();
      else historique.annuler();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [mode, historique]);

  /* ---------------- Photos ---------------- */
  function photoChoisie(choix: PhotoChoisie) {
    const c = cible;
    setCible(null);
    if (!c) return;
    if ("rapide" in c) {
      majReglages(c.rapide === "photo" ? { photo: choix.source, legende: reglages.legende || choix.photo?.legende || "" } : { photo2: choix.source });
      if (type === "photo" && c.rapide === "photo" && choix.photo?.clienteId) changerCliente(choix.photo.clienteId);
      return;
    }
    if ("fond" in c) modifier({ ...doc, fond: { ...doc.fond, image: { ...(doc.fond.image ?? imageVide()), source: choix.source, zoom: 1, x: 0, y: 0 } } });
    else {
      const calque = doc.calques.find((x) => x.id === c.calque);
      if (calque?.type === "image") modifier(majCalque(doc, calque.id, { image: { ...calque.image, source: choix.source, zoom: 1, x: 0, y: 0 } } as never));
    }
    if (type === "photo" && choix.photo?.clienteId) changerCliente(choix.photo.clienteId);
  }

  /* ---------------- Export ---------------- */
  const [export_, setExport] = useState<{ etat: "repos" | "en-cours" | "fait" | "erreur"; texte?: string }>({ etat: "repos" });
  const peutPartager = useMemo(partageDisponible, []);
  async function exporter(action: "telecharger" | "partager") {
    setExport({ etat: "en-cours" });
    try {
      const blob = await exporterVisuel(doc, donneesVisuel);
      if (action === "partager") await partager(blob, type);
      else telecharger(blob, nomFichier(type));
      const vides = pseudosVides(doc, donneesVisuel).length;
      const suite = vides ? " Un compte @ encore vide n'y figure pas : renseignez-le dans « Comptes Instagram » pour l'ajouter." : "";
      setExport({ etat: "fait", texte: (action === "partager" ? "Image partagée." : "Image téléchargée : elle est prête à publier.") + suite });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return setExport({ etat: "repos" });
      setExport({ etat: "erreur", texte: e instanceof ErreurExport ? e.message : "L'image n'a pas pu être créée. Réessayez dans un instant." });
    }
  }

  /* ---------------- Modèles enregistrés ---------------- */
  const modeles = useQuery({ queryKey: cleModeles(proId), queryFn: () => listModeles(proId) });
  const mesModeles = (modeles.data ?? []).filter((m) => m.type === type);
  const [nomModele, setNomModele] = useState("");
  const [enregistrement, setEnregistrement] = useState<{ etat: "repos" | "envoi" | "fait" | "erreur"; texte?: string }>({ etat: "repos" });
  async function enregistrer() {
    setEnregistrement({ etat: "envoi" });
    try {
      const m = await enregistrerModele(proId, nomModele, doc);
      queryClient.setQueryData<ModeleEnregistre[]>(cleModeles(proId), (l) => [m, ...(l ?? [])]);
      setNomModele("");
      setEnregistrement({ etat: "fait", texte: `Modèle « ${m.nom} » enregistré : retrouvez-le dans « Mes modèles ».` });
    } catch (e) {
      setEnregistrement({ etat: "erreur", texte: e instanceof ErreurStudio ? e.message : "Le modèle n'a pas pu être enregistré." });
    }
  }
  async function supprimer(m: ModeleEnregistre) {
    try {
      await supprimerModele(m.id);
      queryClient.setQueryData<ModeleEnregistre[]>(cleModeles(proId), (l) => (l ?? []).filter((x) => x.id !== m.id));
    } catch {
      setEnregistrement({ etat: "erreur", texte: "Le modèle n'a pas pu être supprimé." });
    }
  }
  function utiliserModele(document: DocumentVisuel) {
    historique.remplacer({ ...document, calques: document.calques.map((c) => ({ ...c })) });
    setMode("libre");
    setSelection(null);
  }

  // Carte très longue : le texte rétrécit pour tenir ; au-delà d'un tiers, on le signale.
  const carteSerree = useMemo(() => {
    const ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
    if (!ctx) return false;
    return doc.calques.some((c) => {
      if (c.type !== "carte" || c.masque) return false;
      const mise = mettreEnPageCarte(c.carte, prestationsDeLaCarte(c.carte, donnees.prestations), c.largeur, mesureurDe(ctx));
      return mise.deborde || mise.taille < c.carte.taille * 0.66;
    });
  }, [doc, donnees.prestations, versionPolices]);

  const palette = paletteDe(reglages.palette, donnees.teinte);
  const nuancier = [palette.accent, palette.texte, palette.doux, palette.fond, donnees.teinte];
  const { largeur: W, hauteur: H } = FORMATS[doc.format];

  return (
    <main className="px-4 py-6 sm:px-6 lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden lg:py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-title-1 text-ink">Studio</h1>
          <div role="tablist" aria-label="Type de visuel" className="mt-2 inline-flex rounded-full bg-nude p-1">
            {(
              [
                ["carte", "Carte des prestations"],
                ["photo", "Photo d'une pose"],
              ] as const
            ).map(([t, l]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={type === t}
                onClick={() => t !== type && onType(t)}
                className={cx("h-9 rounded-full px-4 text-small", type === t ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink")}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div role="radiogroup" aria-label="Mode" className="inline-flex rounded-full bg-nude p-1">
          {(
            [
              ["rapide", "Rapide", passerEnRapide],
              ["libre", "Libre", passerEnLibre],
            ] as const
          ).map(([m, l, aller]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => mode !== m && aller()}
              className={cx("h-9 rounded-full px-4 text-small", mode === m ? "bg-raised font-semibold text-ink shadow-card" : "text-ink-muted hover:text-ink")}
            >
              {l}
            </button>
          ))}
        </div>
      </header>

      {confirmerRapide && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-prune-soft px-4 py-3">
          <p className="min-w-0 flex-1 text-small text-ink">Le mode rapide repart du modèle : vos retouches libres seront remplacées (« Annuler » les retrouve).</p>
          <button type="button" className={cx(boutonSecondaire, "h-9 text-small")} onClick={passerEnRapide}>
            Revenir au mode rapide
          </button>
          <button type="button" className="text-small font-semibold text-prune hover:underline" onClick={() => setConfirmerRapide(false)}>
            Rester en mode libre
          </button>
        </div>
      )}
      {repris && (
        <p className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-surface px-4 py-2 text-small text-ink-muted" role="status">
          Votre dernier visuel est repris là où vous l'aviez laissé.
          <button type="button" className="font-semibold text-prune hover:underline" onClick={repartirDeZero}>
            Repartir de zéro
          </button>
        </p>
      )}

      <div className="mt-4 flex flex-col-reverse gap-5 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-6">
        <section aria-label="Réglages du visuel" className="min-h-0 overflow-y-auto rounded-lg border border-line bg-raised p-4 lg:p-5">
          {mode === "rapide" ? (
            <PanneauRapide
              type={type}
              reglages={reglages}
              onReglages={majReglages}
              donnees={donnees}
              donneesVisuel={donneesVisuel}
              images={images}
              comptes={comptes}
              onPhoto={(role) => setCible({ rapide: role })}
              modelesEnregistres={mesModeles}
              onModeleEnregistre={utiliserModele}
              onSupprimerModele={supprimer}
              version={versionPolices}
            />
          ) : (
            <PanneauLibre
              doc={doc}
              onChange={modifier}
              selection={selection}
              onSelection={setSelection}
              donnees={donnees}
              donneesVisuel={donneesVisuel}
              comptes={comptes}
              onPhoto={setCible}
              nuancier={nuancier}
            />
          )}

          <details className="mt-6 rounded-md border border-line">
            <summary className="cursor-pointer px-4 py-3 text-small font-semibold text-ink">Enregistrer comme modèle</summary>
            <div className="grid gap-3 border-t border-line p-4">
              <p className="text-small text-ink-muted">Pour réutiliser cette mise en page. Les photos importées depuis l'appareil ne sont pas gardées.</p>
              <Champ libelle="Nom du modèle" value={nomModele} maxLength={60} placeholder="Exemple : Carte de Noël" onChange={(e) => setNomModele(e.target.value)} />
              <button type="button" className={cx(boutonSecondaire, "h-10 justify-self-start text-small")} disabled={enregistrement.etat === "envoi" || !nomModele.trim()} onClick={enregistrer}>
                {enregistrement.etat === "envoi" ? "Enregistrement…" : "Enregistrer le modèle"}
              </button>
              <p aria-live="polite" className={cx("text-small", enregistrement.etat === "erreur" ? "text-alerte" : "text-sauge")}>
                {enregistrement.texte ?? ""}
              </p>
            </div>
          </details>
        </section>

        <section aria-label="Aperçu" className="relative flex min-h-0 flex-col items-center gap-3 lg:min-h-0 lg:overflow-hidden">
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <p className="text-small text-ink-muted">
              {FORMATS[doc.format].libelle} · {W} × {H} px
              {mode === "libre" && " · glissez les éléments pour les placer"}
            </p>
            {mode === "libre" && (
              <div className="flex gap-1.5">
                <button type="button" className={cx(boutonSecondaire, "h-9 px-3 text-small")} onClick={historique.annuler} disabled={!historique.peutAnnuler}>
                  Annuler
                </button>
                <button type="button" className={cx(boutonSecondaire, "h-9 px-3 text-small")} onClick={historique.refaire} disabled={!historique.peutRefaire}>
                  Rétablir
                </button>
              </div>
            )}
          </div>
          <div className="w-full min-h-0 flex-1 overflow-hidden lg:flex lg:items-center lg:justify-center">
            <div
              className="mx-auto w-full"
              style={{
                maxWidth: `min(560px, calc((100dvh - 390px) * ${W / H}), 100%)`,
                minWidth: 220,
                maxHeight: "calc(100dvh - 390px)",
                aspectRatio: `${W} / ${H}`,
              }}
            >
              <ApercuVisuel
                doc={doc}
                donnees={donneesVisuel}
                images={images}
                interactif={mode === "libre"}
                selection={selection}
                onSelection={setSelection}
                onChange={modifier}
                version={versionPolices}
              />
            </div>
          </div>
          <div className="relative z-10 flex w-full max-w-[560px] shrink-0 flex-wrap items-center justify-center gap-2 border-t border-line bg-raised px-2 py-2 lg:sticky lg:bottom-0">
            <Button type="button" onClick={() => exporter("telecharger")} disabled={export_.etat === "en-cours"}>
              {export_.etat === "en-cours" ? "Création de l'image…" : "Télécharger l'image"}
            </Button>
            {peutPartager && (
              <button type="button" className={cx(boutonSecondaire, "h-11")} onClick={() => exporter("partager")} disabled={export_.etat === "en-cours"}>
                Partager
              </button>
            )}
          </div>
          {carteSerree && (
            <p role="status" className="max-w-[560px] rounded-md bg-prune-soft px-4 py-2.5 text-center text-small text-ink">
              Beaucoup de prestations : le texte a été réduit pour tout faire tenir. Pour l'agrandir, passez au format Story, choisissez un modèle aux prix à droite, ou retirez quelques prestations.
            </p>
          )}
          <p aria-live="polite" className={cx("min-h-[1.25em] text-center text-small", export_.etat === "erreur" ? "text-alerte" : "text-sauge")}>
            {export_.texte ?? ""}
          </p>
        </section>
      </div>

      {cible && (
        <ChoixPhoto
          photos={donnees.photos}
          clientes={donnees.clientes}
          onChoisir={photoChoisie}
          onFermer={() => setCible(null)}
          titre={"rapide" in cible && cible.rapide === "photo2" ? "Choisir la photo « après »" : "Choisir une photo"}
        />
      )}
    </main>
  );
}
