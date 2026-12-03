import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { Badge, IconeCoche, IconeMail, boutonAlerte, boutonSecondaire, cx } from "@/components/espace/EspaceUI";
import { formatDate } from "@/lib/affichage";
import { FOURNISSEURS, ORDRE_FOURNISSEURS, estFournisseur, libelleOuverture, type Fournisseur } from "@/lib/connexionSociale";
import {
  CLE_FOURNISSEURS,
  CLE_IDENTITES,
  ErreurConnexionSociale,
  fournisseursActifs,
  lierFournisseur,
  mesIdentites,
  retirerIdentite,
  type Identite,
} from "@/lib/connexionSocialeService";

/** Icône de la section, dans le style des autres icônes de la page Compte. */
export const IconeCle = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="15" r="4" />
    <path d="m10.8 12.2 8.7-8.7M16 7l2.5 2.5M18.5 4.5 21 7" />
  </svg>
);

/**
 * Moyens de connexion du compte : e-mail et mot de passe, Google, Apple.
 * Pour Apple, l'adresse affichée peut être une adresse relais masquée : la montrer est demandé par Apple.
 * Relier un compte Google demande la « liaison manuelle » dans Supabase ; le retirer, au moins un autre moyen.
 */
export function MethodesConnexion() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const identites = useQuery({ queryKey: CLE_IDENTITES, queryFn: mesIdentites });
  const { data: actifs = ORDRE_FOURNISSEURS } = useQuery({ queryKey: CLE_FOURNISSEURS, queryFn: fournisseursActifs, staleTime: 30 * 60_000 });
  const [aRetirer, setARetirer] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ton: "succes" | "erreur"; texte: string } | null>(() => {
    const liee = (location.state as { liaison?: unknown } | null)?.liaison;
    return estFournisseur(liee) ? { ton: "succes", texte: `Votre compte ${FOURNISSEURS[liee].nom} est relié. Vous pouvez l'utiliser pour vous connecter.` } : null;
  });

  const lier = useMutation({
    mutationFn: lierFournisseur,
    onError: (e) => setMessage({ ton: "erreur", texte: e instanceof ErreurConnexionSociale ? e.message : "La liaison n'a pas pu démarrer." }),
  });
  const retirer = useMutation({
    mutationFn: retirerIdentite,
    onSuccess: (_, identite) => {
      setARetirer(null);
      const nom = estFournisseur(identite.fournisseur) ? FOURNISSEURS[identite.fournisseur].nom : identite.fournisseur;
      setMessage({ ton: "succes", texte: `Le compte ${nom} est retiré. Il ne permet plus d'ouvrir votre compte Prestia.` });
      return queryClient.invalidateQueries({ queryKey: CLE_IDENTITES });
    },
    onError: (e) => setMessage({ ton: "erreur", texte: e instanceof ErreurConnexionSociale ? e.message : "Le retrait n'a pas abouti." }),
  });

  if (identites.isPending) {
    return <p className="text-small text-ink-muted">Chargement de vos moyens de connexion…</p>;
  }
  if (identites.isError) {
    return (
      <p role="alert" className="text-small text-alerte">
        Vos moyens de connexion n'ont pas pu être chargés.
      </p>
    );
  }

  const liste = identites.data;
  const email = liste.find((i) => i.fournisseur === "email");
  const plusieurs = liste.length > 1;
  // Fournisseurs à montrer : ceux activés, plus ceux déjà reliés (même si désactivés depuis).
  const fournisseurs = ORDRE_FOURNISSEURS.filter((f) => actifs.includes(f) || liste.some((i) => i.fournisseur === f));

  return (
    <div>
      <ul className="divide-y divide-line rounded-md border border-line">
        {email && (
          <Ligne
            icone={
              <span className="text-prune">
                <IconeMail taille={18} />
              </span>
            }
            titre="E-mail et mot de passe"
            detail={email.email}
            etat={<Badge ton="nude">Actif</Badge>}
          />
        )}
        {fournisseurs.map((f) => {
          const identite = liste.find((i) => i.fournisseur === f);
          return (
            <LigneFournisseur
              key={f}
              fournisseur={f}
              identite={identite}
              peutRetirer={plusieurs}
              confirmation={!!identite && aRetirer === identite.id}
              enCours={(lier.isPending && lier.variables === f) || (retirer.isPending && retirer.variables?.id === identite?.id)}
              onLier={() => {
                setMessage(null);
                lier.mutate(f);
              }}
              onDemanderRetrait={() => {
                setMessage(null);
                setARetirer(identite?.id ?? null);
              }}
              onAnnulerRetrait={() => setARetirer(null)}
              onRetirer={() => identite && retirer.mutate(identite)}
            />
          );
        })}
      </ul>
      {message && (
        <p
          role={message.ton === "erreur" ? "alert" : "status"}
          className={cx("mt-3 flex items-start gap-2 text-small", message.ton === "erreur" ? "text-alerte" : "text-sauge")}
        >
          {message.ton === "succes" && (
            <span className="mt-0.5">
              <IconeCoche taille={14} />
            </span>
          )}
          <span>{message.texte}</span>
        </p>
      )}
    </div>
  );
}

