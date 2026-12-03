import { Navigate, Route, Routes } from "react-router";
import { ScrollManager } from "@/components/ScrollManager";
import { AbonnementPage } from "@/pages/espace/AbonnementPage";
import { PaiementPage } from "@/pages/espace/PaiementPage";
import { PaiementRetourPage } from "@/pages/espace/PaiementRetourPage";
import { AgendaPage } from "@/pages/espace/AgendaPage";
import { ClientesPage } from "@/pages/espace/ClientesPage";
import { EspaceLayout } from "@/pages/espace/EspaceLayout";
import { HorairesPage } from "@/pages/espace/HorairesPage";
import { PrestationsPage } from "@/pages/espace/PrestationsPage";
import { PersonnaliserPage } from "@/pages/espace/PersonnaliserPage";
import { MarketplacePage } from "@/pages/MarketplacePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { ReserverPage } from "@/pages/ReserverPage";
import { CallbackPage } from "@/pages/CallbackPage";
import { RetourConnexionPage } from "@/pages/RetourConnexionPage";
import { LoginPage } from "@/pages/LoginPage";
import { AccesInterditPage } from "@/pages/AccesInterditPage";
import { SignupPage } from "@/pages/SignupPage";
import { ApercuSignaturePage } from "@/pages/ApercuSignaturePage";
import { PrivateRoute } from "@/components/auth/PrivateRoute";
import { RoutePro } from "@/components/auth/RoutePro";
import { EspaceDecouverte } from "@/components/decouverte/Decouverte";
import { AuthProvider } from "@/contexts/AuthContext";
import { ReglagesPage } from "./pages/espace/ReglagesPage";
import { PagePublique } from "./pages/public/PagePublique";
import { PortfolioPage } from "./pages/espace/PortfolioPage";
import { MessagesPage } from "./pages/espace/MessagesPage";
import { MessagesClientePage } from "./pages/MessagesClientePage";
import { FidelitePage } from "./pages/espace/FidelitePage";
import { MesCartesPage } from "./pages/MesCartesPage";
import { ComptePage } from "./pages/ComptePage";
import { PreferencesEmailsPage } from "./pages/PreferencesEmailsPage";
import { AidePage } from "./pages/AidePage";
import { DemandeSupportPage } from "./pages/DemandeSupportPage";
import { WidgetPage } from "./pages/WidgetPage";
import { WidgetReservationPage } from "./pages/espace/WidgetReservationPage";
import { StudioPage } from "./pages/espace/StudioPage";
import { VisibilitePage } from "./pages/espace/VisibilitePage";
import { EquipePage } from "./pages/espace/EquipePage";
import { RejoindreEquipePage } from "./pages/RejoindreEquipePage";
import { EspaceCollaborateur } from "./pages/collaborateur/EspaceCollaborateur";
import { AgendaCollaborateurPage } from "./pages/collaborateur/AgendaCollaborateurPage";
import { ClientsCollaborateurPage, FicheClientCollaborateurPage } from "./pages/collaborateur/ClientsCollaborateurPage";
import { VillePage } from "./pages/VillePage";
import { RobotsSelonRoute } from "@/components/seo/RobotsSelonRoute";

