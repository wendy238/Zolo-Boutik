import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ClipboardCheck,
  Cloud,
  History,
  Package,
  RefreshCw,
  ShoppingBag,
  Undo2,
  Users,
  WifiOff,
} from 'lucide-react';
import type { TabId } from './types';
import { useCloudAuth } from './hooks/useCloudAuth';
import { useBoutikStore } from './hooks/useBoutikStore';
import { formatDateFr, formatHTG } from './utils/format';
import { computeDayTotals, computeProductSummary } from './utils/summary';
import { SellTab } from './components/SellTab';
import { ControlTab } from './components/ControlTab';
import { StockTab } from './components/StockTab';
import { HistoryTab } from './components/HistoryTab';
import { PrintReport } from './components/PrintReport';
import { ShopAuthModal } from './components/ShopAuthModal';
import { LandingPage } from './components/LandingPage';

const ENTERED_APP_KEY = 'zolo_boutik_entered_app';

function isInstalledPwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

interface ToastState {
  message: string;
  undoSaleId?: string;
}

export function App() {
  const auth = useCloudAuth();
  const store = useBoutikStore({
    activeShop: auth.activeShop,
    sellerName: auth.displayName,
  });
  const { data, syncStatus } = store;

  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('home') === '1') return true;
    if (isInstalledPwa()) return false;
    return localStorage.getItem(ENTERED_APP_KEY) !== '1';
  });
  const [activeTab, setActiveTab] = useState<TabId>('sell');
  const [showAuthModal, setShowAuthModal] = useState(false);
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

  // Si l'utilisateur est déjà connecté sur Supabase, entrer directement dans l'appli (sauf ?home=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (auth.user && params.get('home') !== '1') {
      localStorage.setItem(ENTERED_APP_KEY, '1');
      setShowLanding(false);
    }
  }, [auth.user]);

  // Si l'utilisateur vient de se connecter mais n'a encore rejoint/créé aucune boutique, ouvrir le choix de boutique
  useEffect(() => {
    if (!auth.authLoading && auth.user && auth.shops.length === 0) {
      setShowAuthModal(true);
    }
  }, [auth.authLoading, auth.user, auth.shops.length]);

  const enterApp = (openAuth = false) => {
    localStorage.setItem(ENTERED_APP_KEY, '1');
    setShowLanding(false);
    if (openAuth) setShowAuthModal(true);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const notify = (message: string, undoSaleId?: string) => {
    setToast({ message, undoSaleId });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
    }, undoSaleId ? 3800 : 2800);
  };

  const summaryRows = useMemo(
    () => computeProductSummary(data.currentDay.sales, data.products),
    [data.currentDay.sales, data.products],
  );

  const dayTotals = useMemo(
    () => computeDayTotals(data.currentDay, summaryRows),
    [data.currentDay, summaryRows],
  );

  if (showLanding) {
    return (
      <>
        <LandingPage
          isAuthenticated={Boolean(auth.user)}
          onEnterApp={() => enterApp(false)}
          onOpenAuth={() => enterApp(true)}
        />
        <ShopAuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          isSupabaseConfigured={auth.isSupabaseConfigured}
          user={auth.user}
          shops={auth.shops}
          activeShop={auth.activeShop}
          members={auth.members}
          displayName={auth.displayName}
          onSelectShop={auth.selectShop}
          onSignIn={auth.signIn}
          onSignUp={auth.signUp}
          onSignOut={auth.signOut}
          onCreateShop={auth.createShop}
          onJoinShop={auth.joinShop}
          onNotify={notify}
        />
      </>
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
              onClick={() => setShowAuthModal(true)}
              title="Compte & Multi-appareils Zolo Boutik"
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
                  ) : syncStatus === 'syncing' ? (
                    <span className="status-chip info" title="Synchronisation en cours">
                      <RefreshCw size={10} className="spin" />
                    </span>
                  ) : (
                    <span className="status-chip neutral" title="Connecter plusieurs téléphones">
                      <Users size={10} /> Équipe
                    </span>
                  )}
                </div>
                <div className="brand-sub">
                  {formatDateFr(data.currentDay.dateKey)}
                  {auth.activeShop ? ` • ${auth.activeShop.inviteCode}` : ''}
                </div>
              </div>
            </button>

            <button
              type="button"
              className="today-total-pill"
              onClick={() => setActiveTab('control')}
              title="Aller au contrôle de caisse"
            >
              <span className="today-total-label">Aujourd'hui</span>
              <strong>{formatHTG(dayTotals.totalSales)}</strong>
            </button>
          </div>
        </header>

        {/* Contenu principal */}
        <main className="main-content">
          {activeTab === 'sell' && (
            <SellTab
              products={data.products}
              sales={data.currentDay.sales}
              onAddProductSale={(prod, qty, src, price) => {
                const entry = store.addProductSale(prod, qty, src, price);
                notify(
                  `+${qty} ${prod.name} (${formatHTG(entry.quantity * entry.unitPrice)})`,
                  entry.id,
                );
              }}
              onAddCustomSale={(params) => {
                const entry = store.addCustomSale(params);
                notify(
                  `+${entry.quantity} ${entry.productName} (${formatHTG(entry.quantity * entry.unitPrice)})`,
                  entry.id,
                );
              }}
              onRemoveSale={(id) => {
                store.removeSale(id);
                notify('Vente supprimée.');
              }}
              onUpdateSaleQuantity={store.updateSaleQuantity}
              onRestoreDefaultCatalog={() => {
                store.restoreDefaultCatalog();
                notify('16 produits courants chargés !');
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
              onAddProduct={store.addProduct}
              onUpdateProduct={store.updateProduct}
              onRestockProduct={store.restockProduct}
              onDeleteProduct={store.deleteProduct}
              onClearCatalog={store.clearCatalog}
              onRestoreDefaultCatalog={store.restoreDefaultCatalog}
              onNotify={notify}
            />
          )}

          {activeTab === 'history' && (
            <HistoryTab
              history={data.history}
              settings={data.settings}
              activeShop={auth.activeShop}
              syncStatus={syncStatus}
              onOpenCloudModal={() => setShowAuthModal(true)}
              onOpenLanding={() => {
                setShowLanding(true);
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
              onUpdateSettings={(patch) => {
                store.updateSettings(patch);
                if (patch.shopName && auth.activeShop) {
                  auth.updateShopName(auth.activeShop.id, patch.shopName);
                }
                if (patch.sellerName !== undefined) {
                  auth.setDisplayName(patch.sellerName);
                }
              }}
              onDeleteRecord={store.deleteHistoryRecord}
              onExportBackup={store.exportBackupJson}
              onImportBackup={store.importBackupJson}
              onNotify={notify}
            />
          )}
        </main>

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

        {/* Navigation inférieure mobile */}
        <nav className="bottom-nav" aria-label="Navigation principale">
          <button
            type="button"
            className={`nav-item ${activeTab === 'sell' ? 'active' : ''}`}
            onClick={() => setActiveTab('sell')}
          >
            <ShoppingBag size={21} />
            <span>Vendre</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'control' ? 'active' : ''}`}
            onClick={() => setActiveTab('control')}
          >
            <div className="nav-icon-wrap">
              <ClipboardCheck size={21} />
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
            <Package size={21} />
            <span>Stock</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            <History size={21} />
            <span>Historique</span>
          </button>
        </nav>

        {/* Modal Compte & Multi-Boutiques */}
        <ShopAuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          isSupabaseConfigured={auth.isSupabaseConfigured}
          user={auth.user}
          shops={auth.shops}
          activeShop={auth.activeShop}
          members={auth.members}
          displayName={auth.displayName}
          onSelectShop={auth.selectShop}
          onSignIn={auth.signIn}
          onSignUp={auth.signUp}
          onSignOut={auth.signOut}
          onCreateShop={auth.createShop}
          onJoinShop={auth.joinShop}
          onNotify={notify}
        />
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
