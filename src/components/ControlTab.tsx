import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Banknote,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  Minus,
  Plus,
  Printer,
  Share2,
  Trash2,
} from 'lucide-react';
import type {
  BillDenomination,
  CurrentDayState,
  Product,
  ProductSummaryRow,
  ShopSettings,
} from '../types';
import {
  CATEGORY_MAP,
  formatDateFr,
  formatDualMoney,
  formatMoney,
  getOtherCurrency,
  normalizeCurrency,
} from '../utils/format';
import {
  BILL_DENOMINATIONS,
  buildWhatsAppReport,
  computeDayTotals,
  sortSummaryRows,
  sumBillCounts,
  type SortMode,
} from '../utils/summary';
import { CategoryIcon } from './CategoryIcon';
import { CurrencyAmountInput } from './CurrencyAmountInput';

interface ControlTabProps {
  currentDay: CurrentDayState;
  products: Product[];
  summaryRows: ProductSummaryRow[];
  settings: ShopSettings;
  onSetOpeningCash: (amount: number) => void;
  onSetCountedCash: (amount: number | null) => void;
  onUpdateBillCount: (denom: BillDenomination, count: number) => void;
  onResetBillCounts: () => void;
  onAddExpense: (label: string, amount: number) => void;
  onRemoveExpense: (id: string) => void;
  onToggleCheckedKey: (key: string) => void;
  onSetNote: (note: string) => void;
  onSetDateKey: (dateKey: string) => void;
  onCloseDay: (carryOverStock: boolean) => void;
  onClearDaySales: () => void;
  onNotify: (msg: string) => void;
}

