import React from 'react';
import type { CurrentDayState, ProductSummaryRow, ShopSettings } from '../types';
import { formatDateFr, formatHTG } from '../utils/format';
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
  const sorted = sortSummaryRows(summaryRows, 'alpha');
  const totals = computeDayTotals(currentDay, summaryRows);

  return (
    <div className="print-only">
      <div className="print-header">
        <div>
          <img src="/logo-full.png" alt="Zolo Boutik" className="print-wordmark" />
          <h1>{settings.shopName || 'Zolo Boutik'} — Fiche de Contrôle du Soir</h1>
          <p>
            Date : <strong>{formatDateFr(currentDay.dateKey)}</strong>
            {settings.sellerName ? ` • Vendeuse : ${settings.sellerName}` : ''}
          </p>
        </div>
        <div className="print-total-box">
          <span>TOTAL VENTES</span>
          <strong>{formatHTG(totals.totalSales)}</strong>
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
              <td className="num">{formatHTG(row.unitPrice, false)} G</td>
              <td className="num">{row.totalQuantity}</td>
              <td className="num">
                <strong>{formatHTG(row.totalAmount)}</strong>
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
              <strong>{formatHTG(totals.totalSales)}</strong>
            </td>
            <td />
          </tr>
        </tfoot>
      </table>

      <div className="print-cash-grid">
        <div>
          <h3>Contrôle de Caisse</h3>
          <p>Fond de caisse du matin : {formatHTG(currentDay.openingCash)}</p>
          <p>+ Ventes du jour : {formatHTG(totals.totalSales)}</p>
          {totals.totalExpenses > 0 && (
            <p>- Sorties / Dépenses : {formatHTG(totals.totalExpenses)}</p>
          )}
          <p>
            <strong>= Attendu en caisse : {formatHTG(totals.expectedCash)}</strong>
          </p>
          {currentDay.countedCash !== null && (
            <>
              <p>Argent compté : {formatHTG(currentDay.countedCash)}</p>
              <p>
                <strong>
                  Écart :{' '}
                  {totals.cashDifference === 0
                    ? 'Exact (0 HTG)'
                    : totals.cashDifference! < 0
                      ? `Manquant ${formatHTG(Math.abs(totals.cashDifference!))}`
                      : `Surplus +${formatHTG(totals.cashDifference!)}`}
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
