import {
  FORMATS,
  boiteDuCalque,
  mettreEnPageCarte,
  mettreEnPageTexte,
  nomFichier,
  photosManquantes,
  policeCss,
  policeStudio,
  prestationsDeLaCarte,
  texteDuPseudo,
  urlPoliceStudio,
  type Boite,
  type Calque,
  type CalqueCarte,
  type CalqueImage,
  type CalquePseudo,
  type CalqueTexte,
  type DocumentVisuel,
  type DonneesVisuel,
  type ImageVisuel,
  type Mesureur,
  type StyleTexte,
} from "@/lib/studio";

/**
 * Dessin d'un visuel du Studio dans un canvas : le même code sert à l'aperçu, aux miniatures et à l'export,
 * donc l'image exportée est exactement celle que l'on voit.
 */

export type Images = Map<string, HTMLImageElement>;

/* ================================================================== */
/* Ressources : images et polices                                      */
/* ================================================================== */

const cacheImages = new Map<string, Promise<HTMLImageElement>>();

/** Charge une image utilisable dans un canvas exporté (les photos de Prestia autorisent l'accès d'une autre origine). */
export function chargerImage(source: string): Promise<HTMLImageElement> {
  const deja = cacheImages.get(source);
  if (deja) return deja;
  const promesse = new Promise<HTMLImageElement>((ok, echec) => {
    const img = new Image();
    if (/^https?:/.test(source)) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => ok(img);
    img.onerror = () => {
      cacheImages.delete(source);
      echec(new Error("image_illisible"));
    };
    img.src = source;
  });
  cacheImages.set(source, promesse);
  return promesse;
}

export function sourcesDuDocument(doc: DocumentVisuel): string[] {
  const sources = [doc.fond.image?.source, ...doc.calques.map((c) => (c.type === "image" && !c.masque ? c.image.source : null))];
  return [...new Set(sources.filter((s): s is string => !!s))];
}

/** Toutes les images du document ; une image illisible est simplement absente (cadre « choisissez une photo »). */
export const chargerImages = (doc: DocumentVisuel) => chargerSources(sourcesDuDocument(doc));

export async function chargerSources(sources: Array<string | null | undefined>): Promise<Images> {
  const images: Images = new Map();
  await Promise.all(
    [...new Set(sources.filter((s): s is string => !!s))].map(async (s) => {
      try {
        images.set(s, await chargerImage(s));
      } catch {
        /* image absente */
      }
    }),
  );
  return images;
}

export function policesDuDocument(doc: DocumentVisuel): string[] {
  const polices = new Set<string>();
  for (const c of doc.calques) {
    if (c.type === "texte" || c.type === "pseudo") polices.add(c.style.police);
    if (c.type === "carte") {
      polices.add(c.carte.police);
      polices.add(c.carte.policePrix);
    }
  }
  return [...polices];
}

/** Ajoute la feuille Google Fonts d'une police (une seule fois). */
export function ajouterPolice(valeur: string) {
  const url = urlPoliceStudio(valeur);
  if (!url || typeof document === "undefined" || document.querySelector(`link[data-police="${url}"]`)) return;
  const lien = document.createElement("link");
  lien.rel = "stylesheet";
  lien.href = url;
  lien.dataset.police = url;
  document.head.appendChild(lien);
}

/** Attend les polices utilisées (3 s au plus : au pire, la police de secours). */
export async function chargerPolices(doc: DocumentVisuel): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const polices = policesDuDocument(doc);
  polices.forEach(ajouterPolice);
  const attentes = polices.flatMap((p) => [400, 600, 700].map((g) => document.fonts.load(policeCss(p, 40, g), "Aa@0123456789€")));
  await Promise.race([Promise.allSettled(attentes), new Promise((r) => setTimeout(r, 3000))]);
}

export const mesureurDe =
  (ctx: CanvasRenderingContext2D): Mesureur =>
  (texte, police) => {
    ctx.font = police;
    return ctx.measureText(texte).width;
  };

/* ================================================================== */
/* Dessin                                                              */
/* ================================================================== */

