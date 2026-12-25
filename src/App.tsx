import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  ClipboardCheck,
  Cloud,
  CreditCard,
  Crown,
  Download,
  HelpCircle,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  ShoppingBag,
  Smartphone,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppView, CurrencyCode } from './types';
import { getFreshAccessToken } from './lib/supabase';
import { useCloudAuth } from './hooks/useCloudAuth';
import { useBoutikStore } from './hooks/useBoutikStore';
import { usePwaInstall } from './hooks/usePwaInstall';
import { formatDateFr, formatMoney, normalizeCurrency } from './utils/format';
import { computeDayTotals, computeProductSummary } from './utils/summary';
import { SellTab } from './components/SellTab';
import { PrintReport } from './components/PrintReport';
import { ShopAuthModal } from './components/ShopAuthModal';
import { LandingPage } from './components/LandingPage';

const ControlTab = lazy(() =>
  import('./components/ControlTab').then((m) => ({ default: m.ControlTab })),
);
const StockTab = lazy(() =>
  import('./components/StockTab').then((m) => ({ default: m.StockTab })),
);
const HistoryTab = lazy(() =>
  import('./components/HistoryTab').then((m) => ({ default: m.HistoryTab })),
);
const AdminTab = lazy(() =>
  import('./components/AdminTab').then((m) => ({ default: m.AdminTab })),
);
const SettingsTab = lazy(() =>
  import('./components/SettingsTab').then((m) => ({ default: m.SettingsTab })),
);
const SubscriptionPage = lazy(() =>
  import('./components/MenuPages').then((m) => ({ default: m.SubscriptionPage })),
);
const SupportPage = lazy(() =>
  import('./components/MenuPages').then((m) => ({ default: m.SupportPage })),
);
const SaasAdminView = lazy(() =>
  import('./components/SaasAdminView').then((m) => ({ default: m.SaasAdminView })),
);

interface ToastState {
  message: string;
  undoSaleId?: string;
}

const INSTALL_DISMISSED_KEY = 'zolo_boutik_install_banner_dismissed';

