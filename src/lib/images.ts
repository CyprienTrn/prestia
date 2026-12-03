/**
 * Préparation des photos avant envoi, entièrement dans le navigateur :
 *  • redimensionnement (1600 px pour l'affichage, 600 px pour la vignette) : envois rapides, même en 4G ;
 *  • ré-encodage WebP (JPEG si le navigateur ne sait pas) : supprime toutes les métadonnées,
 *    dont la position GPS — essentiel pour une pro qui photographie chez elle ;
 *  • orientation corrigée d'après l'EXIF ;
 *  • couleur moyenne, affichée en fond pendant le chargement.
 */

export const TAILLE_MAX_FICHIER = 25 * 1024 * 1024;

export type ImagePreparee = {
  grande: Blob;
  vignette: Blob;
  extension: "webp" | "jpg";
  largeur: number;
  hauteur: number;
  couleur: string;
};

function versBlob(canvas: HTMLCanvasElement, type: string, qualite: number) {
  return new Promise<Blob | null>((resoudre) => canvas.toBlob(resoudre, type, qualite));
}

async function encoder(source: ImageBitmap, cote: number, qualite: number) {
  const ratio = Math.min(1, cote / Math.max(source.width, source.height));
  const largeur = Math.round(source.width * ratio);
  const hauteur = Math.round(source.height * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = largeur;
  canvas.height = hauteur;
  const contexte = canvas.getContext("2d");
  if (!contexte) throw new Error("Votre navigateur ne peut pas préparer cette photo.");
  contexte.imageSmoothingQuality = "high";
  contexte.drawImage(source, 0, 0, largeur, hauteur);

  let blob = await versBlob(canvas, "image/webp", qualite);
  let extension: "webp" | "jpg" = "webp";
  if (!blob || blob.type !== "image/webp") {
    blob = await versBlob(canvas, "image/jpeg", qualite);
    extension = "jpg";
  }
  if (!blob) throw new Error("Votre navigateur ne peut pas préparer cette photo.");
  return { blob, extension, largeur, hauteur };
}

function couleurMoyenne(source: ImageBitmap) {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const contexte = canvas.getContext("2d");
  if (!contexte) return "#F2E6E0";
  contexte.drawImage(source, 0, 0, 8, 8);
  const { data } = contexte.getImageData(0, 0, 8, 8);
  let r = 0;
  let v = 0;
  let b = 0;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    v += data[i + 1];
    b += data[i + 2];
  }
  const n = data.length / 4;
  const hex = (x: number) => Math.round(x / n).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(v)}${hex(b)}`;
}

export async function preparerImage(fichier: File): Promise<ImagePreparee> {
  if (!fichier.type.startsWith("image/") && !/\.(heic|heif)$/i.test(fichier.name)) {
    throw new Error("Ce fichier n'est pas une photo.");
  }

  if (fichier.size > TAILLE_MAX_FICHIER) throw new Error("Photo trop lourde (25 Mo au maximum).");

  let source: ImageBitmap;
  try {
    source = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Format non pris en charge par ce navigateur. Enregistrez la photo en JPEG, puis réessayez.");
  }

  try {
    const grande = await encoder(source, 1600, 0.85);
    const vignette = await encoder(source, 600, 0.8);
    return {
      grande: grande.blob,
      vignette: vignette.blob,
      extension: grande.extension,
      largeur: grande.largeur,
      hauteur: grande.hauteur,
      couleur: couleurMoyenne(source),
    };
  } finally {
    source.close();
  }
}

export async function recadrerCarre(fichier: File, zoom: number, positionX: number, positionY: number): Promise<File> {
  const source = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  try {
    const taille = Math.min(source.width, source.height) / zoom;
    const sx = (source.width - taille) * ((positionX + 1) / 2);
    const sy = (source.height - taille) * ((positionY + 1) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1200;
    const contexte = canvas.getContext("2d");
    if (!contexte) throw new Error("Votre navigateur ne peut pas recadrer cette photo.");
    contexte.drawImage(source, sx, sy, taille, taille, 0, 0, 1200, 1200);
    const blob = await versBlob(canvas, "image/jpeg", 0.9);
    if (!blob) throw new Error("Votre navigateur ne peut pas recadrer cette photo.");
    return new File([blob], "photo-profil.jpg", { type: "image/jpeg" });
  } finally {
    source.close();
  }
}
