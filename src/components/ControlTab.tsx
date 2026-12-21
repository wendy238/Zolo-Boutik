import React, { useMemo, useState } from 'react';
import { Archive, Check } from 'lucide-react';
import type {
  CurrentDayState,
  Product,
  ProductSummaryRow,
  ShopSettings,
} from '../types';
import {
  CATEGORY_MAP,
  formatDateFr,
  formatMoney,
  normalizeCurrency,
} from '../utils/format';
import {
  computeDayTotals,
  sortSummaryRows,
  type SortMode,
} from '../utils/summary';
import { CategoryIcon } from './CategoryIcon';

interface ControlTabProps {
  currentDay: CurrentDayState;
  products: Product[];
  summaryRows: ProductSummaryRow[];
  settings: ShopSettings;
  onToggleCheckedKey: (key: string) => void;
  onSetDateKey: (dateKey: string) => void;
  onCloseDay: (carryOverStock: boolean) => void;
  onClearDaySales: () => void;
  onNotify: (msg: string) => void;
}

export const ControlTab: React.FC<ControlTabProps> = ({
  currentDay,
  summaryRows,
  settings,
  onToggleCheckedKey,
  onSetDateKey,
  onCloseDay,
  onClearDaySales,
  onNotify,
}) => {
  const [sortMode, setSortMode] = useState<SortMode>('alpha');
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [carryOverStock, setCarryOverStock] = useState(true);

  const currency = normalizeCurrency(settings.currency);

  const sortedRows = useMemo(
    () => sortSummaryRows(summaryRows, sortMode),
    [summaryRows, sortMode],
  );

  const totals = useMemo(
    () => computeDayTotals(currentDay, summaryRows),
    [currentDay, summaryRows],
  );

  const checkedCount = useMemo(
    () =>
      sortedRows.filter((r) => currentDay.checkedSummaryKeys.includes(r.key)).length,
    [sortedRows, currentDay.checkedSummaryKeys],
  );

  return (
    <div className="stack-md">
      {/* En-tête résumé KPI */}
      <div className="hero-summary-card">
        <div className="hero-top-row">
          <div>
            <span className="hero-label">Total des ventes du jour</span>
            <div className="hero-amount">{formatMoney(totals.totalSales, currency)}</div>
          </div>
          <input
            type="date"
            className="date-pill-input"
            value={currentDay.dateKey}
            onChange={(e) => onSetDateKey(e.target.value)}
            aria-label="Date de la journée"
          />
        </div>
        <div className="hero-metrics">
          <div className="hero-metric">
            <strong>{totals.totalItems}</strong>
            <span>Articles vendus</span>
          </div>
          <div className="hero-metric">
            <strong>{totals.distinctProducts}</strong>
            <span>Produits triés</span>
          </div>
          <div className="hero-metric">
            <strong>{currentDay.sales.length}</strong>
            <span>Saisies regroupées</span>
          </div>
        </div>
      </div>

      {/* SECTION 1 : RÉCAPITULATIF TRIÉ PAR PRODUIT */}
      <div className="card stack-sm">
        <div className="row-between">
          <div>
            <h2 className="section-title">Ventes triées par produit</h2>
            {sortedRows.length > 0 && (
              <span className="muted tiny">
                {checkedCount}/{sortedRows.length} pointé{checkedCount > 1 ? 's' : ''} — clique
                sur une ligne pour cocher
              </span>
            )}
          </div>
          <select
            className="input input-sm sort-select"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Trier par"
          >
            <option value="alpha">Tri : A → Z</option>
            <option value="category">Tri : Catégorie</option>
            <option value="amount">Tri : + Gros montant</option>
            <option value="quantity">Tri : + Vendus</option>
          </select>
        </div>

        {sortedRows.length === 0 ? (
          <div className="empty-inline">
            <p className="muted">
              Aucune vente enregistrée aujourd'hui. Ajoute des ventes dans l'onglet{' '}
              <strong>Vendre</strong>.
            </p>
          </div>
        ) : (
          <div className="summary-table">
            {sortedRows.map((row) => {
              const cat = CATEGORY_MAP[row.category];
              const isChecked = currentDay.checkedSummaryKeys.includes(row.key);
              return (
                <button
                  key={row.key}
                  type="button"
                  className={`summary-row ${isChecked ? 'checked' : ''}`}
                  onClick={() => onToggleCheckedKey(row.key)}
                >
                  <div className={`check-circle ${isChecked ? 'checked' : ''}`}>
                    {isChecked && <Check size={13} />}
                  </div>

                  <div className="summary-main">
                    <div className="summary-name">
                      <span
                        className="summary-cat-icon"
                        style={{ backgroundColor: cat?.bg, color: cat?.color }}
                      >
                        <CategoryIcon category={row.category} size={13} />
                      </span>
                      <span>{row.productName}</span>
                    </div>
                    <div className="summary-meta">
                      <span>
                        <strong>{row.totalQuantity}</strong> ×{' '}
                        {formatMoney(row.unitPrice, currency)}
                      </span>
                      {row.salesCount > 1 && (
                        <span className="merged-tag">{row.salesCount} ventes regroupées</span>
                      )}
                      {row.remainingStock !== null && (
                        <span
                          className={`stock-tag ${
                            row.remainingStock <= 0
                              ? 'danger'
                              : row.remainingStock <= 5
                                ? 'warn'
                                : ''
                          }`}
                        >
                          Stock: {row.openingStock}
                          {row.restockedToday > 0 ? `+${row.restockedToday}` : ''} →{' '}
                          <strong>{row.remainingStock}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="summary-amount">
                    <strong>{formatMoney(row.totalAmount, currency, false)}</strong>
                    <span className="tiny muted">{currency}</span>
                  </div>
                </button>
              );
            })}

            <div className="summary-footer-row">
              <span>TOTAL ({totals.totalItems} articles)</span>
              <strong>{formatMoney(totals.totalSales, currency)}</strong>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2 : CLÔTURE DE LA JOURNÉE */}
      <div className="card stack-sm">
        <button
          type="button"
          className="btn btn-primary btn-full btn-lg"
          disabled={currentDay.sales.length === 0}
          onClick={() => setShowCloseModal(true)}
        >
          <Archive size={17} /> Clôturer la journée & Archiver
        </button>

        {currentDay.sales.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm danger-text"
            onClick={() => {
              if (
                window.confirm(
                  'Effacer toutes les ventes de la journée en cours sans archiver ?',
                )
              ) {
                onClearDaySales();
                onNotify('Ventes du jour effacées.');
              }
            }}
          >
            Réinitialiser les ventes du jour sans archiver
          </button>
        )}
      </div>

      {/* Modal confirmation clôture */}
      {showCloseModal && (
        <div className="modal-backdrop" onClick={() => setShowCloseModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Clôturer la journée ?</h3>
            </div>
            <div className="stack-sm">
              <p className="muted small">
                Le bilan du <strong>{formatDateFr(currentDay.dateKey)}</strong> (
                <strong>{formatMoney(totals.totalSales, currency)}</strong>, {totals.totalItems}{' '}
                articles) sera enregistré dans l'onglet <strong>Historique</strong>.
              </p>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={carryOverStock}
                  onChange={(e) => setCarryOverStock(e.target.checked)}
                />
                <span>
                  Reporter automatiquement le <strong>stock restant</strong> comme stock de
                  départ pour demain
                </span>
              </label>

              <div className="grid-2" style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCloseModal(false)}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    onCloseDay(carryOverStock);
                    setShowCloseModal(false);
                  }}
                >
                  Oui, clôturer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