export function App() {
  const auth = useCloudAuth();
  const pwa = usePwaInstall();

  const notify = (message: string, undoSaleId?: string) => {
    setToast({ message, undoSaleId });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, undoSaleId ? 3800 : 2800);
  };

  const store = useBoutikStore({
    activeShop: auth.activeShop,
    sellerName: auth.displayName,
    isReadOnly: auth.subscriptionInfo.isReadOnly,
    onReadOnlyBlocked: () => {
      notify('Abonnement expiré — Mode lecture seule actif. Renouvelle pour modifier.');
      setActiveTab('subscription');
    },
  });
  const { data, syncStatus } = store;

  const [activeTab, setActiveTab] = useState<AppView>('sell');
  const [showMainMenu, setShowMainMenu] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('signup');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [openAddProductSignal, setOpenAddProductSignal] = useState(0);
  const [showInstallGuideModal, setShowInstallGuideModal] = useState(false);
  const [showSaasConsole, setShowSaasConsole] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.hash === '#saas-admin' ||
      new URLSearchParams(window.location.search).get('saas') === 'admin'
    );
  });
  const [installBannerDismissed, setInstallBannerDismissed] = useState<boolean>(
    () => localStorage.getItem(INSTALL_DISMISSED_KEY) === '1',
  );
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [newPasswordBusy, setNewPasswordBusy] = useState(false);
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  // Synchroniser téléphone / adresse / type depuis le cloud quand la boutique active change
  useEffect(() => {
    if (!auth.activeShop) return;
    const patch: Record<string, string> = {};
    if (auth.activeShop.phone !== undefined && auth.activeShop.phone !== data.settings.shopPhone) {
      patch.shopPhone = auth.activeShop.phone;
    }
    if (auth.activeShop.address !== undefined && auth.activeShop.address !== data.settings.shopAddress) {
      patch.shopAddress = auth.activeShop.address;
    }
    if (auth.activeShop.shopType !== undefined && auth.activeShop.shopType !== data.settings.shopType) {
      patch.shopType = auth.activeShop.shopType;
    }
    if (Object.keys(patch).length > 0) {
      store.updateSettings(patch);
    }
  }, [auth.activeShop?.id, auth.activeShop?.phone, auth.activeShop?.address, auth.activeShop?.shopType]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fermer automatiquement la fenêtre auth dès que la boutique active est chargée
  useEffect(() => {
    if (auth.user && auth.activeShop) {
      setShowAuthModal(false);
    }
  }, [auth.user, auth.activeShop]);

  // Fermer automatiquement la fenêtre d'auth dès que l'utilisateur et sa boutique sont chargés
  useEffect(() => {
    if (auth.user && auth.activeShop) {
      setShowAuthModal(false);
    }
  }, [auth.user, auth.activeShop]);

  // Ouvrir la console SaaS si l'URL passe à #saas-admin
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#saas-admin') {
        setShowSaasConsole(true);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Vérification automatique au retour de paiement i5 (/paiement/succes ou /paiement/annule)
  useEffect(() => {
    if (!auth.user || typeof window === 'undefined') return;
    const path = window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    const txId = params.get('tx');

    if (path.startsWith('/paiement/annule')) {
      setActiveTab('subscription');
      notify('Paiement annulé.');
      window.history.replaceState(null, '', '/');
      return;
    }

    if (path.startsWith('/paiement/succes') && txId) {
      setActiveTab('subscription');
      (async () => {
        try {
          const token = await getFreshAccessToken();
          if (!token) {
            notify('Session expirée. Reconnecte-toi pour vérifier le paiement.');
            return;
          }
          const res = await fetch('/api/paiement/verifier', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ transactionId: txId }),
          });
          const body = (await res.json().catch(() => ({}))) as { status?: string };
          if (body.status === 'completed') {
            notify('Paiement confirmé ! Ton abonnement est activé.');
          } else {
            notify('Paiement en cours de confirmation…');
          }
          await auth.refreshShops();
          await auth.refreshSubscription();
        } catch {
          notify('Vérification du paiement en cours…');
        } finally {
          window.history.replaceState(null, '', '/');
        }
      })();
    }
  }, [auth.user]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleInstallAppClick = async () => {
    const outcome = await pwa.triggerInstall();
    if (outcome === 'accepted') {
      notify("Zolo Boutik s'installe sur ton écran d'accueil !");
    } else if (outcome === 'manual') {
      setShowInstallGuideModal(true);
    }
  };

  const summaryRows = useMemo(
    () => computeProductSummary(data.currentDay.sales, data.products),
    [data.currentDay.sales, data.products],
  );

  const dayTotals = useMemo(
    () => computeDayTotals(data.currentDay, summaryRows),
    [data.currentDay, summaryRows],
  );

  const activeCurrency = normalizeCurrency(data.settings.currency);

  const handleChangeCurrency = (nextCurrency: CurrencyCode) => {
    if (!auth.isOwner) {
      notify('La modification de la devise est réservée au propriétaire.');
      return;
    }
    if (nextCurrency === activeCurrency) return;
    store.updateSettings({ currency: nextCurrency });
    if (auth.activeShop) {
      auth.updateShopCurrency(auth.activeShop.id, nextCurrency);
    }
    notify(
      nextCurrency === '$HT'
        ? 'Devise : Dollars HT ($HT)'
        : 'Devise : Gourdes (HTG)',
    );
  };

  // Chargement initial de la session ou vérification des boutiques rattachées au compte
  if (
    auth.authLoading ||
    (auth.user && !auth.activeShop && (auth.shopsLoading || (!auth.shopsResolved && !auth.shopsError)))
  ) {
    return (
      <div className="splash-screen">
        <img src="/logo.png" alt="Zolo Boutik" className="splash-logo" />
        <span className="muted small">Chargement de ta boutique…</span>
      </div>
    );
  }

  // Erreur lors du chargement de la boutique -> message clair + Réessayer (jamais bloqué)
  if (auth.user && !auth.activeShop && auth.shopsError) {
    return (
      <div className="splash-screen" style={{ padding: 20 }}>
        <div className="card stack-sm" style={{ maxWidth: 420, textAlign: 'center', padding: 24 }}>
          <div className="admin-lock-icon" style={{ margin: '0 auto', background: '#fee2e2', color: '#dc2626' }}>
            <AlertTriangle size={26} />
          </div>
          <h2 className="section-title">Chargement impossible</h2>
          <p className="muted small" style={{ margin: 0 }}>
            {auth.shopsError}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-full"
            onClick={() => auth.refreshShops()}
          >
            <RefreshCw size={15} /> Réessayer
          </button>
          <button
            type="button"
            className="btn btn-danger-outline btn-full"
            onClick={() => auth.signOut()}
          >
            <LogOut size={15} /> Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  // Récupération / changement de mot de passe (retour depuis un lien email Supabase)
  if (auth.user && auth.passwordRecoveryMode) {
    return (
      <>
        <div className="splash-screen" style={{ padding: 20 }}>
          <div className="modal-sheet" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h3>Nouveau mot de passe</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={auth.cancelPasswordRecovery}
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              Choisis un nouveau mot de passe pour ton compte <strong>{auth.user.email}</strong>.
            </p>
            {newPasswordError && <div className="alert-box danger">{newPasswordError}</div>}
            <form
              className="stack-sm"
              onSubmit={async (e) => {
                e.preventDefault();
                setNewPasswordError(null);
                if (newPasswordInput !== confirmNewPasswordInput) {
                  setNewPasswordError('Les deux mots de passe ne correspondent pas.');
                  return;
                }
                setNewPasswordBusy(true);
                const res = await auth.updatePassword(newPasswordInput);
                setNewPasswordBusy(false);
                if (res.error) {
                  setNewPasswordError(res.error);
                } else {
                  setNewPasswordInput('');
                  setConfirmNewPasswordInput('');
                  notify('Mot de passe mis à jour !');
                }
              }}
            >
              <div>
                <label className="field-label" htmlFor="recovery-new-pass">
                  Nouveau mot de passe (min. 6 caractères)
                </label>
                <input
                  id="recovery-new-pass"
                  type="password"
                  className="input"
                  minLength={6}
                  placeholder="Minimum 6 caractères"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="field-label" htmlFor="recovery-confirm-pass">
                  Confirmer le nouveau mot de passe
                </label>
                <input
                  id="recovery-confirm-pass"
                  type="password"
                  className="input"
                  minLength={6}
                  placeholder="Retape le nouveau mot de passe"
                  value={confirmNewPasswordInput}
                  onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-full btn-lg"
                disabled={newPasswordBusy}
              >
                {newPasswordBusy ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
              </button>
            </form>
          </div>
        </div>
        {toast && (
          <div className="toast" role="status">
            <span>{toast.message}</span>
          </div>
        )}
      </>
    );
  }

  // Console Super-Admin SaaS (accessible dès que connecté, même sans boutique)
  if (auth.user && showSaasConsole) {
    return (
      <>
        <Suspense
          fallback={
            <div className="splash-screen">
              <img src="/logo.png" alt="Zolo Boutik" className="splash-logo" />
              <span className="muted small">Chargement…</span>
            </div>
          }
        >
          <SaasAdminView
            userEmail={auth.user.email}
            initialCurrency={activeCurrency}
            onClose={() => {
              setShowSaasConsole(false);
              if (window.location.hash === '#saas-admin') {
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
              }
            }}
            onRefreshUserShops={auth.refreshShops}
            onNotify={notify}
          />
        </Suspense>
        {toast && (
          <div className="toast" role="status">
            <span>{toast.message}</span>
          </div>
        )}
      </>
    );
  }

  // Utilisateur non connecté OU connecté sans aucune boutique rattachée en base -> étape de configuration
  const needsShopSetup = Boolean(auth.user && auth.shopsResolved && !auth.activeShop);
  if (!auth.user || needsShopSetup) {
    return (
      <>
        <LandingPage
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setShowAuthModal(true);
          }}
        />
        <ShopAuthModal
          isOpen={showAuthModal || needsShopSetup}
          initialMode={authModalMode}
          canClose={!needsShopSetup}
          onClose={() => setShowAuthModal(false)}
          isSupabaseConfigured={auth.isSupabaseConfigured}
          user={auth.user}
          isSaasAdmin={auth.isSaasAdmin}
          onOpenSaasAdmin={() => setShowSaasConsole(true)}
          displayName={auth.displayName}
          onSignIn={auth.signIn}
          onSignUp={auth.signUp}
          onRequestPasswordReset={auth.requestPasswordReset}
          onSignOut={async () => {
            await auth.signOut();
            setShowAuthModal(false);
          }}
          onCreateShop={auth.createShop}
          onJoinShop={auth.joinShop}
          onNotify={notify}
        />
        {toast && (
          <div className="toast" role="status">
            <span>{toast.message}</span>
          </div>
        )}
      </>
    );
  }

  // Blocage si la boutique est suspendue par l'admin du SaaS
  if (auth.activeShop?.status === 'suspended') {
    return (
      <div className="splash-screen" style={{ padding: 20 }}>
        <div className="card stack-sm" style={{ maxWidth: 420, textAlign: 'center', padding: 24 }}>
          <div className="admin-lock-icon" style={{ margin: '0 auto', background: '#fee2e2', color: '#dc2626' }}>
            <Ban size={26} />
          </div>
          <h2 className="section-title">Boutique temporairement suspendue</h2>
          <p className="muted small" style={{ margin: 0 }}>
            L'accès à <strong>{auth.activeShop.name}</strong> ({auth.activeShop.inviteCode}) a été
            suspendu par l'administration Zolo Boutik.
          </p>
          {auth.isSaasAdmin && (
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => setShowSaasConsole(true)}
            >
              <Crown size={15} /> Ouvrir Console SaaS Admin
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger-outline btn-full"
            onClick={() => auth.signOut()}
          >
            <LogOut size={15} /> Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="app-shell no-print">
        {/* Barre supérieure Zolo Boutik */}
        <header className="top-bar">
          <div className="top-bar-inner">
            <button
              type="button"
              className="brand-block brand-trigger"
              onClick={() => setActiveTab('settings')}
              title="Paramètres de la boutique"
            >
              <img src="/logo.png" alt="Zolo Boutik" className="brand-logo-img" />
              <div className="brand-text-wrap">
                <div className="brand-title">
                  <span>{auth.activeShop?.name || data.settings.shopName || 'Zolo Boutik'}</span>
                  {isOffline ? (
                    <span className="status-chip warn" title="Mode hors-ligne actif">
                      <WifiOff size={10} /> Hors-ligne
                    </span>
                  ) : syncStatus === 'synced' ? (
                    <span className="status-chip ok" title="Synchronisé en temps réel">
                      <Cloud size={10} /> Sync
                    </span>
                  ) : (
                    <span className="status-chip info" title="Synchronisation en cours">
                      <RefreshCw size={10} className="spin" />
                    </span>
                  )}
                </div>
                <div className="brand-sub">{formatDateFr(data.currentDay.dateKey)}</div>
              </div>
            </button>

            <div className="top-bar-right">
              {auth.isSaasAdmin && (
                <button
                  type="button"
                  className="saas-trigger-pill"
                  onClick={() => setShowSaasConsole(true)}
                  title="Console Super-Admin SaaS"
                >
                  <Crown size={13} />
                  <span>SaaS</span>
                </button>
              )}

              <div
                className="currency-switch"
                role="group"
                aria-label="Changer la devise (1 $HT = 5 HTG)"
                title={
                  auth.isOwner
                    ? 'Basculer entre Gourdes (HTG) et Dollars HT ($HT) — 1 $HT = 5 HTG'
                    : 'Devise définie par le propriétaire'
                }
              >
                <button
                  type="button"
                  className={`currency-switch-btn ${activeCurrency === 'HTG' ? 'active' : ''}`}
                  aria-disabled={!auth.isOwner}
                  onClick={() => handleChangeCurrency('HTG')}
                >
                  HTG
                </button>
                <button
                  type="button"
                  className={`currency-switch-btn ${activeCurrency === '$HT' ? 'active' : ''}`}
                  aria-disabled={!auth.isOwner}
                  onClick={() => handleChangeCurrency('$HT')}
                >
                  $HT
                </button>
              </div>

              <button
                type="button"
                className="today-total-pill"
                onClick={() => setActiveTab('control')}
                title="Aller au contrôle de caisse"
              >
                <span className="today-total-label">Aujourd'hui</span>
                <strong>{formatMoney(dayTotals.totalSales, activeCurrency)}</strong>
              </button>
            </div>
          </div>
        </header>

        {/* Menu ☰ (Tableau de bord, Abonnement, Gestion du compte, Assistance, Déconnexion) */}
        {showMainMenu && auth.isAdmin && (
          <div className="menu-backdrop" onClick={() => setShowMainMenu(false)}>
            <div
              className="menu-dropdown"
              role="menu"
              aria-label="Menu principal"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className={`menu-item ${activeTab === 'dashboard' ? 'active' : ''}`}
                role="menuitem"
                onClick={() => {
                  setActiveTab('dashboard');
                  setShowMainMenu(false);
                }}
              >
                <LayoutDashboard size={17} />
                <span>Tableau de bord</span>
              </button>

              <button
                type="button"
                className={`menu-item ${activeTab === 'subscription' ? 'active' : ''}`}
                role="menuitem"
                onClick={() => {
                  setActiveTab('subscription');
                  setShowMainMenu(false);
                }}
              >
                <CreditCard size={17} />
                <span>Abonnement</span>
              </button>

              <button
                type="button"
                className={`menu-item ${activeTab === 'support' ? 'active' : ''}`}
                role="menuitem"
                onClick={() => {
                  setActiveTab('support');
                  setShowMainMenu(false);
                }}
              >
                <HelpCircle size={17} />
                <span>Assistance</span>
              </button>

              <button
                type="button"
                className={`menu-item ${activeTab === 'settings' ? 'active' : ''}`}
                role="menuitem"
                onClick={() => {
                  setActiveTab('settings');
                  setShowMainMenu(false);
                }}
              >
                <Settings size={17} />
                <span>Paramètres</span>
              </button>

              <div className="divider" />

              <button
                type="button"
                className="menu-item danger"
                role="menuitem"
                onClick={async () => {
                  setShowMainMenu(false);
                  if (window.confirm('Veux-tu vraiment te déconnecter de Zolo Boutik ?')) {
                    await auth.signOut();
                    setActiveTab('sell');
                    notify('Déconnecté.');
                  }
                }}
              >
                <LogOut size={17} />
                <span>Déconnexion</span>
              </button>
            </div>
          </div>
        )}

        {/* Contenu principal */}
        <main className="main-content">
          {/* Bannière Mode Lecture Seule (abonnement ou essai expiré) */}
          {auth.subscriptionInfo.isReadOnly && activeTab !== 'subscription' && (
            <div className="readonly-banner">
              <div className="row-gap-xs flex-1">
                <AlertTriangle size={18} className="text-danger" style={{ flexShrink: 0 }} />
                <div>
                  <strong className="small">Abonnement expiré — Mode lecture seule</strong>
                  <div className="tiny muted">
                    Tes données sont conservées. Renouvelle pour enregistrer de nouvelles ventes.
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setActiveTab('subscription')}
              >
                Renouveler
              </button>
            </div>
          )}

          {/* Bannière « Télécharger l'application » visible uniquement une fois connecté et si pas encore installée */}
          {!pwa.isInstalled && !installBannerDismissed && activeTab !== 'settings' && (
            <div className="install-banner">
              <div className="row-gap-xs flex-1">
                <div className="install-banner-icon">
                  <Smartphone size={17} />
                </div>
                <div className="install-banner-text">
                  <strong>Télécharger l'application</strong>
                  <span>Ajoute Zolo Boutik sur l'écran d'accueil de ton téléphone</span>
                </div>
              </div>
              <div className="row-gap-xs">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleInstallAppClick}
                >
                  <Download size={14} /> Installer
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  aria-label="Masquer"
                  onClick={() => {
                    localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
                    setInstallBannerDismissed(true);
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'sell' && (
            <SellTab
              products={data.products}
              sales={data.currentDay.sales}
              currency={activeCurrency}
              onAddProductSale={(prod, qty, src, price) => {
                const entry = store.addProductSale(prod, qty, src, price);
                if (!entry) return;
                notify(
                  `+${qty} ${prod.name} (${formatMoney(entry.quantity * entry.unitPrice, activeCurrency)})`,
                  entry.id,
                );
              }}
              onAddCustomSale={(params) => {
                const entry = store.addCustomSale(params);
                if (!entry) return;
                notify(
                  `+${entry.quantity} ${entry.productName} (${formatMoney(entry.quantity * entry.unitPrice, activeCurrency)})`,
                  entry.id,
                );
              }}
              onRemoveSale={(id) => {
                const target = data.currentDay.sales.find((s) => s.id === id);
                const me = store.activeSeller.trim().toLowerCase();
                const saleOwner = (target?.soldBy || '').trim().toLowerCase();
                if (!auth.isAdmin && (!me || !saleOwner || me !== saleOwner)) {
                  notify("Tu ne peux pas effacer une vente que tu n'as pas effectuée.");
                  return;
                }
                store.removeSale(id);
                notify('Vente supprimée.');
              }}
              onUpdateSaleQuantity={(id, qty) => {
                const target = data.currentDay.sales.find((s) => s.id === id);
                const me = store.activeSeller.trim().toLowerCase();
                const saleOwner = (target?.soldBy || '').trim().toLowerCase();
                if (!auth.isAdmin && (!me || !saleOwner || me !== saleOwner)) {
                  notify("Tu ne peux pas modifier une vente que tu n'as pas effectuée.");
                  return;
                }
                store.updateSaleQuantity(id, qty);
              }}
              canManageAllSales={auth.isAdmin}
              currentSellerName={store.activeSeller}
              onNotify={(msg) => notify(msg)}
              onAddFirstProduct={() => {
                setActiveTab('stock');
                setOpenAddProductSignal((n) => n + 1);
              }}
            />
          )}

          <Suspense
            fallback={
              <div className="card" style={{ textAlign: 'center', padding: 24 }}>
                <span className="muted small">Chargement…</span>
              </div>
            }
          >

          {activeTab === 'control' && (
            <ControlTab
              currentDay={data.currentDay}
              products={data.products}
              summaryRows={summaryRows}
              settings={data.settings}
              onToggleCheckedKey={store.toggleCheckedSummaryKey}
              onSetDateKey={store.setDateKey}
              onCloseDay={(carryOver) => {
                const rec = store.closeCurrentDay(carryOver);
                if (!rec) return;
                notify('Journée clôturée et archivée !');
                setActiveTab('history');
              }}
              onClearDaySales={store.clearCurrentDaySales}
              onNotify={notify}
            />
          )}

          {activeTab === 'stock' && (
            <StockTab
              products={data.products}
              sales={data.currentDay.sales}
              currency={activeCurrency}
              onAddProduct={store.addProduct}
              onUpdateProduct={store.updateProduct}
              onRestockProduct={store.restockProduct}
              onDeleteProduct={store.deleteProduct}
              onClearCatalog={store.clearCatalog}
              openAddSignal={openAddProductSignal}
              onNotify={notify}
            />
          )}

          {activeTab === 'history' && (
            <HistoryTab
              history={data.history}
              currency={activeCurrency}
              onDeleteRecord={store.deleteHistoryRecord}
              onNotify={notify}
            />
          )}

          {activeTab === 'dashboard' && (
            <AdminTab
              activeShop={auth.activeShop}
              members={auth.members}
              currentUserRole={auth.currentUserRole}
              currentDay={data.currentDay}
              products={data.products}
              summaryRows={summaryRows}
              history={data.history}
              notifications={auth.notifications}
              settings={data.settings}
              onBack={() => setActiveTab('sell')}
              onGoToStock={() => setActiveTab('stock')}
              onGoToEmployees={() => setActiveTab('settings')}
              onGoToSubscription={() => setActiveTab('subscription')}
              onMarkNotificationRead={auth.markNotificationRead}
              onNotify={notify}
            />
          )}

          {activeTab === 'subscription' && (
            <SubscriptionPage
              activeShop={auth.activeShop}
              isOwner={auth.isOwner}
              isSaasAdmin={auth.isSaasAdmin}
              currency={activeCurrency}
              plans={auth.plans}
              subscriptionInfo={auth.subscriptionInfo}
              onBack={() => setActiveTab('sell')}
              onRefreshSubscription={async () => {
                await auth.refreshShops();
                await auth.refreshSubscription();
              }}
              onOpenSaasAdmin={() => setShowSaasConsole(true)}
            />
          )}

          {activeTab === 'support' && (
            <SupportPage
              activeShop={auth.activeShop}
              userEmail={auth.user.email}
              isOwner={auth.isOwner}
              syncStatus={syncStatus}
              onBack={() => setActiveTab('sell')}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              user={auth.user}
              shops={auth.shops}
              activeShop={auth.activeShop}
              members={auth.members}
              isAdmin={auth.isAdmin}
              isOwner={auth.isOwner}
              isSaasAdmin={auth.isSaasAdmin}
              currentUserRole={auth.currentUserRole}
              settings={data.settings}
              syncStatus={syncStatus}
              canNativeInstall={pwa.canNativeInstall}
              isInstalled={pwa.isInstalled}
              onTriggerInstall={pwa.triggerInstall}
              onSelectShop={auth.selectShop}
              onCreateShop={auth.createShop}
              onJoinShop={auth.joinShop}
              onUpdateMemberRole={auth.updateMemberRole}
              onRemoveMember={auth.removeMember}
              onRegenerateInviteCode={auth.regenerateInviteCode}
              onRefreshMembers={auth.refreshMembers}
              onUpdatePassword={auth.updatePassword}
              onOpenSaasAdmin={() => setShowSaasConsole(true)}
              onUpdateSettings={(patch) => {
                if (!auth.isOwner) {
                  if (patch.sellerName !== undefined) {
                    store.updateSettings({ sellerName: patch.sellerName });
                    auth.setDisplayName(patch.sellerName);
                  }
                  return;
                }
                store.updateSettings(patch);
                if (patch.shopName && auth.activeShop) {
                  auth.updateShopName(auth.activeShop.id, patch.shopName);
                }
                if (patch.currency && auth.activeShop) {
                  auth.updateShopCurrency(auth.activeShop.id, patch.currency);
                }
                if (patch.shopType !== undefined && auth.activeShop) {
                  void auth.updateShopDetails(auth.activeShop.id, { shopType: patch.shopType });
                }
                if (patch.sellerName !== undefined) {
                  auth.setDisplayName(patch.sellerName);
                }
              }}
              onSaveShopInfo={async (info) => {
                store.updateSettings({
                  shopName: info.shopName,
                  sellerName: info.sellerName,
                  shopPhone: info.shopPhone,
                  shopAddress: info.shopAddress,
                });
                auth.setDisplayName(info.sellerName);
                if (auth.activeShop) {
                  return await auth.updateShopDetails(auth.activeShop.id, {
                    name: info.shopName,
                    phone: info.shopPhone,
                    address: info.shopAddress,
                    displayName: info.sellerName,
                  });
                }
                return { error: null };
              }}
              onSignOut={async () => {
                await auth.signOut();
                setActiveTab('sell');
              }}
              onNotify={notify}
            />
          )}
          </Suspense>
        </main>

        {/* Modal guide d'installation (iPhone / navigateurs sans prompt automatique) */}
        {showInstallGuideModal && (
          <div className="modal-backdrop" onClick={() => setShowInstallGuideModal(false)}>
            <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Télécharger Zolo Boutik</h3>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowInstallGuideModal(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Ajoute <strong>Zolo Boutik</strong> sur ton écran d'accueil pour l'ouvrir en 1
                clic comme une vraie application :
              </p>
              <ul className="guide-list">
                <li>
                  <strong>Android (Chrome)</strong> : appuie sur les 3 points ⋮ en haut à droite →{' '}
                  <em>« Installer l'application »</em> ou{' '}
                  <em>« Ajouter à l'écran d'accueil »</em>.
                </li>
                <li>
                  <strong>iPhone (Safari)</strong> : appuie sur le bouton Partager en bas de
                  l'écran → <em>« Sur l'écran d'accueil »</em>.
                </li>
              </ul>
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => setShowInstallGuideModal(false)}
              >
                Compris
              </button>
            </div>
          </div>
        )}

        {/* Toast avec bouton Annuler */}
        {toast && (
          <div className="toast" role="status">
            <span>{toast.message}</span>
            {toast.undoSaleId && (
              <button
                type="button"
                className="toast-undo"
                onClick={() => {
                  store.removeSale(toast.undoSaleId!);
                  setToast(null);
                }}
              >
                <Undo2 size={14} /> Annuler
              </button>
            )}
          </div>
        )}

        {/* Navigation inférieure mobile (5 onglets fixes) */}
        <nav className="bottom-nav" aria-label="Navigation principale">
          <button
            type="button"
            className={`nav-item ${activeTab === 'sell' ? 'active' : ''}`}
            onClick={() => {
              setShowMainMenu(false);
              setActiveTab('sell');
            }}
          >
            <ShoppingBag size={20} />
            <span>Vendre</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'control' ? 'active' : ''}`}
            onClick={() => {
              setShowMainMenu(false);
              setActiveTab('control');
            }}
          >
            <div className="nav-icon-wrap">
              <ClipboardCheck size={20} />
              {dayTotals.totalItems > 0 && (
                <span className="nav-badge">{dayTotals.totalItems}</span>
              )}
            </div>
            <span>Contrôle</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'stock' ? 'active' : ''}`}
            onClick={() => {
              setShowMainMenu(false);
              setActiveTab('stock');
            }}
          >
            <Package size={20} />
            <span>Stock</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setShowMainMenu(false);
              setActiveTab('history');
            }}
          >
            <History size={20} />
            <span>Historique</span>
          </button>

          <button
            type="button"
            className={`nav-item ${
              (auth.isAdmin && showMainMenu) ||
              ['dashboard', 'subscription', 'support', 'settings'].includes(activeTab)
                ? 'active'
                : ''
            }`}
            aria-label="Ouvrir le menu"
            aria-expanded={auth.isAdmin ? showMainMenu : false}
            aria-disabled={!auth.isAdmin}
            onClick={() => {
              if (!auth.isAdmin) {
                setShowMainMenu(false);
                notify("Accès réservé à l'administrateur.");
                return;
              }
              setShowMainMenu((v) => !v);
            }}
          >
            <Menu size={20} />
            <span>Menu</span>
          </button>
        </nav>
      </div>

      {/* Vue dédiée à l'impression / export PDF */}
      <PrintReport
        currentDay={data.currentDay}
        summaryRows={summaryRows}
        settings={data.settings}
      />
    </>
  );
}

export default App;
