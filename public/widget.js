/*!
 * Prestia : widget de réservation.
 * À inclure une fois par page : <script src="https://VOTRE-ADRESSE-PRESTIA/widget.js" async></script>
 *
 *   <div data-prestia-widget="CLÉ"></div>          le parcours de réservation dans la page
 *   <div data-prestia-bouton="CLÉ" …></div>        un bouton qui ouvre la réservation dans une fenêtre
 *   <div data-prestia-flottant="CLÉ" …></div>      un bouton flottant, dans un coin de l'écran
 *   <a data-prestia-ouvrir="CLÉ" href="…">…</a>    n'importe quel lien ou bouton de votre site
 *
 * Après chaque réservation, l'événement « prestia:reservation » est émis sur window
 * (detail : cle, prestation, debut, fin, prixCentimes), par exemple pour vos statistiques.
 * PrestiaWidget.ouvrir("CLÉ") ouvre la fenêtre depuis votre propre code.
 */
(function () {
  "use strict";

  if (window.PrestiaWidget && window.PrestiaWidget.version) {
    window.PrestiaWidget.analyser();
    return;
  }

  var script =
    document.currentScript ||
    (function () {
      var liste = document.querySelectorAll('script[src*="widget.js"]');
      return liste[liste.length - 1];
    })();
  var ORIGINE = new URL(script && script.src ? script.src : window.location.href).origin;
  var TYPE = "prestia:widget";
  var Z = 2147483000;
  var FORMES = { pilule: "999px", arrondi: "10px", carre: "2px" };

  /** Cadres ouverts : { iframe, mode, conteneur, cle }. */
  var cadres = [];
  /** Fenêtre ouverte (une à la fois), et fenêtres gardées par clé pour reprendre là où on en était. */
  var fenetreOuverte = null;
  var fenetres = {};

  var reduireAnimations = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function cleValide(cle) {
    return /^[a-z0-9]{12,32}$/i.test(cle || "");
  }

  function adresse(cle, mode) {
    return ORIGINE + "/widget/" + encodeURIComponent(cle.toLowerCase()) + "?mode=" + mode + "&site=" + encodeURIComponent(window.location.origin);
  }

  function creerCadre(cle, mode) {
    var iframe = document.createElement("iframe");
    iframe.src = adresse(cle, mode);
    iframe.title = "Prendre rendez-vous";
    iframe.setAttribute("allowtransparency", "true");
    iframe.style.cssText = "display:block;width:100%;border:0;margin:0;padding:0;background:transparent;color-scheme:normal;";
    var cadre = { iframe: iframe, mode: mode, cle: cle, conteneur: null };
    cadres.push(cadre);
    return cadre;
  }

  function oublierCadre(cadre) {
    cadres = cadres.filter(function (c) {
      return c !== cadre;
    });
  }

  /* ---------------------------------------------------------------- */
  /* Dans la page                                                      */
  /* ---------------------------------------------------------------- */

  function integrer(conteneur, cle) {
    var cadre = creerCadre(cle, "integre");
    cadre.conteneur = conteneur;
    cadre.iframe.style.height = "680px";
    cadre.iframe.style.transition = reduireAnimations ? "" : "height .15s ease";
    conteneur.innerHTML = "";
    conteneur.appendChild(cadre.iframe);
  }

  /* ---------------------------------------------------------------- */
  /* Boutons                                                           */
  /* ---------------------------------------------------------------- */

  var ICONE =
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>';

  function lire(element, nom, defaut) {
    var v = element.getAttribute("data-" + nom);
    return v === null || v === "" ? defaut : v;
  }

  function couleurSure(v, defaut) {
    return /^#[0-9a-f]{6}$/i.test(v || "") ? v : defaut;
  }

  function creerBouton(source, cle) {
    var texte = lire(source, "texte", "Prendre rendez-vous");
    var grand = lire(source, "taille", "normal") === "grand";
    var bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "prestia-bouton";
    bouton.style.cssText = [
      "display:inline-flex",
      "align-items:center",
      "justify-content:center",
      "gap:8px",
      "margin:0",
      "border:0",
      "cursor:pointer",
      "font:inherit",
      "font-weight:600",
      "line-height:1.2",
      "text-decoration:none",
      "font-size:" + (grand ? "18px" : "16px"),
      "padding:" + (grand ? "16px 30px" : "12px 22px"),
      "border-radius:" + (FORMES[lire(source, "forme", "pilule")] || FORMES.pilule),
      "background:" + couleurSure(lire(source, "couleur"), "#7A2E4D"),
      "color:" + couleurSure(lire(source, "texte-couleur"), "#FFFFFF"),
      "box-shadow:0 1px 2px rgba(0,0,0,.08),0 6px 18px rgba(0,0,0,.12)",
      "transition:transform .15s ease, box-shadow .15s ease",
    ].join(";");
    bouton.innerHTML = (lire(source, "icone", "oui") === "non" ? "" : ICONE) + "<span></span>";
    bouton.lastChild.textContent = texte;
    bouton.setAttribute("aria-haspopup", "dialog");
    bouton.addEventListener("mouseenter", function () {
      if (!reduireAnimations) bouton.style.transform = "translateY(-1px)";
    });
    bouton.addEventListener("mouseleave", function () {
      bouton.style.transform = "";
    });
    bouton.addEventListener("click", function () {
      ouvrir(cle, { largeur: Number(lire(source, "largeur", "760")), declencheur: bouton });
    });
    return bouton;
  }

  function boutonDansPage(conteneur, cle) {
    conteneur.innerHTML = "";
    conteneur.appendChild(creerBouton(conteneur, cle));
  }

  function boutonFlottant(source, cle) {
    var bouton = creerBouton(source, cle);
    var gauche = lire(source, "position", "droite") === "gauche";
    bouton.style.position = "fixed";
    bouton.style.bottom = "calc(20px + env(safe-area-inset-bottom, 0px))";
    bouton.style[gauche ? "left" : "right"] = "20px";
    bouton.style.zIndex = String(Z);
    bouton.style.boxShadow = "0 2px 6px rgba(0,0,0,.14),0 12px 32px rgba(0,0,0,.22)";
    source.innerHTML = "";
    document.body.appendChild(bouton);
  }

  /* ---------------------------------------------------------------- */
  /* Fenêtre                                                           */
  /* ---------------------------------------------------------------- */

  function creerFenetre(cle, largeur) {
    var fond = document.createElement("div");
    fond.style.cssText =
      "position:fixed;inset:0;z-index:" + (Z + 600) + ";display:none;align-items:center;justify-content:center;" +
      "background:rgba(20,12,16,.55);padding:24px;box-sizing:border-box;opacity:0;" +
      (reduireAnimations ? "" : "transition:opacity .18s ease;");

    var panneau = document.createElement("div");
    panneau.setAttribute("role", "dialog");
    panneau.setAttribute("aria-modal", "true");
    panneau.setAttribute("aria-label", "Prendre rendez-vous");
    panneau.style.cssText =
      "position:relative;width:100%;max-width:" + Math.max(360, Math.min(largeur || 760, 1080)) + "px;height:100%;max-height:880px;" +
      "background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.35);";

    var fermer = document.createElement("button");
    fermer.type = "button";
    fermer.setAttribute("aria-label", "Fermer");
    fermer.innerHTML =
      '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    fermer.style.cssText =
      "position:absolute;top:10px;right:10px;z-index:2;width:40px;height:40px;border-radius:999px;border:0;cursor:pointer;" +
      "display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.92);color:#2A1A24;box-shadow:0 1px 4px rgba(0,0,0,.2);";

    var cadre = creerCadre(cle, "fenetre");
    cadre.iframe.style.height = "100%";

    panneau.appendChild(cadre.iframe);
    panneau.appendChild(fermer);
    fond.appendChild(panneau);
    document.body.appendChild(fond);

    var fenetre = { cle: cle, fond: fond, panneau: panneau, fermer: fermer, cadre: cadre, aRefaire: false, declencheur: null, debordement: "" };
    fermer.addEventListener("click", function () {
      fermerFenetre();
    });
    fond.addEventListener("click", function (e) {
      if (e.target === fond) fermerFenetre();
    });
    ajusterFenetre(fenetre);
    return fenetre;
  }

  function ajusterFenetre(fenetre) {
    var petit = window.innerWidth < 640;
    fenetre.fond.style.padding = petit ? "0" : "24px";
    fenetre.panneau.style.borderRadius = petit ? "0" : "20px";
    fenetre.panneau.style.maxHeight = petit ? "none" : "880px";
  }

  function ouvrir(cle, options) {
    options = options || {};
    if (!cleValide(cle)) {
      if (window.console) console.warn("Prestia : clé de widget invalide (" + cle + ").");
      return;
    }
    if (fenetreOuverte) fermerFenetre();
    var fenetre = fenetres[cle];
    // Après une réservation, la fenêtre suivante repart du début.
    if (fenetre && fenetre.aRefaire) {
      fenetre.fond.parentNode && fenetre.fond.parentNode.removeChild(fenetre.fond);
      oublierCadre(fenetre.cadre);
      fenetre = null;
    }
    if (!fenetre) fenetre = fenetres[cle] = creerFenetre(cle, options.largeur);
    fenetre.declencheur = options.declencheur || document.activeElement;
    fenetre.debordement = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    ajusterFenetre(fenetre);
    fenetre.fond.style.display = "flex";
    requestAnimationFrame(function () {
      fenetre.fond.style.opacity = "1";
    });
    fenetreOuverte = fenetre;
    fenetre.fermer.focus();
  }

  function fermerFenetre() {
    var fenetre = fenetreOuverte;
    if (!fenetre) return;
    fenetreOuverte = null;
    fenetre.fond.style.opacity = "0";
    setTimeout(
      function () {
        if (fenetreOuverte !== fenetre) fenetre.fond.style.display = "none";
      },
      reduireAnimations ? 0 : 180,
    );
    document.documentElement.style.overflow = fenetre.debordement;
    if (fenetre.declencheur && fenetre.declencheur.focus) fenetre.declencheur.focus();
  }

  document.addEventListener("keydown", function (e) {
    if (!fenetreOuverte) return;
    if (e.key === "Escape") fermerFenetre();
    // La touche Tab reste dans la fenêtre (bouton Fermer ↔ réservation).
    if (e.key === "Tab" && document.activeElement === fenetreOuverte.fermer) {
      e.preventDefault();
      fenetreOuverte.cadre.iframe.focus();
    }
  });

  window.addEventListener("resize", function () {
    if (fenetreOuverte) ajusterFenetre(fenetreOuverte);
  });

  /* ---------------------------------------------------------------- */
  /* Messages du widget                                                */
  /* ---------------------------------------------------------------- */

  window.addEventListener("message", function (e) {
    if (e.origin !== ORIGINE) return;
    var d = e.data;
    if (!d || d.type !== TYPE) return;
    var cadre = null;
    for (var i = 0; i < cadres.length; i++) if (cadres[i].iframe.contentWindow === e.source) cadre = cadres[i];
    if (!cadre) return;

    if (d.evenement === "hauteur" && cadre.mode === "integre" && typeof d.hauteur === "number") {
      cadre.iframe.style.height = Math.max(200, Math.min(d.hauteur, 6000)) + "px";
    } else if (d.evenement === "etape" && cadre.mode === "integre") {
      // Nouvelle étape : on remonte au début du widget s'il est sorti de l'écran.
      var haut = cadre.iframe.getBoundingClientRect().top;
      if (haut < 0) window.scrollBy({ top: haut - 16, behavior: reduireAnimations ? "auto" : "smooth" });
    } else if (d.evenement === "confirme") {
      if (cadre.mode === "fenetre" && fenetres[cadre.cle]) fenetres[cadre.cle].aRefaire = true;
      var detail = { cle: cadre.cle };
      var rdv = d.rendezVous || {};
      for (var k in rdv) if (Object.prototype.hasOwnProperty.call(rdv, k)) detail[k] = rdv[k];
      var evenement;
      try {
        evenement = new CustomEvent("prestia:reservation", { detail: detail, bubbles: true });
      } catch (erreur) {
        evenement = document.createEvent("CustomEvent");
        evenement.initCustomEvent("prestia:reservation", true, false, detail);
      }
      (cadre.conteneur || window).dispatchEvent(evenement);
      if (cadre.conteneur) window.dispatchEvent(new CustomEvent("prestia:reservation", { detail: detail }));
    } else if (d.evenement === "fermer" && cadre.mode === "fenetre") {
      fermerFenetre();
    }
  });

  /* ---------------------------------------------------------------- */
  /* Recherche des emplacements                                        */
  /* ---------------------------------------------------------------- */

  function preparer(selecteur, attribut, faire) {
    var elements = document.querySelectorAll(selecteur);
    for (var i = 0; i < elements.length; i++) {
      var element = elements[i];
      if (element.getAttribute("data-prestia-pret")) continue;
      var cle = (element.getAttribute(attribut) || "").trim();
      element.setAttribute("data-prestia-pret", "1");
      if (!cleValide(cle)) {
        if (window.console) console.warn("Prestia : clé de widget invalide (" + cle + ").");
        continue;
      }
      faire(element, cle);
    }
  }

  function analyser() {
    preparer("[data-prestia-widget]", "data-prestia-widget", integrer);
    preparer("[data-prestia-bouton]", "data-prestia-bouton", boutonDansPage);
    preparer("[data-prestia-flottant]", "data-prestia-flottant", boutonFlottant);
  }

  // Liens et boutons du site : ouvrent la fenêtre plutôt que de quitter la page.
  document.addEventListener("click", function (e) {
    var cible = e.target && e.target.closest ? e.target.closest("[data-prestia-ouvrir]") : null;
    if (!cible) return;
    var cle = (cible.getAttribute("data-prestia-ouvrir") || "").trim();
    if (!cleValide(cle)) return;
    e.preventDefault();
    ouvrir(cle, { largeur: Number(lire(cible, "largeur", "760")), declencheur: cible });
  });

  window.PrestiaWidget = {
    version: "1",
    analyser: analyser,
    ouvrir: function (cle, options) {
      ouvrir(String(cle || ""), options);
    },
    fermer: fermerFenetre,
  };

  function demarrer() {
    analyser();
    // Sites qui ajoutent leurs blocs après coup (constructeurs de sites, pages dynamiques).
    if (window.MutationObserver) {
      var attente = null;
      new MutationObserver(function () {
        if (attente) return;
        attente = setTimeout(function () {
          attente = null;
          analyser();
        }, 200);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
