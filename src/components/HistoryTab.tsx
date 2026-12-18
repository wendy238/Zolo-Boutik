import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  Copy,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import type { ClosedDayRecord, CurrencyCode } from '../types';
import {
  formatDateFr,
  formatDualMoney,
  formatMoney,
  getOtherCurrency,
} from '../utils/format';
import { buildClosedDayWhatsAppReport } from '../utils/summary';

interface HistoryTabProps {
  history: ClosedDayRecord[];
  currency: CurrencyCode;
  onDeleteRecord: (id: string) => void;
  onNotify: (msg: string) => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  history,
  currency,
  onDeleteRecord,
  onNotify,
}) => {
  const otherCurrency = getOtherCurrency(currency);
  const [selectedRecord, setSelectedRecord] = useState<ClosedDayRecord | null>(null);

  const stats = useMemo(() => {
    const totalRevenue = history.reduce((s, d) => s + d.totalSales, 0);
    const totalItems = history.reduce((s, d) => s + d.totalItems, 0);
    const last7 = history.slice(0, 7).reduce((s, d) => s + d.totalSales, 0);
    return { totalRevenue, totalItems, last7, count: history.length };
  }, [history]);

  const handleCopyRecord = async (record: ClosedDayRecord) => {
    const text = buildClosedDayWhatsAppReport(record, currency);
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
          <strong className="stat-value text-primary">
            {formatMoney(stats.last7, currency)}
          </strong>
          <span className="muted tiny">
            = {formatMoney(stats.last7, otherCurrency)} • Cumul : {formatMoney(stats.totalRevenue, currency)}
          </span>
        </div>
      </div>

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
                          ? `Manquant ${formatMoney(Math.abs(rec.cashDifference), currency)}`
                          : `Surplus +${formatMoney(rec.cashDifference, currency)}`}
                    </span>
                  )}
                </div>
              </div>
              <div className="history-card-right">
                <div style={{ textAlign: 'right' }}>
                  <strong>{formatMoney(rec.totalSales, currency)}</strong>
                  <div className="tiny muted">{formatMoney(rec.totalSales, otherCurrency)}</div>
                </div>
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
                  Total : {formatDualMoney(selectedRecord.totalSales, currency)} •{' '}
                  {selectedRecord.totalItems} articles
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
                          {row.totalQuantity} × {formatMoney(row.unitPrice, currency)}
                        </span>
                        {row.remainingStock !== null && (
                          <span>• Reste : {row.remainingStock}</span>
                        )}
                      </div>
                    </div>
                    <div className="summary-amount">
                      <strong>{formatMoney(row.totalAmount, currency, false)}</strong>
                      <span className="tiny muted">{currency}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="cash-mini-summary">
                <div className="row-between small">
                  <span>Fond de caisse</span>
                  <span>{formatMoney(selectedRecord.openingCash, currency)}</span>
                </div>
                <div className="row-between small">
                  <span>Ventes</span>
                  <span>+{formatMoney(selectedRecord.totalSales, currency)}</span>
                </div>
                {selectedRecord.totalExpenses > 0 && (
                  <div className="row-between small">
                    <span>Sorties / Dépenses</span>
                    <span>-{formatMoney(selectedRecord.totalExpenses, currency)}</span>
                  </div>
                )}
                <div className="row-between small">
                  <strong>Attendu en caisse</strong>
                  <strong>{formatDualMoney(selectedRecord.expectedCash, currency)}</strong>
                </div>
                {selectedRecord.countedCash !== null && (
                  <div className="row-between small">
                    <span>Compté en caisse</span>
                    <strong>{formatDualMoney(selectedRecord.countedCash, currency)}</strong>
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
