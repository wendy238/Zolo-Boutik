import type {
  BillCounts,
  BillDenomination,
  ClosedDayRecord,
  CurrencyCode,
  CurrentDayState,
  Product,
  ProductSummaryRow,
  SaleEntry,
  ShopSettings,
} from '../types';
import {
  formatDateFr,
  formatDualMoney,
  formatMoney,
  normalizeCurrency,
  normalizeText,
} from './format';

export const BILL_DENOMINATIONS: BillDenomination[] = [
  1000, 500, 250, 100, 50, 25, 10, 5,
];

export function createEmptyBillCounts(): BillCounts {
  return {
    1000: 0,
    500: 0,
    250: 0,
    100: 0,
    50: 0,
    25: 0,
    10: 0,
    5: 0,
  };
}

export function sumBillCounts(counts: BillCounts): number {
  return BILL_DENOMINATIONS.reduce((sum, denom) => sum + denom * (counts[denom] || 0), 0);
}

export function computeSoldByProductId(sales: SaleEntry[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const sale of sales) {
    if (sale.productId) {
      map[sale.productId] = (map[sale.productId] || 0) + sale.quantity;
    }
  }
  return map;
}

export function computeProductSummary(
  sales: SaleEntry[],
  products: Product[],
): ProductSummaryRow[] {
  const productMap = new Map<string, Product>();
  for (const p of products) {
    productMap.set(p.id, p);
  }

  const rowsMap = new Map<string, ProductSummaryRow>();
  const soldByProductId = computeSoldByProductId(sales);

  for (const sale of sales) {
    const key = sale.productId
      ? `${sale.productId}__${sale.unitPrice}`
      : `custom__${normalizeText(sale.productName)}__${sale.unitPrice}`;

    const existing = rowsMap.get(key);
    if (existing) {
      existing.totalQuantity += sale.quantity;
      existing.totalAmount += sale.quantity * sale.unitPrice;
      existing.salesCount += 1;
    } else {
      const prod = sale.productId ? productMap.get(sale.productId) : undefined;
      const openingStock = prod ? prod.openingStock : null;
      const restockedToday = prod ? prod.restockedToday : 0;
      const totalSoldForProduct = sale.productId ? soldByProductId[sale.productId] || 0 : sale.quantity;
      const remainingStock =
        openingStock !== null ? openingStock + restockedToday - totalSoldForProduct : null;

      rowsMap.set(key, {
        key,
        productId: sale.productId,
        productName: prod ? prod.name : sale.productName,
        category: prod ? prod.category : sale.category,
        unitPrice: sale.unitPrice,
        totalQuantity: sale.quantity,
        totalAmount: sale.quantity * sale.unitPrice,
        salesCount: 1,
        openingStock,
        restockedToday,
        remainingStock,
      });
    }
  }

  return Array.from(rowsMap.values());
}

export type SortMode = 'alpha' | 'amount' | 'quantity' | 'category';

export function sortSummaryRows(rows: ProductSummaryRow[], mode: SortMode): ProductSummaryRow[] {
  const copy = [...rows];
  switch (mode) {
    case 'amount':
      return copy.sort((a, b) => b.totalAmount - a.totalAmount || a.productName.localeCompare(b.productName, 'fr'));
    case 'quantity':
      return copy.sort((a, b) => b.totalQuantity - a.totalQuantity || a.productName.localeCompare(b.productName, 'fr'));
    case 'category':
      return copy.sort(
        (a, b) =>
          a.category.localeCompare(b.category) ||
          a.productName.localeCompare(b.productName, 'fr'),
      );
    case 'alpha':
    default:
      return copy.sort((a, b) => a.productName.localeCompare(b.productName, 'fr'));
  }
}

export interface DayTotals {
  totalSales: number;
  totalItems: number;
  distinctProducts: number;
  totalExpenses: number;
  expectedCash: number;
  cashDifference: number | null;
}

