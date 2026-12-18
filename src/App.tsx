import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  ClipboardCheck,
  Cloud,
  Crown,
  Download,
  History,
  LogOut,
  Package,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import type { CurrencyCode, TabId } from './types';
import { useCloudAuth } from './hooks/useCloudAuth';
import { useBoutikStore } from './hooks/useBoutikStore';
import { usePwaInstall } from './hooks/usePwaInstall';
import { formatDateFr, formatMoney, getOtherCurrency, normalizeCurrency } from './utils/format';
import { computeDayTotals, computeProductSummary } from './utils/summary';
import { SellTab } from './components/SellTab';
import { ControlTab } from './components/ControlTab';
import { StockTab } from './components/StockTab';
import { HistoryTab } from './components/HistoryTab';
import { AdminTab } from './components/AdminTab';
import { SettingsTab } from './components/SettingsTab';
import { SaasAdminView } from './components/SaasAdminView';
import { PrintReport } from './components/PrintReport';
import { ShopAuthModal } from './components/ShopAuthModal';
import { LandingPage } from './components/LandingPage';

interface ToastState {
  message: string;
  undoSaleId?: string;
}

const INSTALL_DISMISSED_KEY = 'zolo_boutik_install_banner_dismissed';

export function App() {
  const auth = useCloudAuth();
  const pwa = usePwaInstall();
  const store = useBoutikStore({
    activeShop: auth.activeShop,
    sellerName: auth.displayName,
  });
  const { data, syncStatus } = store;

  const [activeTab, setActiveTab] = useState<TabId>('sell');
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
    () => sessionStorage.getItem(INSTALL_DISMISSED_KEY) === '1',
  );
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

  // Fermer automatiquement la fenêtre auth dès que la boutique active est chargée
  useEffect(() => {
    if (auth.user && auth.activeShop) {
      setShowAuthModal(false);
    }
  }, [auth.user, auth.activeShop]);

  // Revenir sur Vendre si l'utilisateur change vers une boutique où il n'est pas Admin
  useEffect(() => {
    if (activeTab === 'admin' && !auth.isAdmin) {
      setActiveTab('sell');
    }
  }, [activeTab, auth.isAdmin]);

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

  const notify = (message: string, undoSaleId?: string) => {
    setToast({ message, undoSaleId });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, undoSaleId ? 3800 : 2800);
  };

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
  const otherCurrency = getOtherCurrency(activeCurrency);

  const handleChangeCurrency = (nextCurrency: CurrencyCode) => {
    if (nextCurrency === activeCurrency) return;
    store.updateSettings({ currency: nextCurrency });
    if (auth.activeShop) {
      auth.updateShopCurrency(auth.activeShop.id, nextCurrency);
    }
    notify(
      nextCurrency === '$HT'
        ? 'Affichage en Dollars HT ($HT) — 1 $HT = 5 HTG'
        : 'Affichage en Gourdes (HTG) — 5 HTG = 1 $HT',
    );
  };

  // Chargement initial de la session ou chargement des boutiques après connexion
  if (auth.authLoading || (auth.user && !auth.activeShop && auth.shopsLoading)) {
    return (
      <div className="splash-screen">
        <img src="/logo.png" alt="Zolo Boutik" className="splash-logo" />
        <span className="muted small">Chargement de ta boutique…</span>
      </div>
    );
  }

  // Console Super-Admin SaaS (accessible dès que connecté, même sans boutique)
  if (auth.user && showSaasConsole) {
    return (
      <>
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
        {toast && (
          <div className="toast" role="status">
            <span>{toast.message}</span>
          </div>
        )}
      </>
    );
  }

  // Utilisateur non connecté OU connecté mais sans boutique configurée -> Landing Page + Auth/Création boutique
  const needsShopSetup = Boolean(auth.user && !auth.activeShop);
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
                title="Basculer entre Gourdes (HTG) et Dollars HT ($HT) — 1 $HT = 5 HTG"
              >
                <button
                  type="button"
                  className={`currency-switch-btn ${activeCurrency === 'HTG' ? 'active' : ''}`}
                  onClick={() => handleChangeCurrency('HTG')}
                >
                  HTG
                </button>
                <button
                  type="button"
                  className={`currency-switch-btn ${activeCurrency === '$HT' ? 'active' : ''}`}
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
                <span className="today-total-sub">
                  = {formatMoney(dayTotals.totalSales, otherCurrency)}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Contenu principal */}
        <main className="main-content">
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
                    sessionStorage.setItem(INSTALL_DISMISSED_KEY, '1');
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
                notify(
                  `+${qty} ${prod.name} (${formatMoney(entry.quantity * entry.unitPrice, activeCurrency)})`,
                  entry.id,
                );
              }}
              onAddCustomSale={(params) => {
                const entry = store.addCustomSale(params);
                notify(
                  `+${entry.quantity} ${entry.productName} (${formatMoney(entry.quantity * entry.unitPrice, activeCurrency)})`,
                  entry.id,
                );
              }}
              onRemoveSale={(id) => {
                store.removeSale(id);
                notify('Vente supprimée.');
              }}
              onUpdateSaleQuantity={store.updateSaleQuantity}
              onAddFirstProduct={() => {
                setActiveTab('stock');
                setOpenAddProductSignal((n) => n + 1);
              }}
            />
          )}

          {activeTab === 'control' && (
            <ControlTab
              currentDay={data.currentDay}
              products={data.products}
              summaryRows={summaryRows}
              settings={data.settings}
              onSetOpeningCash={store.setOpeningCash}
              onSetCountedCash={store.setCountedCash}
              onUpdateBillCount={store.updateBillCount}
              onResetBillCounts={store.resetBillCounts}
              onAddExpense={store.addExpense}
              onRemoveExpense={store.removeExpense}
              onToggleCheckedKey={store.toggleCheckedSummaryKey}
              onSetNote={store.setDayNote}
              onSetDateKey={store.setDateKey}
              onCloseDay={(carryOver) => {
                store.closeCurrentDay(carryOver);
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

          {activeTab === 'admin' && auth.isAdmin && (
            <AdminTab
              currentUserId={auth.user?.id ?? null}
              activeShop={auth.activeShop}
              members={auth.members}
              currentUserRole={auth.currentUserRole}
              currentDay={data.currentDay}
              products={data.products}
              summaryRows={summaryRows}
              history={data.history}
              settings={data.settings}
              onUpdateSettings={(patch) => {
                store.updateSettings(patch);
              }}
              onUpdateMemberRole={auth.updateMemberRole}
              onRemoveMember={auth.removeMember}
              onRegenerateInviteCode={auth.regenerateInviteCode}
              onRefreshMembers={auth.refreshMembers}
              onGoToStock={() => setActiveTab('stock')}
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
              onOpenAdmin={auth.isAdmin ? () => setActiveTab('admin') : undefined}
              onOpenSaasAdmin={() => setShowSaasConsole(true)}
              onUpdateSettings={(patch) => {
                store.updateSettings(patch);
                if (patch.shopName && auth.activeShop) {
                  auth.updateShopName(auth.activeShop.id, patch.shopName);
                }
                if (patch.currency && auth.activeShop) {
                  auth.updateShopCurrency(auth.activeShop.id, patch.currency);
                }
                if (patch.sellerName !== undefined) {
                  auth.setDisplayName(patch.sellerName);
                }
              }}
              onExportBackup={store.exportBackupJson}
              onImportBackup={store.importBackupJson}
              onSignOut={async () => {
                await auth.signOut();
                setActiveTab('sell');
              }}
              onNotify={notify}
            />
          )}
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

        {/* Navigation inférieure mobile (5 ou 6 onglets avec Admin) */}
        <nav
          className={`bottom-nav ${auth.isAdmin ? 'bottom-nav-6' : ''}`}
          aria-label="Navigation principale"
        >
          <button
            type="button"
            className={`nav-item ${activeTab === 'sell' ? 'active' : ''}`}
            onClick={() => setActiveTab('sell')}
          >
            <ShoppingBag size={20} />
            <span>Vendre</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'control' ? 'active' : ''}`}
            onClick={() => setActiveTab('control')}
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
            onClick={() => setActiveTab('stock')}
          >
            <Package size={20} />
            <span>Stock</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            <History size={20} />
            <span>Historique</span>
          </button>

          {auth.isAdmin && (
            <button
              type="button"
              className={`nav-item ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => setActiveTab('admin')}
            >
              <ShieldCheck size={20} />
              <span>Admin</span>
            </button>
          )}

          <button
            type="button"
            className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <Settings size={20} />
            <span>Paramètres</span>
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
