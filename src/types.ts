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

export interface NotificationSettings {
  lowStockAlerts: boolean;
  dailySummaryReminder: boolean;
  teamSalesAlerts: boolean;
}

export interface ShopSettings {
  shopName: string;
  sellerName: string;
  currency: CurrencyCode;
  shopType?: string;
  shopPhone?: string;
  shopAddress?: string;
  autoCarryOverStock?: boolean;
  soundFeedback?: boolean;
  notifications?: NotificationSettings;
}

export interface BoutikData {
  version: number;
  settings: ShopSettings;
  products: Product[];
  currentDay: CurrentDayState;
  history: ClosedDayRecord[];
}

export type ShopPlan = 'free' | 'pro' | 'business';
export type ShopStatus = 'active' | 'suspended';
export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended';
export type PaymentMethod = 'moncash';
export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'cancelled';

export interface SubscriptionPlan {
  id: string;
  name: string;
  price_htg: number;
  duration_days: number;
  is_active: boolean;
  sort_order: number;
}

export interface PaymentTransaction {
  id: string;
  shop_id: string;
  shop_name?: string;
  plan_id: string;
  payment_method: PaymentMethod;
  amount_htg: number;
  gateway: string;
  gateway_reference: string | null;
  status: TransactionStatus;
  created_at: string;
  verified_at: string | null;
}

export interface SubscriptionAuditLog {
  id: string;
  shop_id: string;
  action: string;
  actor_email: string;
  old_status: string | null;
  new_status: string | null;
  old_expires_at: string | null;
  new_expires_at: string | null;
  reason: string;
  created_at: string;
}

export interface ShopNotification {
  id: string;
  shop_id: string;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface ShopInfo {
  id: string;
  name: string;
  inviteCode: string;
  currency: CurrencyCode;
  phone?: string;
  address?: string;
  shopType?: string;
  createdBy?: string | null;
  plan?: ShopPlan;
  status?: ShopStatus;
  subscriptionStatus?: SubscriptionStatus;
  currentPlanId?: string | null;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  subscriptionStartsAt?: string | null;
  subscriptionExpiresAt?: string | null;
}

export interface SaasGlobalStats {
  total_users: number;
  total_shops: number;
  active_shops: number;
  suspended_shops: number;
  trial_shops?: number;
  paid_shops: number;
  expired_shops?: number;
  total_products: number;
  sales_today_htg: number;
  sales_today_count: number;
  total_closed_days: number;
  total_closed_revenue_htg: number;
  monthly_revenue_htg?: number;
  annual_revenue_htg?: number;
  total_subscription_revenue_htg?: number;
}

export interface SaasShopRow {
  id: string;
  name: string;
  invite_code: string;
  currency: string;
  plan: ShopPlan;
  status: ShopStatus;
  subscription_status?: SubscriptionStatus;
  current_plan_id?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  subscription_starts_at?: string | null;
  subscription_expires_at?: string | null;
  admin_note: string;
  created_at: string;
  created_by: string | null;
  owner_email: string | null;
  owner_name: string | null;
  members_count: number;
  products_count: number;
  today_sales_htg: number;
  today_sales_count: number;
  closed_days_count: number;
  closed_revenue_htg: number;
  last_activity_at: string;
}

export interface SaasUserRow {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  shops_count: number;
  shops: { id: string; name: string; role: string }[];
}

export interface SaasDashboardData {
  stats: SaasGlobalStats;
  shops: SaasShopRow[];
  users: SaasUserRow[];
  plans?: SubscriptionPlan[];
  transactions?: PaymentTransaction[];
}

export interface SaasShopDetails {
  members: {
    user_id: string;
    email: string | null;
    display_name: string;
    role: string;
    joined_at: string;
  }[];
  recent_closed_days: {
    id: string;
    date_key: string;
    closed_at: string;
    closed_by: string;
    total_sales: number;
    total_items: number;
  }[];
}

export type ShopMemberRole = 'owner' | 'admin' | 'member';

export interface ShopMemberInfo {
  userId: string;
  displayName: string;
  role: ShopMemberRole;
  joinedAt?: string;
}

export type SyncStatus = 'local' | 'synced' | 'syncing' | 'offline';

export type TabId = 'sell' | 'control' | 'stock' | 'history' | 'settings';

export type AppView =
  | TabId
  | 'dashboard'
  | 'subscription'
  | 'support';
