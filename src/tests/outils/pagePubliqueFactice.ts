/** Réponse de la fonction page_publique pour « atelier-cyp », partagée par les tests de la page publique. */
export function donneesPagePublique(modifs: { realisations?: unknown[] } = {}) {
  return {
    page: {
      pro_id: "pro-1",
      slug: "atelier-cyp",
      nom_atelier: "Atelier Cyp",
      description: "Poses gel et nail art minimaliste.",
      specialites: ["Gel", "Nail art"],
      telephone: null,
      instagram: null,
      type_lieu: "domicile",
      ville: "Tours",
      quartier: "Tours Nord",
      adresse: null,
      code_postal: null,
      rayon_km: null,
      teinte: "#7A2E4D",
      delai_min_heures: 2,
      horizon_jours: 60,
      pas_creneaux_minutes: 30,
      battement_minutes: 15,
      annulation_delai_heures: 24,
      annulation_en_ligne: true,
      acompte_annulation: "conserve",
      politique_texte: "",
    },
    semaine: { jours_ouverts: [2, 3, 4, 5, 6], heure_ouverture: 9, heure_fermeture: 19 },
    prestations: [{ id: "presta-1", nom: "Pose complète gel", description: "", duree_minutes: 90, prix_centimes: 5500, categorie: "Gel", options: [] }],
    exceptions: [],
    occupes: [],
    realisations: modifs.realisations ?? [],
  };
}