function cheminArrondi(ctx: CanvasRenderingContext2D, x: number, y: number, l: number, h: number, r: number) {
  const rayon = Math.max(0, Math.min(r, l / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rayon, y);
  ctx.arcTo(x + l, y, x + l, y + h, rayon);
  ctx.arcTo(x + l, y + h, x, y + h, rayon);
  ctx.arcTo(x, y + h, x, y, rayon);
  ctx.arcTo(x, y, x + l, y, rayon);
  ctx.closePath();
}

function cheminForme(ctx: CanvasRenderingContext2D, forme: CalqueImage["forme"], x: number, y: number, l: number, h: number) {
  if (forme === "cercle") {
    ctx.beginPath();
    ctx.ellipse(x + l / 2, y + h / 2, l / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
  } else if (forme === "arche") {
    const r = l / 2;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + r, y + r, r, Math.PI, 0);
    ctx.lineTo(x + l, y + h);
    ctx.closePath();
  } else cheminArrondi(ctx, x, y, l, h, forme === "arrondi" ? Math.min(l, h) * 0.06 : 0);
}

const filtreCss = (i: ImageVisuel) => {
  const f = i.filtres;
  const parties = [
    f.luminosite && `brightness(${1 + f.luminosite / 100})`,
    f.contraste && `contrast(${1 + f.contraste / 100})`,
    f.saturation && `saturate(${1 + f.saturation / 100})`,
    f.flou && `blur(${f.flou}px)`,
  ].filter(Boolean);
  return parties.length ? parties.join(" ") : "none";
};

/** Photo cadrée dans le rectangle (remplit le cadre, puis zoom et position), filtres compris. */
function dessinerPhoto(ctx: CanvasRenderingContext2D, img: HTMLImageElement, i: ImageVisuel, x: number, y: number, l: number, h: number) {
  const echelle = Math.max(l / img.naturalWidth, h / img.naturalHeight) * i.zoom;
  const dl = img.naturalWidth * echelle;
  const dh = img.naturalHeight * echelle;
  const dx = x - (dl - l) * ((i.x + 1) / 2);
  const dy = y - (dh - h) * ((i.y + 1) / 2);
  ctx.save();
  ctx.filter = filtreCss(i);
  if (i.miroir) {
    ctx.translate(x + l / 2, 0);
    ctx.scale(-1, 1);
    ctx.translate(-(x + l / 2), 0);
  }
  ctx.drawImage(img, dx, dy, dl, dh);
  ctx.restore();
  // Chaleur : voile orangé ou bleuté en lumière douce.
  if (i.filtres.chaleur) {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = i.filtres.chaleur > 0 ? `rgba(255,140,40,${(i.filtres.chaleur / 100) * 0.55})` : `rgba(40,120,255,${(-i.filtres.chaleur / 100) * 0.55})`;
    ctx.fillRect(x, y, l, h);
    ctx.restore();
  }
}

function emplacementVide(ctx: CanvasRenderingContext2D, x: number, y: number, l: number, h: number) {
  ctx.fillStyle = "#E9DDD6";
  ctx.fillRect(x, y, l, h);
  ctx.fillStyle = "#8A747E";
  ctx.font = policeCss("dmsans", Math.max(18, Math.min(40, l / 14)), 600);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Choisissez une photo", x + l / 2, y + h / 2);
}

/** Texte lettre à lettre quand il est espacé (même calcul que la mesure). */
function ecrire(ctx: CanvasRenderingContext2D, texte: string, x: number, y: number, espacement: number) {
  ctx.textAlign = "left";
  if (!espacement) {
    ctx.fillText(texte, x, y);
    return;
  }
  let curseur = x;
  for (const lettre of texte) {
    ctx.fillText(lettre, curseur, y);
    curseur += ctx.measureText(lettre).width + espacement;
  }
}

function ombre(ctx: CanvasRenderingContext2D, active: boolean, force = 1) {
  ctx.shadowColor = active ? `rgba(0,0,0,${0.38 * force})` : "transparent";
  ctx.shadowBlur = active ? 18 * force : 0;
  ctx.shadowOffsetY = active ? 4 * force : 0;
}

const hexVersRgba = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

/** Bloc de texte (et pastille) dans la boîte locale ; « avant » : place réservée à gauche de la première ligne (icône). */
function dessinerBlocTexte(ctx: CanvasRenderingContext2D, texte: string, s: StyleTexte, l: number, mesurer: Mesureur, avant = 0, icone?: (x: number, y: number) => void) {
  const mise = mettreEnPageTexte(texte, s, l - avant, mesurer);
  const marge = s.fond?.marge ?? 0;
  const plusLarge = Math.max(...mise.lignes.map((x) => x.largeur)) + avant;
  if (s.fond) {
    const lf = plusLarge + 2 * marge;
    const xf = s.align === "gauche" ? 0 : s.align === "droite" ? l - lf : (l - lf) / 2;
    ctx.save();
    ombre(ctx, s.ombre, 0.6);
    ctx.fillStyle = hexVersRgba(s.fond.couleur, s.fond.opacite);
    cheminArrondi(ctx, xf, 0, lf, mise.hauteur, s.fond.rayon);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  if (!s.fond) ombre(ctx, s.ombre);
  ctx.font = mise.police;
  ctx.fillStyle = s.couleur;
  ctx.textBaseline = "middle";
  mise.lignes.forEach((ligne, n) => {
    const decalage = n === 0 ? avant : 0;
    const largeur = ligne.largeur + decalage;
    const debut = s.align === "gauche" ? marge : s.align === "droite" ? l - marge - largeur : (l - largeur) / 2;
    const y = marge + n * mise.hauteurLigne + mise.hauteurLigne / 2;
    if (n === 0 && icone) icone(debut, y);
    ecrire(ctx, ligne.texte, debut + decalage, y, s.espacement);
  });
  ctx.restore();
  return mise.hauteur;
}

/** Glyphe Instagram dessiné (aucune image de marque chargée). */
function glypheInstagram(ctx: CanvasRenderingContext2D, x: number, centreY: number, taille: number, couleur: string) {
  const s = taille * 0.9;
  const y = centreY - s / 2;
  ctx.save();
  ctx.strokeStyle = couleur;
  ctx.fillStyle = couleur;
  ctx.lineWidth = Math.max(1.5, taille * 0.085);
  cheminArrondi(ctx, x, y, s, s, s * 0.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + s / 2, y + s / 2, s * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + s * 0.76, y + s * 0.24, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function dessinerTexte(ctx: CanvasRenderingContext2D, c: CalqueTexte, mesurer: Mesureur) {
  dessinerBlocTexte(ctx, c.texte, c.style, c.largeur, mesurer);
}

function dessinerPseudo(ctx: CanvasRenderingContext2D, c: CalquePseudo, donnees: DonneesVisuel, mesurer: Mesureur, apercu: boolean) {
  const { texte, exemple } = texteDuPseudo(c, donnees);
  // Compte encore vide : un exemple discret à l'écran, rien sur l'image exportée.
  if (exemple && !apercu) return;
  if (exemple) ctx.globalAlpha *= 0.55;
  const avant = c.icone ? c.style.taille * 1.25 : 0;
  dessinerBlocTexte(ctx, texte, c.style, c.largeur, mesurer, avant, c.icone ? (x, y) => glypheInstagram(ctx, x, y, c.style.taille, c.style.couleur) : undefined);
}

function dessinerCarte(ctx: CanvasRenderingContext2D, c: CalqueCarte, donnees: DonneesVisuel, mesurer: Mesureur) {
  const s = c.carte;
  const l = c.largeur;
  const mise = mettreEnPageCarte(s, prestationsDeLaCarte(s, donnees.prestations), l, mesurer);
  if (mise.elements.length === 0) {
    ctx.fillStyle = s.couleurDetail;
    ctx.font = policeCss(s.police, s.taille * 0.8, 500, true);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("Aucune prestation choisie", l / 2, 0);
    return;
  }
  const centre = s.align === "centre";
  ctx.textBaseline = "alphabetic";
  for (const e of mise.elements) {
    if (e.type === "categorie") {
      ctx.font = policeCss(s.policePrix, e.taille, 700);
      ctx.fillStyle = s.couleurDetail;
      const largeur = mesurer(e.texte, ctx.font) + (e.texte.length - 1) * e.taille * 0.18;
      ecrire(ctx, e.texte, centre ? (l - largeur) / 2 : 0, e.y + e.taille, e.taille * 0.18);
      continue;
    }
    const t = e.taille;
    const policeNom = policeCss(s.police, t, 600);
    const policePrix = policeCss(s.policePrix, t, 600);
    const hautLigne = t * 1.18;
    let y = e.y;
    e.nom.forEach((ligne, n) => {
      ctx.font = policeNom;
      ctx.fillStyle = s.couleur;
      const largeur = mesurer(ligne, policeNom);
      const base = y + t * 0.92;
      ctx.textAlign = "left";
      ctx.fillText(ligne, centre ? (l - largeur) / 2 : 0, base);
      if (!centre && n === 0) {
        ctx.font = policePrix;
        const lp = mesurer(e.prix, policePrix);
        ctx.fillStyle = s.couleurPrix;
        ctx.fillText(e.prix, l - lp, base);
        if (s.separateur === "points" && e.nom.length === 1) {
          ctx.fillStyle = s.couleurDetail;
          const de = largeur + t * 0.45;
          const a = l - lp - t * 0.45;
          for (let x = de; x < a; x += t * 0.32) {
            ctx.beginPath();
            ctx.arc(x, base - t * 0.08, Math.max(1, t * 0.045), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      y += hautLigne;
    });
    if (centre) {
      ctx.font = policePrix;
      ctx.fillStyle = s.couleurPrix;
      const lp = mesurer(e.prix, policePrix);
      ctx.fillText(e.prix, (l - lp) / 2, y + t * 0.95);
      y += t * 1.2;
    }
    if (e.detail) {
      const td = t * 0.62;
      ctx.font = policeCss(s.policePrix, td, 400);
      ctx.fillStyle = s.couleurDetail;
      const ld = mesurer(e.detail, ctx.font);
      ctx.fillText(e.detail, centre ? (l - ld) / 2 : 0, y + td * 1.15);
    }
    if (s.separateur === "ligne") {
      ctx.fillStyle = s.couleurDetail;
      ctx.globalAlpha *= 0.35;
      ctx.fillRect(0, e.y + e.hauteur + t * s.espacement * 0.5, l, Math.max(1, t * 0.04));
      ctx.globalAlpha /= 0.35;
    }
  }
}

function dessinerImage(ctx: CanvasRenderingContext2D, c: CalqueImage, images: Images) {
  const l = c.largeur;
  const h = c.hauteur;
  const img = c.image.source ? images.get(c.image.source) : undefined;
  const b = c.bordure?.epaisseur ?? 0;
  ctx.save();
  if (c.ombre || b) {
    ombre(ctx, c.ombre, 1.4);
    ctx.fillStyle = c.bordure?.couleur ?? "#FFFFFF";
    cheminForme(ctx, c.forme, 0, 0, l, h);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  cheminForme(ctx, c.forme, b, b, l - 2 * b, h - 2 * b);
  ctx.clip();
  if (img) dessinerPhoto(ctx, img, c.image, b, b, l - 2 * b, h - 2 * b);
  else emplacementVide(ctx, b, b, l - 2 * b, h - 2 * b);
  ctx.restore();
}

function dessinerCalque(ctx: CanvasRenderingContext2D, c: Calque, donnees: DonneesVisuel, images: Images, mesurer: Mesureur, apercu: boolean) {
  switch (c.type) {
    case "texte":
      return dessinerTexte(ctx, c, mesurer);
    case "pseudo":
      return dessinerPseudo(ctx, c, donnees, mesurer, apercu);
    case "carte":
      return dessinerCarte(ctx, c, donnees, mesurer);
    case "image":
      return dessinerImage(ctx, c, images);
    case "forme": {
      if (c.forme === "cercle") {
        ctx.beginPath();
        ctx.ellipse(c.largeur / 2, c.hauteur / 2, c.largeur / 2, c.hauteur / 2, 0, 0, Math.PI * 2);
      } else cheminArrondi(ctx, 0, 0, c.largeur, c.hauteur, c.rayon);
      if (c.contour > 0) {
        ctx.strokeStyle = c.couleur;
        ctx.lineWidth = c.contour;
        ctx.stroke();
      } else {
        ctx.fillStyle = c.couleur;
        ctx.fill();
      }
    }
  }
}

/**
 * Dessine le document à sa taille réelle ; renvoie la boîte de chaque calque (sélection, déplacement).
 * apercu : à l'écran, les comptes encore vides apparaissent en exemple discret ; jamais à l'export.
 */
export function dessinerVisuel(ctx: CanvasRenderingContext2D, doc: DocumentVisuel, donnees: DonneesVisuel, images: Images, { apercu = true } = {}): Map<string, Boite> {
  const { largeur: W, hauteur: H } = FORMATS[doc.format];
  const mesurer = mesureurDe(ctx);
  const f = doc.fond;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (f.degrade) {
    const a = ((f.angle - 90) * Math.PI) / 180;
    const r = Math.hypot(W, H) / 2;
    const g = ctx.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
    g.addColorStop(0, f.couleur);
    g.addColorStop(1, f.degrade);
    ctx.fillStyle = g;
  } else ctx.fillStyle = f.couleur;
  ctx.fillRect(0, 0, W, H);
  if (f.image) {
    const img = f.image.source ? images.get(f.image.source) : undefined;
    if (img) dessinerPhoto(ctx, img, f.image, 0, 0, W, H);
    else emplacementVide(ctx, 0, 0, W, H);
  }
  if (f.voile.opacite > 0) {
    ctx.fillStyle = hexVersRgba(f.voile.couleur, f.voile.opacite);
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  const boites = new Map<string, Boite>();
  for (const c of doc.calques) {
    const b = boiteDuCalque(c, donnees, mesurer);
    boites.set(c.id, b);
    if (c.masque) continue;
    ctx.save();
    ctx.translate(b.x + b.largeur / 2, b.y + b.hauteur / 2);
    ctx.rotate((b.rotation * Math.PI) / 180);
    ctx.translate(-b.largeur / 2, -b.hauteur / 2);
    ctx.globalAlpha = c.opacite;
    dessinerCalque(ctx, c, donnees, images, mesurer, apercu);
    ctx.restore();
  }
  return boites;
}

/* ================================================================== */
/* Export                                                              */
/* ================================================================== */

export class ErreurExport extends Error {}

/** Image finale (JPEG, 1080 px de large) : polices et photos chargées avant le dessin. */
export async function exporterVisuel(doc: DocumentVisuel, donnees: DonneesVisuel): Promise<Blob> {
  if (photosManquantes(doc)) throw new ErreurExport("Choisissez une photo pour chaque emplacement avant de télécharger l'image.");
  const { largeur: W, hauteur: H } = FORMATS[doc.format];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ErreurExport("Votre navigateur ne permet pas de créer l'image.");
  await chargerPolices(doc);
  const images = await chargerImages(doc);
  if (sourcesDuDocument(doc).some((s) => !images.has(s))) throw new ErreurExport("Une des photos ne se charge pas. Choisissez-en une autre, ou importez-la depuis votre appareil.");
  dessinerVisuel(ctx, doc, donnees, images, { apercu: false });
  return new Promise<Blob>((ok, echec) => {
    try {
      canvas.toBlob((b) => (b ? ok(b) : echec(new ErreurExport("L'image n'a pas pu être créée."))), "image/jpeg", 0.92);
    } catch {
      echec(new ErreurExport("Une des photos ne peut pas être utilisée. Choisissez-en une autre, ou importez-la depuis votre appareil."));
    }
  });
}

export function telecharger(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Partage direct (téléphone : Instagram, TikTok…) quand le navigateur le permet. */
export function partageDisponible() {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function" || typeof File === "undefined") return false;
  try {
    return navigator.canShare({ files: [new File([new Blob()], "essai.jpg", { type: "image/jpeg" })] });
  } catch {
    return false;
  }
}

export async function partager(blob: Blob, type: DocumentVisuel["type"]) {
  const fichier = new File([blob], nomFichier(type), { type: "image/jpeg" });
  await navigator.share({ files: [fichier] });
}

/** Familles CSS du document (pour précharger l'aperçu). */
export const famillesDuDocument = (doc: DocumentVisuel) => policesDuDocument(doc).map((p) => policeStudio(p).famille);
