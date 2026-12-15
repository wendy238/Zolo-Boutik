import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  FileText,
  Settings,
  Smartphone,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { ClosedDayRecord, ShopInfo, ShopSettings, SyncStatus } from '../types';
import { formatDateFr, formatHTG } from '../utils/format';
import { buildClosedDayWhatsAppReport } from '../utils/summary';

interface HistoryTabProps {
  history: ClosedDayRecord[];
  settings: ShopSettings;
  activeShop: ShopInfo | null;
  syncStatus: SyncStatus;
  onOpenCloudModal: () => void;
  onOpenLanding: () => void;
  onUpdateSettings: (patch: Partial<ShopSettings>) => void;
  onDeleteRecord: (id: string) => void;
  onExportBackup: () => string;
  onImportBackup: (json: string) => { ok: boolean; error?: string };
  onNotify: (msg: string) => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  history,
  settings,
  activeShop,
  syncStatus,
  onOpenCloudModal,
  onOpenLanding,
  onUpdateSettings,
  onDeleteRecord,
  onExportBackup,
  onImportBackup,
  onNotify,
}) => {
  const [selectedRecord, setSelectedRecord] = useState<ClosedDayRecord | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => {
    const totalRevenue = history.reduce((s, d) => s + d.totalSales, 0);
    const totalItems = history.reduce((s, d) => s + d.totalItems, 0);
    const last7 = history.slice(0, 7).reduce((s, d) => s + d.totalSales, 0);
    return { totalRevenue, totalItems, last7, count: history.length };
  }, [history]);

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zolo-boutik-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Sauvegarde téléchargée !');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportBackup(String(reader.result || ''));
      if (result.ok) {
        onNotify('Sauvegarde restaurée avec succès !');
      } else {
        onNotify(result.error || 'Erreur lors de la restauration.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyRecord = async (record: ClosedDayRecord) => {
    const text = buildClosedDayWhatsAppReport(record);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Bilan copié pour WhatsApp !');
    } catch {
      onNotify('Impossible de copier automatiquement.');
    }
  };

  return (
    <div className="stack-md">
      {/* Mini stats cumulées */}
      <div className="grid-2">
        <div className="stat-card">
          <span className="muted tiny">Journées archivées</span>
          <strong className="stat-value">{stats.count}</strong>
          <span className="muted tiny">{stats.totalItems} articles au total</span>
        </div>
        <div className="stat-card">
          <span className="muted tiny">7 derniers bilans</span>
          <strong className="stat-value text-primary">{formatHTG(stats.last7)}</strong>
          <span className="muted tiny">Cumul : {formatHTG(stats.totalRevenue)}</span>
        </div>
      </div>

      {/* Carte Multi-appareils / Équipe */}
      <button type="button" className="cloud-banner-btn" onClick={onOpenCloudModal}>
        <div className="row-gap-xs">
          <div className="cloud-banner-icon">
            {activeShop ? <Cloud size={18} /> : <Users size={18} />}
          </div>
          <div style={{ textAlign: 'left' }}>
            <strong>
              {activeShop
                ? `${activeShop.name} (${activeShop.inviteCode})`
                : 'Connecter plusieurs téléphones (Équipe / Patron)'}
            </strong>
            <div className="tiny muted">
              {activeShop
                ? syncStatus === 'offline'
                  ? 'Hors-ligne — synchronisation automatique au retour du réseau'
                  : 'Boutique synchronisée en temps réel — appuie pour voir le code'
                : 'Crée un compte boutique ou rejoins un magasin avec un code'}
            </div>
          </div>
        </div>
        <ChevronRight size={17} className="muted" />
      </button>

      {/* Boutons rapides Paramètres & Installation téléphone */}
      <div className="grid-2">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setShowSettings((v) => !v)}
        >
          <Settings size={16} /> Ma boutique & Sauvegarde
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setShowInstallGuide((v) => !v)}
        >
          <Smartphone size={16} /> Installer sur téléphone
        </button>
      </div>

      {/* Guide d'installation hors-ligne */}
      {showInstallGuide && (
        <div className="card stack-xs">
          <div className="row-between">
            <strong>Utiliser sans internet comme une vraie appli</strong>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowInstallGuide(false)}
            >
              <X size={16} />
            </button>
          </div>
          <p className="small muted">
            Une fois ouverte une première fois sur le téléphone, <strong>Zolo Boutik</strong>{' '}
            fonctionne même hors-ligne (toutes les données restent enregistrées sur le téléphone).
          </p>
          <ul className="guide-list">
            <li>
              <strong>Android (Chrome)</strong> : appuie sur les 3 points ⋮ en haut à droite →{' '}
              <em>« Ajouter à l'écran d'accueil »</em> ou <em>« Installer l'application »</em>.
            </li>
            <li>
              <strong>iPhone (Safari)</strong> : appuie sur le bouton Partager (carré avec flèche)
              en bas → <em>« Sur l'écran d'accueil »</em>.
            </li>
          </ul>
        </div>
      )}

      {/* Paramètres & Backup */}
      {showSettings && (
        <div className="card stack-sm">
          <div className="row-between">
            <strong>Paramètres & Sauvegarde</strong>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowSettings(false)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label" htmlFor="shop-name">
                Nom de la boutique
              </label>
              <input
                id="shop-name"
                type="text"
                className="input input-sm"
                value={settings.shopName}
                onChange={(e) => onUpdateSettings({ shopName: e.target.value })}
                placeholder="Ex: Boutik Lakay"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="seller-name">
                Prénom vendeuse
              </label>
              <input
                id="seller-name"
                type="text"
                className="input input-sm"
                value={settings.sellerName}
                onChange={(e) => onUpdateSettings({ sellerName: e.target.value })}
                placeholder="Ex: Nadège"
              />
            </div>
          </div>

          <div className="divider" />

          <div className="grid-2">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleDownloadBackup}
            >
              <Download size={15} /> Sauvegarder (JSON)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} /> Restaurer fichier
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>

          <div className="divider" />

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenLanding}
          >
            Voir la page d'accueil Zolo Boutik
          </button>
        </div>
      )}

      {/* Liste des journées archivées */}
      <div className="stack-xs">
        <h2 className="section-title">Historique des journées</h2>

        {history.length === 0 ? (
          <div className="empty-card">
            <Calendar size={28} className="muted" />
            <p className="empty-title">Aucune journée clôturée</p>
            <p className="muted small">
              À la fin de chaque journée ou quart de travail, va dans l'onglet{' '}
              <strong>Contrôle</strong> et clique sur{' '}
              <strong>Clôturer la journée</strong> pour archiver ton bilan ici.
            </p>
          </div>
        ) : (
          history.map((rec) => (
            <button
              key={rec.id}
              type="button"
              className="history-card"
              onClick={() => setSelectedRecord(rec)}
            >
              <div className="history-card-left">
                <strong>{formatDateFr(rec.dateKey)}</strong>
                <div className="muted tiny">
                  {rec.totalItems} articles • {rec.distinctProducts} produits
                  {rec.cashDifference !== null && (
                    <span
                      className={
                        Math.abs(rec.cashDifference) < 0.01
                          ? 'text-primary'
                          : rec.cashDifference < 0
                            ? 'text-danger'
                            : 'text-warn'
                      }
                    >
                      {' '}
                      •{' '}
                      {Math.abs(rec.cashDifference) < 0.01
                        ? 'Caisse exacte'
                        : rec.cashDifference < 0
                          ? `Manquant ${formatHTG(Math.abs(rec.cashDifference), false)} G`
                          : `Surplus +${formatHTG(rec.cashDifference, false)} G`}
                    </span>
                  )}
                </div>
              </div>
              <div className="history-card-right">
                <strong>{formatHTG(rec.totalSales)}</strong>
                <ChevronRight size={16} className="muted" />
              </div>
            </button>
          ))
        )}
      </div>

      {/* Modal détail d'une journée passée */}
      {selectedRecord && (
        <div className="modal-backdrop" onClick={() => setSelectedRecord(null)}>
          <div className="modal-sheet modal-tall" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{formatDateFr(selectedRecord.dateKey)}</h3>
                <span className="muted tiny">
                  Total : {formatHTG(selectedRecord.totalSales)} • {selectedRecord.totalItems}{' '}
                  articles
                </span>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedRecord(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="stack-sm modal-scroll-body">
              <div className="summary-table">
                {selectedRecord.summaryRows.map((row) => (
                  <div key={row.key} className="summary-row static">
                    <div className="summary-main">
                      <div className="summary-name">{row.productName}</div>
                      <div className="summary-meta">
                        <span>
                          {row.totalQuantity} × {formatHTG(row.unitPrice, false)} G
                        </span>
                        {row.remainingStock !== null && (
                          <span>• Reste : {row.remainingStock}</span>
                        )}
                      </div>
                    </div>
                    <div className="summary-amount">
                      <strong>{formatHTG(row.totalAmount, false)}</strong>
                      <span className="tiny muted">HTG</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="cash-mini-summary">
                <div className="row-between small">
                  <span>Fond de caisse</span>
                  <span>{formatHTG(selectedRecord.openingCash)}</span>
                </div>
                <div className="row-between small">
                  <span>Ventes</span>
                  <span>+{formatHTG(selectedRecord.totalSales)}</span>
                </div>
                {selectedRecord.totalExpenses > 0 && (
                  <div className="row-between small">
                    <span>Sorties / Dépenses</span>
                    <span>-{formatHTG(selectedRecord.totalExpenses)}</span>
                  </div>
                )}
                <div className="row-between small">
                  <strong>Attendu en caisse</strong>
                  <strong>{formatHTG(selectedRecord.expectedCash)}</strong>
                </div>
                {selectedRecord.countedCash !== null && (
                  <div className="row-between small">
                    <span>Compté en caisse</span>
                    <strong>{formatHTG(selectedRecord.countedCash)}</strong>
                  </div>
                )}
              </div>

              {selectedRecord.note && (
                <p className="muted small row-gap-xs">
                  <FileText size={14} />
                  <span>{selectedRecord.note}</span>
                </p>
              )}

              <div className="row-gap">
                <button
                  type="button"
                  className="btn btn-primary flex-1"
                  onClick={() => handleCopyRecord(selectedRecord)}
                >
                  <Copy size={15} /> Copier pour WhatsApp
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={() => {
                    if (window.confirm('Supprimer cette journée de l’historique ?')) {
                      onDeleteRecord(selectedRecord.id);
                      setSelectedRecord(null);
                      onNotify('Journée supprimée.');
                    }
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
