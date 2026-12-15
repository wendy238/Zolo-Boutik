import React from 'react';
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  KeyRound,
  LogIn,
  ShieldCheck,
  UserPlus,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth }) => {
  return (
    <div className="landing-page">
      {/* Header */}
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <a href="#top" className="landing-brand" aria-label="Zolo Boutik">
            <img src="/logo-full.png" alt="Zolo Boutik" className="landing-wordmark" />
          </a>

          <div className="landing-nav-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenAuth('login')}
            >
              <LogIn size={15} />
              <span>Connexion</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onOpenAuth('signup')}
            >
              <UserPlus size={15} />
              <span>S'inscrire</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero centré */}
      <section id="top" className="landing-hero">
        <div className="landing-container landing-hero-centered">
          <div className="landing-eyebrow">
            <span className="gold-dot" />
            <span>Pensé pour les boutiques & commerces</span>
          </div>

          <h1 className="landing-h1">
            Gère tes ventes et ta caisse{' '}
            <span className="text-primary">depuis ton téléphone</span>
          </h1>

          <p className="landing-subtitle">
            Fini les feuilles mélangées et les calculs à la main. Enregistre chaque vente en 1
            clic, obtiens automatiquement ton bilan trié par produit et contrôle ta caisse en
            Gourdes (HTG) en toute sécurité.
          </p>

          <div className="landing-cta-row centered">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => onOpenAuth('signup')}
            >
              <span>Créer un compte gratuitement</span>
              <ArrowRight size={17} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => onOpenAuth('login')}
            >
              <LogIn size={16} />
              <span>Se connecter</span>
            </button>
          </div>

          <div className="landing-trust-list centered">
            <span>
              <ShieldCheck size={15} className="text-primary" /> Données sauvegardées dans le cloud
            </span>
            <span>
              <WifiOff size={15} className="text-primary" /> Résiste aux coupures internet
            </span>
            <span>
              <Users size={15} className="text-primary" /> Multi-boutiques & équipe
            </span>
          </div>

          {/* Aperçu mobile centré */}
          <div className="landing-phone-wrap" aria-hidden="true">
            <div className="phone-mockup">
              <div className="phone-notch" />
              <div className="phone-screen">
                <div className="mock-topbar">
                  <div className="row-gap-xs">
                    <img src="/logo.png" alt="" className="mock-logo" />
                    <div style={{ textAlign: 'left' }}>
                      <div className="mock-shop">Ma Boutique</div>
                      <div className="mock-sync">
                        <Cloud size={10} /> Synchronisée
                      </div>
                    </div>
                  </div>
                  <div className="mock-total-pill">
                    <span>Aujourd'hui</span>
                    <strong>4 650 HTG</strong>
                  </div>
                </div>

                <div className="mock-section-label">Bilan trié automatiquement</div>

                <div className="mock-rows">
                  <div className="mock-row">
                    <span className="mock-cat" style={{ background: '#E0F2FE', color: '#0369A1' }}>
                      <CategoryIcon category="boissons" size={13} />
                    </span>
                    <div className="mock-row-main">
                      <strong>Cola Couronne</strong>
                      <span>12 × 75 G • Reste 12</span>
                    </div>
                    <strong className="mock-amt">900 G</strong>
                  </div>

                  <div className="mock-row">
                    <span className="mock-cat" style={{ background: '#FEF3C7', color: '#B45309' }}>
                      <CategoryIcon category="alimentaire" size={13} />
                    </span>
                    <div className="mock-row-main">
                      <strong>Spaghetti (paquet)</strong>
                      <span>6 × 125 G • Reste 14</span>
                    </div>
                    <strong className="mock-amt">750 G</strong>
                  </div>

                  <div className="mock-row">
                    <span className="mock-cat" style={{ background: '#FCE7F3', color: '#BE185D' }}>
                      <CategoryIcon category="snacks" size={13} />
                    </span>
                    <div className="mock-row-main">
                      <strong>Biscuit</strong>
                      <span>10 × 35 G • Reste 20</span>
                    </div>
                    <strong className="mock-amt">350 G</strong>
                  </div>
                </div>

                <div className="mock-verdict">
                  <CheckCircle2 size={16} />
                  <div style={{ textAlign: 'left' }}>
                    <strong>Caisse exacte (0 HTG d'écart)</strong>
                    <span>Billets vérifiés • Prêt à partager</span>
                  </div>
                </div>

                <div className="mock-code-chip">
                  <KeyRound size={12} />
                  <span>Code boutique :</span>
                  <strong>ZOLO-4829</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Fonctionnalités */}
      <section className="landing-section">
        <div className="landing-container">
          <div className="landing-section-head">
            <h2>Tout ce qu'il faut pour gérer ta boutique sans stress</h2>
            <p className="muted">
              Simple, rapide et conçu pour être utilisé d'une seule main sur téléphone.
            </p>
          </div>

          <div className="landing-features-grid">
            <div className="feature-card centered">
              <div className="feature-icon">
                <Zap size={20} />
              </div>
              <h3>Ventes en 1 clic</h3>
              <p>
                Touche un produit pour enregistrer la vente immédiatement. Bouton Annuler en cas
                d'erreur, quantités multiples et articles hors catalogue.
              </p>
            </div>

            <div className="feature-card centered">
              <div className="feature-icon">
                <ClipboardCheck size={20} />
              </div>
              <h3>Tri & calcul automatique</h3>
              <p>
                Toutes les ventes mélangées de la journée sont regroupées et triées produit par
                produit avec quantités, sous-totaux et stock restant.
              </p>
            </div>

            <div className="feature-card centered">
              <div className="feature-icon">
                <Banknote size={20} />
              </div>
              <h3>Contrôle de caisse & billets HTG</h3>
              <p>
                Compteur de billets intégré (1000, 500, 250, 100, 50, 25, 10, 5 G), gestion des
                dépenses et vérification instantanée des écarts.
              </p>
            </div>

            <div className="feature-card centered">
              <div className="feature-icon">
                <Users size={20} />
              </div>
              <h3>Multi-téléphones & sauvegarde cloud</h3>
              <p>
                Partage ton Code Boutique avec tes collègues ou le patron pour synchroniser en
                direct. Tes ventes et ton historique restent toujours protégés.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3 étapes */}
      <section className="landing-section landing-section-soft">
        <div className="landing-container">
          <div className="landing-section-head">
            <h2>Opérationnel en 2 minutes</h2>
            <p className="muted">Aucun matériel spécial requis : juste ton téléphone.</p>
          </div>

          <div className="landing-steps-grid">
            <div className="step-card centered">
              <span className="step-num">01</span>
              <h3>Crée ton compte et ta boutique</h3>
              <p>
                Inscris-toi en quelques secondes, nomme ta boutique et ajoute tes propres produits
                avec leurs prix en HTG.
              </p>
            </div>
            <div className="step-card centered">
              <span className="step-num">02</span>
              <h3>Encaisse en 1 tap</h3>
              <p>
                À chaque client, touche simplement le produit vendu. Le stock et le total du jour
                se mettent à jour tout seuls.
              </p>
            </div>
            <div className="step-card centered">
              <span className="step-num">03</span>
              <h3>Contrôle & partage</h3>
              <p>
                Vérifie ta caisse, envoie le récapitulatif sur WhatsApp ou en PDF, puis clôture la
                journée pour archiver ton historique.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA centré */}
      <section className="landing-section">
        <div className="landing-container">
          <div className="landing-cta-box centered">
            <div className="landing-cta-text">
              <h2>Prêt à simplifier la gestion de ta boutique ?</h2>
              <p>
                Crée ton compte gratuitement pour sauvegarder tes produits, tes ventes et ta caisse
                sans jamais rien perdre.
              </p>
            </div>
            <div className="landing-cta-actions centered">
              <button
                type="button"
                className="btn btn-cta-white btn-lg"
                onClick={() => onOpenAuth('signup')}
              >
                <span>Créer mon compte</span>
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                className="btn btn-cta-ghost btn-lg"
                onClick={() => onOpenAuth('login')}
              >
                <LogIn size={16} />
                <span>Déjà un compte ? Connexion</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer centré */}
      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner centered">
          <img src="/logo-full.png" alt="Zolo Boutik" className="landing-footer-logo" />
          <span className="muted small">
            Gère tes ventes, ton stock et ta caisse simplement depuis ton téléphone.
          </span>
        </div>
      </footer>
    </div>
  );
};
