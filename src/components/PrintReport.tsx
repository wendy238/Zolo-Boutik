import React from 'react';
import type { CurrentDayState, ProductSummaryRow, ShopSettings } from '../types';
import {
  formatDateFr,
  formatDualMoney,
  formatMoney,
  getOtherCurrency,
  normalizeCurrency,
} from '../utils/format';
import { computeDayTotals, sortSummaryRows } from '../utils/summary';

interface PrintReportProps {
  currentDay: CurrentDayState;
  summaryRows: ProductSummaryRow[];
  settings: ShopSettings;
}

export const PrintReport: React.FC<PrintReportProps> = ({
  currentDay,
  summaryRows,
  settings,
}) => {
  const currency = normalizeCurrency(settings.currency);
  const otherCurrency = getOtherCurrency(currency);
  const sorted = sortSummaryRows(summaryRows, 'alpha');
  const totals = computeDayTotals(currentDay, summaryRows);

  return (
    <div className="print-only">
      <div className="print-header">
        <div>
          <img src="/logo-full.png" alt="Zolo Boutik" className="print-wordmark" />
          <h1>{settings.shopName || 'Zolo Boutik'} — Fiche de Contrôle</h1>
          <p>
            Date : <strong>{formatDateFr(currentDay.dateKey)}</strong>
            {settings.sellerName ? ` • Vendeuse : ${settings.sellerName}` : ''}
            {` • Devise : ${currency} (1 $HT = 5 HTG)`}
          </p>
        </div>
        <div className="print-total-box">
          <span>TOTAL VENTES</span>
          <strong>{formatMoney(totals.totalSales, currency)}</strong>
          <span style={{ fontSize: 11 }}>
            = {formatMoney(totals.totalSales, otherCurrency)}
          </span>
        </div>
      </div>

      <table className="print-table">
        <thead>
          <tr>
            <th>Produit</th>
            <th className="num">Prix U.</th>
            <th className="num">Qté</th>
            <th className="num">Sous-total</th>
            <th className="num">Stock restant</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.key}>
              <td>{row.productName}</td>
              <td className="num">{formatMoney(row.unitPrice, currency)}</td>
              <td className="num">{row.totalQuantity}</td>
              <td className="num">
                <strong>{formatMoney(row.totalAmount, currency)}</strong>
              </td>
              <td className="num">
                {row.remainingStock !== null ? row.remainingStock : '—'}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>
              <strong>TOTAL ({sorted.length} produits)</strong>
            </td>
            <td className="num">
              <strong>{totals.totalItems}</strong>
            </td>
            <td className="num">
              <strong>{formatDualMoney(totals.totalSales, currency)}</strong>
            </td>
            <td />
          </tr>
        </tfoot>
      </table>

      <div className="print-cash-grid">
        <div>
          <h3>Contrôle de Caisse</h3>
          <p>Fond de caisse (départ) : {formatMoney(currentDay.openingCash, currency)}</p>
          <p>+ Ventes du jour : {formatMoney(totals.totalSales, currency)}</p>
          {totals.totalExpenses > 0 && (
            <p>- Sorties / Dépenses : {formatMoney(totals.totalExpenses, currency)}</p>
          )}
          <p>
            <strong>= Attendu en caisse : {formatDualMoney(totals.expectedCash, currency)}</strong>
          </p>
          {currentDay.countedCash !== null && (
            <>
              <p>Argent compté : {formatDualMoney(currentDay.countedCash, currency)}</p>
              <p>
                <strong>
                  Écart :{' '}
                  {Math.abs(totals.cashDifference || 0) < 0.01
                    ? `Exact (0 ${currency})`
                    : totals.cashDifference! < 0
                      ? `Manquant ${formatDualMoney(Math.abs(totals.cashDifference!), currency)}`
                      : `Surplus +${formatDualMoney(totals.cashDifference!, currency)}`}
                </strong>
              </p>
            </>
          )}
        </div>

        <div>
          <h3>Remarques & Visa</h3>
          <p>{currentDay.note || 'Aucune remarque.'}</p>
          <div className="print-signature">Signature vendeuse / patron : ____________________</div>
        </div>
      </div>
    </div>
  );
};