export function computeDayTotals(
  currentDay: CurrentDayState,
  summaryRows: ProductSummaryRow[],
): DayTotals {
  const totalSales = summaryRows.reduce((s, r) => s + r.totalAmount, 0);
  const totalItems = summaryRows.reduce((s, r) => s + r.totalQuantity, 0);
  const distinctProducts = summaryRows.length;
  const totalExpenses = currentDay.expenses.reduce((s, e) => s + e.amount, 0);
  const expectedCash = currentDay.openingCash + totalSales - totalExpenses;
  const cashDifference =
    currentDay.countedCash !== null ? currentDay.countedCash - expectedCash : null;

  return {
    totalSales,
    totalItems,
    distinctProducts,
    totalExpenses,
    expectedCash,
    cashDifference,
  };
}

export function buildWhatsAppReport(params: {
  dateKey: string;
  settings: ShopSettings;
  summaryRows: ProductSummaryRow[];
  openingCash: number;
  expenses: { label: string; amount: number }[];
  countedCash: number | null;
  note: string;
}): string {
  const { dateKey, settings, summaryRows, openingCash, expenses, countedCash, note } = params;
  const currency = normalizeCurrency(settings.currency);
  const sorted = sortSummaryRows(summaryRows, 'alpha');
  const totalSales = sorted.reduce((s, r) => s + r.totalAmount, 0);
  const totalItems = sorted.reduce((s, r) => s + r.totalQuantity, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const expectedCash = openingCash + totalSales - totalExpenses;
  const diff = countedCash !== null ? countedCash - expectedCash : null;

  const lines: string[] = [];
  lines.push(`*BILAN DES VENTES — ${settings.shopName || 'Zolo Boutik'}*`);
  lines.push(`Date : ${formatDateFr(dateKey)}`);
  lines.push(`Devise : ${currency === '$HT' ? 'Dollars HT ($HT)' : 'Gourdes (HTG)'} (1 $HT = 5 HTG)`);
  if (settings.sellerName) {
    lines.push(`Vendeuse : ${settings.sellerName}`);
  }
  lines.push('');
  lines.push(`*DÉTAIL DES VENTES (${totalItems} articles)*`);

  if (sorted.length === 0) {
    lines.push('Aucune vente enregistrée.');
  } else {
    for (const row of sorted) {
      const stockInfo =
        row.remainingStock !== null ? ` [Reste : ${row.remainingStock}]` : '';
      lines.push(
        `- ${row.productName} : ${row.totalQuantity} x ${formatMoney(row.unitPrice, currency, false)} = *${formatMoney(row.totalAmount, currency)}*${stockInfo}`,
      );
    }
  }

  lines.push('');
  lines.push(`*TOTAL VENTES : ${formatDualMoney(totalSales, currency)}*`);
  lines.push('');
  lines.push('*CONTRÔLE DE CAISSE*');
  lines.push(`- Fond de caisse : ${formatMoney(openingCash, currency)}`);
  lines.push(`- Ventes du jour : +${formatMoney(totalSales, currency)}`);

  if (expenses.length > 0) {
    lines.push(`- Sorties / Dépenses : -${formatMoney(totalExpenses, currency)}`);
    for (const exp of expenses) {
      lines.push(`  • ${exp.label} : -${formatMoney(exp.amount, currency)}`);
    }
  }

  lines.push(`- Attendu en caisse : *${formatDualMoney(expectedCash, currency)}*`);

  if (countedCash !== null && diff !== null) {
    lines.push(`- Argent compté : *${formatDualMoney(countedCash, currency)}*`);
    if (Math.abs(diff) < 0.01) {
      lines.push(`Statut : *Caisse exacte (0 ${currency} d'écart)*`);
    } else if (diff < 0) {
      lines.push(`Statut : *Manquant de ${formatDualMoney(Math.abs(diff), currency)}*`);
    } else {
      lines.push(`Statut : *Surplus de +${formatDualMoney(diff, currency)}*`);
    }
  }

  if (note.trim()) {
    lines.push('');
    lines.push(`Note : ${note.trim()}`);
  }

  return lines.join('\n');
}

export function buildClosedDayWhatsAppReport(
  record: ClosedDayRecord,
  currency: CurrencyCode = 'HTG',
): string {
  return buildWhatsAppReport({
    dateKey: record.dateKey,
    settings: {
      shopName: record.shopName,
      sellerName: record.sellerName,
      currency,
    },
    summaryRows: record.summaryRows,
    openingCash: record.openingCash,
    expenses: record.expenses,
    countedCash: record.countedCash,
    note: record.note,
  });
}