export default function App() {
  return (
    <AuthProvider>
      <ScrollManager />
      {/* Référencement : « noindex » sur les pages privées (espace pro, compte, messages, widget…) */}
      <RobotsSelonRoute />
      <Routes>
        {/* Côté client (pages publiques) */}
        <Route path="/" element={<MarketplacePage />} />
        {/* Page publique unique : adresse choisie dans Réglages, ancien slug ou identifiant */}
        <Route path="/pros/:slug" element={<PagePublique />} />
        <Route path="/pros/:slug/reserver" element={<ReserverPage />} />
        {/* Pages ville : « prothésiste ongulaire à Tours » (référencement local) */}
        <Route path="/prothesiste-ongulaire/:ville" element={<VillePage />} />
        <Route path="/prothesiste-ongulaire" element={<Navigate to="/" replace />} />

        {/* Messagerie côté client (la page gère elle-même l'absence de connexion) */}
        <Route path="/messages" element={<MessagesClientePage />} />
        <Route path="/messages/:conversationId" element={<MessagesClientePage />} />

        {/* « Gérer mes e-mails » : lien en bas de chaque e-mail, sans connexion */}
        <Route path="/emails" element={<PreferencesEmailsPage />} />

        {/* Widget de réservation, affiché dans un cadre sur le site du pro (et /widget/apercu pour l'éditeur) */}
        <Route path="/widget/:cle" element={<WidgetPage />} />

        {/* Aide et contact (Gloss) : clients et visiteurs */}
        <Route path="/aide" element={<AidePage />} />

        {/* Cartes de fidélité côté client */}
        <Route path="/fidelite" element={<MesCartesPage />} />

        {/* Auth */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<SignupPage />} />
        <Route path="/callback" element={<CallbackPage />} />
        {/* Retour de Google (et des futurs fournisseurs) : session, choix du profil, redirection */}
        <Route path="/connexion/retour" element={<RetourConnexionPage />} />
        <Route path="/acces-interdit" element={<AccesInterditPage />} />

        {/* Invitation dans l'équipe d'un salon (lien reçu par e-mail) */}
        <Route path="/rejoindre/:cle" element={<RejoindreEquipePage />} />

        {/* Paramètres du compte disponibles aux deux rôles */}
        <Route element={<PrivateRoute />}>
          <Route path="/compte" element={<ComptePage />} />
          <Route path="/aide/demandes/:id" element={<DemandeSupportPage />} />
          {/* Espace d'un collaborateur : son agenda et ses clients */}
          <Route path="/collaborateur" element={<EspaceCollaborateur />}>
            <Route index element={<AgendaCollaborateurPage />} />
            <Route path="clients" element={<ClientsCollaborateurPage />} />
            <Route path="clients/:id" element={<FicheClientCollaborateurPage />} />
          </Route>
        </Route>

        {/* Contenu du cadre d'aperçu de l'éditeur Signature (vérifie lui-même le rôle pro) */}
        <Route path="/apercu-signature" element={<ApercuSignaturePage />} />

        {/* Espace pro : le contrôle du rôle passe avant la mise en page, puis Gloss (découverte) entoure toutes les pages */}
        <Route element={<RoutePro />}>
          <Route element={<EspaceDecouverte />}>
            <Route path="/espace" element={<EspaceLayout />}>
              <Route index element={<Navigate to="agenda" replace />} />
              <Route path="agenda" element={<AgendaPage />} />
              <Route path="clientes" element={<ClientesPage />} />
              <Route path="equipe" element={<EquipePage />} />
              <Route path="prestations" element={<PrestationsPage />} />
              <Route path="horaires" element={<HorairesPage />} />
              <Route path="reglages" element={<ReglagesPage />} />
              <Route path="personnaliser" element={<PersonnaliserPage />} />
              <Route path="widget" element={<WidgetReservationPage />} />
              <Route path="studio" element={<StudioPage />} />
              <Route path="visibilite" element={<VisibilitePage />} />
              <Route path="abonnement" element={<AbonnementPage />} />
              <Route path="abonnement/paiement" element={<PaiementPage />} />
              {/* Retour de Stripe après le paiement : attend la confirmation du webhook */}
              <Route path="abonnement/paiement/retour" element={<PaiementRetourPage />} />
              <Route path="aide" element={<AidePage />} />
              <Route path="aide/demandes/:id" element={<DemandeSupportPage />} />
              <Route path="portfolio" element={<PortfolioPage />} />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="messages/:conversationId" element={<MessagesPage />} />
              <Route path="fidelite" element={<FidelitePage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AuthProvider>
  );
}