export const ControlTab: React.FC<ControlTabProps> = ({
  currentDay,
  summaryRows,
  settings,
  onSetOpeningCash,
  onSetCountedCash,
  onUpdateBillCount,
  onResetBillCounts,
  onAddExpense,
  onRemoveExpense,
  onToggleCheckedKey,
  onSetNote,
  onSetDateKey,
  onCloseDay,
  onClearDaySales,
  onNotify,
}) => {
  const [sortMode, setSortMode] = useState<SortMode>('alpha');
  const [showBillCounter, setShowBillCounter] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expenseLabel, setExpenseLabel] = useState('');
  const [expenseAmountHTG, setExpenseAmountHTG] = useState<number | null>(null);

  const [showCloseModal, setShowCloseModal] = useState(false);
  const [carryOverStock, setCarryOverStock] = useState(true);

  const currency = normalizeCurrency(settings.currency);
  const otherCurrency = getOtherCurrency(currency);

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

  const billsTotal = useMemo(
    () => sumBillCounts(currentDay.billCounts),
    [currentDay.billCounts],
  );

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const val = expenseAmountHTG ?? 0;
    if (!expenseLabel.trim() || val <= 0) return;
    onAddExpense(expenseLabel.trim(), val);
    setExpenseLabel('');
    setExpenseAmountHTG(null);
    setShowExpenseForm(false);
  };

  const getReportText = () =>
    buildWhatsAppReport({
      dateKey: currentDay.dateKey,
      settings,
      summaryRows,
      openingCash: currentDay.openingCash,
      expenses: currentDay.expenses,
      countedCash: currentDay.countedCash,
      note: currentDay.note,
    });

  const handleCopyWhatsApp = async () => {
    const text = getReportText();
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Bilan copié ! Tu peux le coller dans WhatsApp.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onNotify('Bilan copié pour WhatsApp !');
    }
  };

  const handleNativeShare = async () => {
    const text = getReportText();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Contrôle ${formatDateFr(currentDay.dateKey)}`,
          text,
        });
        return;
      } catch {
        // Utilisateur a annulé
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="stack-md">
      {/* En-tête résumé KPI */}
      <div className="hero-summary-card">
        <div className="hero-top-row">
          <div>
            <span className="hero-label">Total des ventes du jour</span>
            <div className="hero-amount">{formatMoney(totals.totalSales, currency)}</div>
            <div className="hero-sub-amount">
              = {formatMoney(totals.totalSales, otherCurrency)} • 1 $HT = 5 HTG
            </div>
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
              <strong>{formatDualMoney(totals.totalSales, currency)}</strong>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2 : CONTRÔLE DE CAISSE */}
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title">
            <Banknote size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
            Contrôle de caisse
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowExpenseForm((v) => !v)}
          >
            <Plus size={14} /> Sortie / Dépense
          </button>
        </div>

        <div className="cash-line">
          <label htmlFor="opening-cash">Fond de caisse (départ)</label>
          <CurrencyAmountInput
            id="opening-cash"
            valueHTG={currentDay.openingCash}
            onChangeHTG={(val) => onSetOpeningCash(val ?? 0)}
            defaultCurrency={currency}
            inputClassName="input input-sm cash-num"
            placeholder="0"
            min={0}
            emptyWhenZero
            className="cash-currency-control"
          />
        </div>

        <div className="cash-line">
          <span>+ Total ventes du jour</span>
          <strong className="text-primary">+{formatMoney(totals.totalSales, currency)}</strong>
        </div>

        {showExpenseForm && (
          <form onSubmit={handleAddExpense} className="expense-form">
            <input
              type="text"
              className="input input-sm flex-1"
              placeholder="Motif (ex: Glace, Patron, Monnaie…)"
              value={expenseLabel}
              onChange={(e) => setExpenseLabel(e.target.value)}
              required
            />
            <CurrencyAmountInput
              valueHTG={expenseAmountHTG}
              onChangeHTG={setExpenseAmountHTG}
              defaultCurrency={currency}
              inputClassName="input input-sm expense-num"
              min={0}
              required
              showEquivalent={false}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              OK
            </button>
          </form>
        )}

        {currentDay.expenses.length > 0 && (
          <div className="expense-list">
            <div className="cash-line">
              <span>- Sorties / Dépenses</span>
              <strong className="text-danger">
                -{formatMoney(totals.totalExpenses, currency)}
              </strong>
            </div>
            {currentDay.expenses.map((exp) => (
              <div key={exp.id} className="expense-item">
                <span className="muted small">↳ {exp.label}</span>
                <div className="row-gap-xs">
                  <span className="small">-{formatMoney(exp.amount, currency)}</span>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => onRemoveExpense(exp.id)}
                    aria-label="Supprimer dépense"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="cash-expected-box">
          <span>= Attendu en caisse</span>
          <div className="cash-expected-values">
            <strong>{formatMoney(totals.expectedCash, currency)}</strong>
            <span className="tiny muted">
              = {formatMoney(totals.expectedCash, otherCurrency)}
            </span>
          </div>
        </div>

        {/* Argent réellement compté */}
        <div className="cash-line" style={{ marginTop: 4 }}>
          <label htmlFor="counted-cash">
            <strong>Argent compté en caisse</strong>
          </label>
          <CurrencyAmountInput
            id="counted-cash"
            valueHTG={currentDay.countedCash}
            onChangeHTG={onSetCountedCash}
            defaultCurrency={currency}
            inputClassName="input cash-num strong-input"
            placeholder="Saisir…"
            min={0}
            className="cash-currency-control"
          />
        </div>

        {/* Compteur de billets HTG */}
        <button
          type="button"
          className="bill-toggle-btn"
          onClick={() => setShowBillCounter((v) => !v)}
        >
          <span className="row-gap-xs">
            <Calculator size={15} />
            <span>Compteur de billets HTG (1000, 500, 250, 100…)</span>
          </span>
          {showBillCounter ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showBillCounter && (
          <div className="bill-counter-box">
            <div className="bill-grid">
              {BILL_DENOMINATIONS.map((denom) => {
                const count = currentDay.billCounts[denom] || 0;
                return (
                  <div key={denom} className="bill-row">
                    <div className="bill-denom">
                      <span>{denom} G</span>
                      {currency === '$HT' && (
                        <small>{formatMoney(denom, '$HT')}</small>
                      )}
                    </div>
                    <div className="stepper">
                      <button
                        type="button"
                        onClick={() => onUpdateBillCount(denom, Math.max(0, count - 1))}
                        aria-label={`Moins ${denom} G`}
                      >
                        <Minus size={13} />
                      </button>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        className="bill-input"
                        value={count === 0 ? '' : count}
                        placeholder="0"
                        onChange={(e) =>
                          onUpdateBillCount(denom, parseInt(e.target.value, 10) || 0)
                        }
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateBillCount(denom, count + 1)}
                        aria-label={`Plus ${denom} G`}
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <span className="bill-sub">
                      {formatMoney(denom * count, currency, currency === '$HT')}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="row-between" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onResetBillCounts}
              >
                Remettre à 0
              </button>
              <strong>Total billets : {formatDualMoney(billsTotal, currency)}</strong>
            </div>
          </div>
        )}

        {/* VERDICT CAISSE */}
        {totals.cashDifference !== null && (
          <div
            className={`cash-verdict ${
              Math.abs(totals.cashDifference) < 0.01
                ? 'exact'
                : totals.cashDifference < 0
                  ? 'short'
                  : 'over'
            }`}
          >
            {Math.abs(totals.cashDifference) < 0.01 ? (
              <>
                <CheckCircle2 size={20} />
                <div>
                  <strong>Caisse exacte ! (0 {currency} d'écart)</strong>
                  <div className="tiny">Tout correspond parfaitement, aucun écart détecté.</div>
                </div>
              </>
            ) : totals.cashDifference < 0 ? (
              <>
                <AlertTriangle size={20} />
                <div>
                  <strong>
                    Manquant de {formatDualMoney(Math.abs(totals.cashDifference), currency)}
                  </strong>
                  <div className="tiny">
                    Vérifie s'il y a une dépense non notée ou une monnaie rendue en trop.
                  </div>
                </div>
              </>
            ) : (
              <>
                <Info size={20} />
                <div>
                  <strong>Surplus de +{formatDualMoney(totals.cashDifference, currency)}</strong>
                  <div className="tiny">
                    Il y a un peu plus en caisse — peut-être une vente oubliée sur la liste ?
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Note libre */}
        <div>
          <label className="field-label" htmlFor="day-note">
            Note / Remarque (optionnel)
          </label>
          <input
            id="day-note"
            type="text"
            className="input input-sm"
            placeholder={
              currency === '$HT'
                ? 'Ex: Livraison Cola attendue demain, crédit client Jean 20 $HT…'
                : 'Ex: Livraison Cola attendue demain, crédit client Jean 100 HTG…'
            }
            value={currentDay.note}
            onChange={(e) => onSetNote(e.target.value)}
          />
        </div>
      </div>

      {/* SECTION 3 : PARTAGER & CLÔTURER */}
      <div className="card stack-sm">
        <h2 className="section-title">Partager & Terminer la journée</h2>

        <div className="grid-2">
          <button type="button" className="btn btn-whatsapp" onClick={handleNativeShare}>
            <Share2 size={16} /> Envoyer WhatsApp
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleCopyWhatsApp}>
            <Copy size={16} /> Copier le bilan
          </button>
        </div>

        <button type="button" className="btn btn-outline btn-full" onClick={handlePrint}>
          <Printer size={16} /> Imprimer / Enregistrer en PDF
        </button>

        <div className="divider" />

        <button
          type="button"
          className="btn btn-primary btn-full btn-lg"
          disabled={currentDay.sales.length === 0 && currentDay.expenses.length === 0}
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
                <strong>{formatDualMoney(totals.totalSales, currency)}</strong>, {totals.totalItems}{' '}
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
