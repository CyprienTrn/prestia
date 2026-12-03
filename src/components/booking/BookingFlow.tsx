import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, ButtonLink, IconButton } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import {
  ajouterJours,
  ajouterMinutes,
  debutDeSemaine,
  formatJourCourt,
  formatJourLong,
  formatJourMoisCourt,
  formatPrix,
  memeJour,
} from "@/lib/format";
import { getCreneaux, reserverCreneau } from "@/lib/supabaseService";
import { BadgePromo, PrixPromo } from "@/components/promotions/PrixPromo";
import type { Prestation, Pro } from "@/lib/types";

type Etape = "creneau" | "coordonnees" | "confirme";

type Coordonnees = {
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  note: string;
  creerCompte: boolean;
};

export function BookingFlow({ pro, prestation }: { pro: Pro; prestation: Prestation }) {
  const queryClient = useQueryClient();
  const [etape, setEtape] = useState<Etape>("creneau");
  const [jour, setJour] = useState(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  });
  const [lundi, setLundi] = useState(() => debutDeSemaine(new Date()));
  const [heure, setHeure] = useState<string | null>(null);
  const [coord, setCoord] = useState<Coordonnees>({
    prenom: "",
    nom: "",
    email: "",
    telephone: "",
    note: "",
    creerCompte: false,
  });
  const [erreurs, setErreurs] = useState<Partial<Record<keyof Coordonnees, string>>>({});

  const jours = useMemo(() => Array.from({ length: 7 }, (_, index) => ajouterJours(lundi, index)), [lundi]);
  const { data: creneaux = [], isLoading: creneauxLoading } = useQuery({
    queryKey: ["creneaux", pro.id, jour.toISOString(), prestation.dureeMin],
    queryFn: () => getCreneaux(pro.id, jour, prestation.dureeMin),
  });
  const matin = creneaux.filter((creneau) => Number(creneau.heure.slice(0, 2)) < 12);
  const apresMidi = creneaux.filter((creneau) => Number(creneau.heure.slice(0, 2)) >= 12);
  const fin = heure ? ajouterMinutes(heure, prestation.dureeMin) : null;
  const aujourdHui = new Date();
  aujourdHui.setHours(0, 0, 0, 0);
  const semainePasseeBloquee = lundi.getTime() <= debutDeSemaine(aujourdHui).getTime();

  const reserverMutation = useMutation({
    mutationFn: reserverCreneau,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["agenda"] });
      setEtape("confirme");
    },
    onError: (error: Error) => {
      setErreurs((previous) => ({ ...previous, email: error.message || "Erreur lors de la réservation." }));
    },
  });

  function choisirJour(date: Date) {
    setJour(date);
    setHeure(null);
  }

  function changerSemaine(sens: 1 | -1) {
    const nouvelleSemaine = ajouterJours(lundi, 7 * sens);
    setLundi(nouvelleSemaine);
    setHeure(null);
    const premierOuvert = Array.from({ length: 7 }, (_, index) => ajouterJours(nouvelleSemaine, index)).find(
      (date) => date >= aujourdHui && pro.joursOuverts.includes(date.getDay()),
    );
    if (premierOuvert) setJour(premierOuvert);
  }

  function confirmer(event: FormEvent) {
    event.preventDefault();
    const validation: Partial<Record<keyof Coordonnees, string>> = {};
    if (!coord.prenom.trim()) validation.prenom = "Indiquez votre prénom.";
    if (!coord.nom.trim()) validation.nom = "Indiquez votre nom.";
    if (!/^\S+@\S+\.\S+$/.test(coord.email)) validation.email = "Indiquez une adresse e-mail valide.";
    if (coord.telephone.replace(/\D/g, "").length < 10) validation.telephone = "Indiquez un numéro à 10 chiffres.";
    if (!heure || !fin) validation.note = "Choisissez un créneau.";
    setErreurs(validation);
    if (Object.keys(validation).length > 0 || !heure || !fin) return;

    reserverMutation.mutate({
      proId: pro.id,
      clienteNom: `${coord.prenom} ${coord.nom}`,
      clienteEmail: coord.email,
      clienteTelephone: coord.telephone,
      prestationId: prestation.id,
      debut: `${jour.toISOString().slice(0, 10)}T${heure}:00`,
      fin: `${jour.toISOString().slice(0, 10)}T${fin}:00`,
      note: coord.note,
    });
  }

  const recap = (
    <div className="flex items-start gap-3 rounded-md border border-line bg-raised p-4">
      <span aria-hidden="true" className="h-14 w-11 shrink-0 rounded-t-full rounded-b-md bg-prune-soft" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{prestation.nom}</p>
        <p className="text-small tabular-nums text-ink-muted">{formatJourMoisCourt(jour)} · {heure} – {fin}</p>
        <p className="text-small text-ink-muted">{pro.zone} · adresse envoyée par e-mail</p>
        {prestation.promo && <BadgePromo className="mt-1.5" promo={prestation.promo} />}
      </div>
      <PrixPromo prixCentimes={prestation.prix} promo={prestation.promo} format={formatPrix} />
    </div>
  );

  if (etape === "confirme") {
    return (
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-10">
        <div className="flex size-14 items-center justify-center rounded-full bg-sauge text-white"><Icon name="check" size={28} /></div>
        <h1 className="mt-5 font-display text-title-1">Rendez-vous confirmé</h1>
        <p className="mt-2 text-ink-muted" role="status">
          Votre rendez-vous avec {pro.nom} est confirmé — {formatJourLong(jour).toLowerCase()} à {heure}. Un e-mail de
          confirmation a été envoyé à {coord.email}, avec l&apos;adresse exacte.
        </p>
        <div className="mt-6">{recap}</div>
        <p className="mt-4 text-small text-ink-muted">{pro.politiqueAnnulation}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="secondary"><Icon name="calendar" /> Ajouter à mon calendrier</Button>
          <ButtonLink to={`/pros/${pro.slug}`} variant="ghost">Retour à la page de {pro.nom}</ButtonLink>
        </div>
      </main>
    );
  }

  const entete = (
    <div className="flex items-center gap-2 px-4 pt-4">
      {etape === "creneau" ? (
        <Link to={`/pros/${pro.slug}`} aria-label={`Retour à la page de ${pro.nom}`} className="inline-flex size-11 items-center justify-center rounded-full border border-line bg-raised text-ink">
          <Icon name="chevronLeft" />
        </Link>
      ) : (
        <IconButton label="Revenir au choix du créneau" onClick={() => setEtape("creneau")}><Icon name="chevronLeft" /></IconButton>
      )}
      <div className="flex-1">
        <p className="text-label text-ink-muted">Étape {etape === "creneau" ? 1 : 2} sur 2</p>
        <p className="font-semibold">{pro.nom}</p>
      </div>
    </div>
  );

  if (etape === "coordonnees") {
    return (
      <main className="mx-auto max-w-2xl px-4 pb-16 pt-10">
        {entete}
        <form onSubmit={confirmer} className="space-y-6">
          {/* Le client voit le prix (réduit pendant une promotion) avant de confirmer. */}
          <div className="mt-4">{recap}</div>
          <div className="rounded-md border border-line bg-raised p-5">
            <p className="mb-4 text-label text-ink-muted">Vos coordonnées</p>
            <Field label="Prénom" type="text" placeholder="Ex : Léa" value={coord.prenom} onChange={(event) => setCoord((current) => ({ ...current, prenom: event.target.value }))} error={erreurs.prenom} required />
            <Field label="Nom" type="text" placeholder="Ex : Martin" value={coord.nom} onChange={(event) => setCoord((current) => ({ ...current, nom: event.target.value }))} error={erreurs.nom} required />
            <Field label="E-mail" type="email" placeholder="vous@example.com" value={coord.email} onChange={(event) => setCoord((current) => ({ ...current, email: event.target.value }))} error={erreurs.email} required />
            <Field label="Téléphone" type="tel" placeholder="06 12 34 56 78" value={coord.telephone} onChange={(event) => setCoord((current) => ({ ...current, telephone: event.target.value }))} error={erreurs.telephone} required />
            <Field label="Note (optionnel)" type="text" placeholder="Ex : forme amande, nude" value={coord.note} onChange={(event) => setCoord((current) => ({ ...current, note: event.target.value }))} />
            <label className="mt-4 flex items-start gap-2 text-small text-ink-muted">
              <input type="checkbox" checked={coord.creerCompte} onChange={(event) => setCoord((current) => ({ ...current, creerCompte: event.target.checked }))} />
              Créer un compte pour gérer mes futurs rendez-vous
            </label>
          </div>
          {erreurs.email && <p className="text-small text-alerte">{erreurs.email}</p>}
          <div className="flex flex-col justify-end gap-3 sm:flex-row">
            <ButtonLink to={`/pros/${pro.slug}`} variant="secondary" size="md">Annuler</ButtonLink>
            <Button type="submit" size="lg" variant="primary" disabled={reserverMutation.isPending} className="w-full sm:w-auto">
              {reserverMutation.isPending ? "Réservation en cours…" : "Confirmer le rendez-vous"}
            </Button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-dvh mx-auto max-w-2xl px-4 pb-16 pt-10">
      {entete}
      <div className="mt-4">
        {creneauxLoading ? <p className="text-center text-ink-muted">Chargement des créneaux…</p> : (
          <>
            <div className="mb-4 flex items-end justify-between">
              <p className="text-label text-ink-muted">{formatJourLong(jour)} — {pro.heureOuverture}h – {pro.heureFermeture}h</p>
              <div className="flex gap-2">
                <Button variant="secondary" size="md" onClick={() => changerSemaine(-1)} disabled={semainePasseeBloquee}>←</Button>
                <Button variant="secondary" size="md" onClick={() => changerSemaine(1)}>→</Button>
              </div>
            </div>
            <div className="overflow-x-auto pb-2"><div className="flex min-w-[600px] gap-1">
              {jours.map((date) => {
                const ferme = !pro.joursOuverts.includes(date.getDay());
                const actif = memeJour(date, jour);
                return <button key={date.toISOString()} type="button" onClick={() => choisirJour(date)} disabled={ferme} aria-pressed={actif} className={cn("flex h-16 flex-col items-center justify-center rounded-md", ferme && "cursor-not-allowed bg-nude text-ink-muted", !ferme && actif && "bg-prune text-on-prune", !ferme && !actif && "border border-line bg-raised hover:border-ink-muted")}><span className={cn("text-label font-normal", !actif && !ferme && "text-ink-muted")}>{formatJourCourt(date)}</span><span className={cn("font-semibold", ferme && "line-through")}>{date.getDate()}</span></button>;
              })}
            </div></div>
            {creneaux.length === 0 || !creneaux.some((creneau) => creneau.libre) ? <p className="mt-6 rounded-md bg-nude p-4 text-center text-ink-muted">{pro.nom} n&apos;a pas de créneau libre ce jour-là.</p> : (
              <div className="mt-6 px-4"><ListeCreneaux titre="Matin" creneaux={matin} heure={heure} onChoisir={setHeure} /><ListeCreneaux titre="Après-midi" creneaux={apresMidi} heure={heure} onChoisir={setHeure} /></div>
            )}
            <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-raised"><div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pb-7 pt-3 sm:pb-4"><div className="min-w-0 flex-1"><p className="text-small text-ink-muted">{formatJourLong(jour)}</p><p className="font-semibold tabular-nums">{heure ? `${heure} – ${fin}` : "Choisissez une heure"}</p></div><Button size="lg" disabled={!heure} onClick={() => setEtape("coordonnees")} className="w-full sm:w-auto">Continuer</Button></div></div>
          </>
        )}
      </div>
    </main>
  );
}

function ListeCreneaux({ titre, creneaux, heure, onChoisir }: { titre: string; creneaux: { heure: string; libre: boolean }[]; heure: string | null; onChoisir: (heure: string) => void }) {
  if (creneaux.length === 0) return null;
  return <div className="mt-5 first:mt-0"><p className="text-label text-ink-muted">{titre}</p><div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label={`Créneaux du ${titre.toLowerCase()}`}>{creneaux.map((creneau) => <button key={creneau.heure} type="button" disabled={!creneau.libre} aria-pressed={creneau.heure === heure} onClick={() => onChoisir(creneau.heure)} className={cn("h-12 rounded-md tabular-nums", !creneau.libre && "cursor-not-allowed bg-nude text-ink-muted line-through", creneau.libre && creneau.heure === heure && "bg-prune font-semibold text-on-prune", creneau.libre && creneau.heure !== heure && "border border-line bg-raised font-semibold hover:border-ink-muted")}>{creneau.heure}</button>)}</div></div>;
}