function LigneFournisseur({
  fournisseur,
  identite,
  peutRetirer,
  confirmation,
  enCours,
  onLier,
  onDemanderRetrait,
  onAnnulerRetrait,
  onRetirer,
}: {
  fournisseur: Fournisseur;
  identite: Identite | undefined;
  peutRetirer: boolean;
  confirmation: boolean;
  enCours: boolean;
  onLier: () => void;
  onDemanderRetrait: () => void;
  onAnnulerRetrait: () => void;
  onRetirer: () => void;
}) {
  const { nom, icone: logo } = FOURNISSEURS[fournisseur];
  const [logoVisible, setLogoVisible] = useState(true);
  const icone = logoVisible ? (
    <img src={logo} alt="" width={18} height={18} className="size-[18px]" onError={() => setLogoVisible(false)} />
  ) : (
    <span className="text-small font-semibold text-ink">{nom[0]}</span>
  );

  if (!identite) {
    return (
      <Ligne
        icone={icone}
        titre={nom}
        detail="Non relié"
        etat={
          <button
            type="button"
            className={cx(boutonSecondaire, "h-10 text-small")}
            disabled={enCours}
            onClick={onLier}
            aria-label={enCours ? libelleOuverture(fournisseur) : `Relier mon compte ${nom}`}
          >
            {enCours ? (
              "Ouverture…"
            ) : (
              <>
                <span className="sm:hidden">Relier</span>
                <span className="hidden sm:inline">Relier mon compte {nom}</span>
              </>
            )}
          </button>
        }
      />
    );
  }

  return (
    <Ligne
      icone={icone}
      titre={nom}
      detail={[identite.email, identite.depuis ? `relié le ${formatDate(identite.depuis)}` : null].filter(Boolean).join(" · ")}
      etat={
        confirmation ? null : peutRetirer ? (
          <button type="button" className={cx(boutonAlerte, "h-10 text-small")} onClick={onDemanderRetrait}>
            Retirer
          </button>
        ) : (
          <Badge ton="nude">Actif</Badge>
        )
      }
    >
      {confirmation && (
        <div className="mt-3 rounded-md bg-nude p-3 text-small text-ink">
          <p>Vous ne pourrez plus vous connecter avec {nom}. Vos autres moyens de connexion restent actifs.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={cx(boutonAlerte, "h-10 bg-raised")} disabled={enCours} onClick={onRetirer}>
              {enCours ? "Retrait…" : `Retirer ${nom}`}
            </button>
            <button type="button" className={cx(boutonSecondaire, "h-10")} disabled={enCours} onClick={onAnnulerRetrait}>
              Garder
            </button>
          </div>
        </div>
      )}
      {!peutRetirer && <p className="mt-2 text-small text-ink-muted">C'est votre seul moyen de connexion : il ne peut pas être retiré.</p>}
    </Ligne>
  );
}

function Ligne({
  icone,
  titre,
  detail,
  etat,
  children,
}: {
  icone: ReactNode;
  titre: string;
  detail: string | null;
  etat: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="px-4 py-3.5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full border border-line bg-raised">
          {icone}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{titre}</p>
          {detail && <p className="truncate text-small text-ink-muted">{detail}</p>}
        </div>
        {etat && <div className="flex-none">{etat}</div>}
      </div>
      {children}
    </li>
  );
}
