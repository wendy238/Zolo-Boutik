export type CategoryId =
  | 'boissons'
  | 'alimentaire'
  | 'snacks'
  | 'hygiene'
  | 'autres';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
}

export interface Product {
  id: string;
  name: string;
  aliases: string[];
  category: CategoryId;
  price: number; // HTG
  openingStock: number | null; // null = stock non suivi
  restockedToday: number;
  lowStockThreshold: number;
  createdAt: string;
}

export interface SaleEntry {
  id: string;
  productId: string | null; // null si produit ponctuel hors catalogue
  productName: string;
  category: CategoryId;
  unitPrice: number;
  quantity: number;
  timestamp: string; // ISO
  source: 'tap' | 'rapid' | 'custom';
  soldBy?: string; // Prénom de la vendeuse / membre
}

export interface CashExpense {
  id: string;
  label: string;
  amount: number;
  timestamp: string;
}

export type BillDenomination = 1000 | 500 | 250 | 100 | 50 | 25 | 10 | 5;

export type BillCounts = Record<BillDenomination, number>;

export interface CurrentDayState {
  dateKey: string; // YYYY-MM-DD
  sales: SaleEntry[];
  openingCash: number; // Fond de caisse de départ (HTG)
  countedCash: number | null; // Argent compté en caisse (HTG)
  billCounts: BillCounts;
  expenses: CashExpense[];
  checkedSummaryKeys: string[]; // Cases cochées lors du contrôle
  note: string;
}

export interface ProductSummaryRow {
  key: string;
  productId: string | null;
  productName: string;
  category: CategoryId;
  unitPrice: number;
  totalQuantity: number;
  totalAmount: number;
  salesCount: number; // Nombre de lignes de vente regroupées
  openingStock: number | null;
  restockedToday: number;
  remainingStock: number | null;
}

export interface ClosedDayRecord {
  id: string;
  dateKey: string;
  closedAt: string;
  shopName: string;
  sellerName: string;
  totalSales: number;
  totalItems: number;
  distinctProducts: number;
  openingCash: number;
  totalExpenses: number;
  expectedCash: number;
  countedCash: number | null;
  cashDifference: number | null;
  summaryRows: ProductSummaryRow[];
  expenses: CashExpense[];
  salesCount: number;
  note: string;
}

export type CurrencyCode = 'HTG' | '$HT';

export interface ShopSettings {
  shopName: string;
  sellerName: string;
  currency: CurrencyCode;
  adminPin?: string;
}

export interface BoutikData {
  version: number;
  settings: ShopSettings;
  products: Product[];
  currentDay: CurrentDayState;
  history: ClosedDayRecord[];
}

export interface ShopInfo {
  id: string;
  name: string;
  inviteCode: string;
  currency: CurrencyCode;
  createdBy?: string | null;
}

export type ShopMemberRole = 'owner' | 'admin' | 'member';

export interface ShopMemberInfo {
  userId: string;
  displayName: string;
  role: ShopMemberRole;
  joinedAt?: string;
}

export type SyncStatus = 'local' | 'synced' | 'syncing' | 'offline';

export type TabId = 'sell' | 'control' | 'stock' | 'history' | 'admin' | 'settings';
