import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BillCounts,
  BillDenomination,
  BoutikData,
  CategoryId,
  ClosedDayRecord,
  CurrentDayState,
  Product,
  SaleEntry,
  ShopInfo,
  ShopSettings,
  SyncStatus,
} from '../types';
import { supabase } from '../lib/supabase';
import { generateId, getDateKeyInHaiti, getTodayKey, normalizeCurrency } from '../utils/format';
import {
  computeDayTotals,
  computeProductSummary,
  computeSoldByProductId,
  createEmptyBillCounts,
  sumBillCounts,
} from '../utils/summary';

const LOCAL_STORAGE_KEY = 'zolo_boutik_local_v1';
const LEGACY_STORAGE_KEY = 'boutik_htg_data_v1';

function getStorageKey(shopId: string | null): string {
  return shopId ? `zolo_boutik_shop_${shopId}` : LOCAL_STORAGE_KEY;
}

function getDirtyKey(shopId: string): string {
  return `zolo_boutik_dirty_${shopId}`;
}

function isShopDirty(shopId: string | null): boolean {
  if (!shopId) return false;
  return localStorage.getItem(getDirtyKey(shopId)) === '1';
}

function markShopDirty(shopId: string | null, dirty: boolean) {
  if (!shopId) return;
  if (dirty) localStorage.setItem(getDirtyKey(shopId), '1');
  else localStorage.removeItem(getDirtyKey(shopId));
}

function createFreshDay(dateKey = getTodayKey(), openingCash = 0): CurrentDayState {
  return {
    dateKey,
    sales: [],
    openingCash,
    countedCash: null,
    billCounts: createEmptyBillCounts(),
    expenses: [],
    checkedSummaryKeys: [],
    note: '',
  };
}

function createInitialData(shop: ShopInfo | null, sellerName: string): BoutikData {
  return {
    version: 1,
    settings: {
      shopName: shop?.name || 'Zolo Boutik',
      sellerName,
      currency: normalizeCurrency(shop?.currency),
      shopType: 'Boutique / Mini-market',
      shopPhone: '',
      shopAddress: '',
      autoCarryOverStock: true,
      soundFeedback: true,
      notifications: {
        lowStockAlerts: true,
        dailySummaryReminder: true,
        teamSalesAlerts: true,
      },
    },
    products: [],
    currentDay: createFreshDay(),
    history: [],
  };
}

function loadStoredData(shop: ShopInfo | null, sellerName: string): BoutikData {
  const key = getStorageKey(shop?.id ?? null);
  try {
    let raw = localStorage.getItem(key);
    if (!raw && !shop) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    }
    if (!raw) return createInitialData(shop, sellerName);
    const parsed = JSON.parse(raw) as Partial<BoutikData>;
    if (!parsed || typeof parsed !== 'object') return createInitialData(shop, sellerName);

    const base = createInitialData(shop, sellerName);
    const todayKey = getTodayKey();
    const storedDay = parsed.currentDay;
    const isSameDay = !storedDay?.dateKey || storedDay.dateKey === todayKey;

    if (!isSameDay && storedDay?.dateKey && Array.isArray(storedDay.sales) && storedDay.sales.length > 0) {
      try {
        localStorage.setItem(
          `zolo_boutik_unclosed_${shop?.id ?? 'local'}_${storedDay.dateKey}`,
          JSON.stringify(storedDay),
        );
      } catch {
        // Ignorer si quota plein
      }
    }

    return {
      version: 1,
      settings: {
        ...base.settings,
        ...(parsed.settings || {}),
        shopName: shop?.name || parsed.settings?.shopName || base.settings.shopName,
        sellerName: sellerName || parsed.settings?.sellerName || '',
        currency: normalizeCurrency(shop?.currency || parsed.settings?.currency),
        notifications: {
          ...base.settings.notifications!,
          ...(parsed.settings?.notifications || {}),
        },
      },
      products: Array.isArray(parsed.products) ? parsed.products : base.products,
      currentDay: isSameDay
        ? {
            ...createFreshDay(todayKey),
            ...(storedDay || {}),
            dateKey: todayKey,
            billCounts: {
              ...createEmptyBillCounts(),
              ...(storedDay?.billCounts || {}),
            },
            sales: Array.isArray(storedDay?.sales) ? storedDay.sales : [],
            expenses: Array.isArray(storedDay?.expenses) ? storedDay.expenses : [],
            checkedSummaryKeys: Array.isArray(storedDay?.checkedSummaryKeys)
              ? storedDay.checkedSummaryKeys
              : [],
          }
        : createFreshDay(todayKey, Number(storedDay?.openingCash) || 0),
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return createInitialData(shop, sellerName);
  }
}

interface UseBoutikStoreOptions {
  activeShop: ShopInfo | null;
  sellerName: string;
  isReadOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

export function useBoutikStore({
  activeShop,
  sellerName,
  isReadOnly = false,
  onReadOnlyBlocked,
}: UseBoutikStoreOptions) {
  const shopId = activeShop?.id ?? null;
  const [data, setData] = useState<BoutikData>(() => loadStoredData(activeShop, sellerName));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    shopId ? (navigator.onLine ? 'syncing' : 'offline') : 'local',
  );

  const guardWrite = useCallback((): boolean => {
    if (!isReadOnly) return true;
    onReadOnlyBlocked?.();
    return false;
  }, [isReadOnly, onReadOnlyBlocked]);

  const dataRef = useRef(data);
  dataRef.current = data;
  const cashSyncTimer = useRef<number | null>(null);
  const manualDateKeyRef = useRef<string | null>(null);
  const repairedShopRef = useRef<string | null>(null);

  const triggerAutoBackup = useCallback(
    (reason: string) => {
      try {
        localStorage.setItem(
          `zolo_boutik_auto_backup_${shopId ?? 'local'}`,
          JSON.stringify({ savedAt: new Date().toISOString(), reason, data: dataRef.current }),
        );
      } catch {
        // Ignorer si quota plein
      }
      if (supabase && shopId && navigator.onLine) {
        void Promise.resolve(
          supabase.rpc('create_shop_backup', {
            p_shop_id: shopId,
            p_reason: reason,
          }),
        ).catch(() => {});
      }
    },
    [shopId],
  );

  // Recharger le cache local quand on change de boutique
  useEffect(() => {
    setData(loadStoredData(activeShop, sellerName));
    setSyncStatus(shopId ? (navigator.onLine ? 'syncing' : 'offline') : 'local');
  }, [shopId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Garder shopName / sellerName / currency synchronisés avec le profil cloud
  useEffect(() => {
    if (!activeShop && !sellerName) return;
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        shopName: activeShop ? activeShop.name : prev.settings.shopName,
        sellerName: sellerName || prev.settings.sellerName,
        currency: activeShop ? normalizeCurrency(activeShop.currency) : prev.settings.currency,
      },
    }));
  }, [activeShop?.name, activeShop?.currency, sellerName, activeShop]);

  // Sauvegarde locale automatique (fonctionnement 100% hors-ligne garanti)
  useEffect(() => {
    try {
      localStorage.setItem(getStorageKey(shopId), JSON.stringify(data));
    } catch {
      // Ignorer si quota plein
    }
  }, [data, shopId]);

  const activeSeller = sellerName.trim() || data.settings.sellerName.trim() || '';

  // Helpers Supabase Cloud
  const syncCashDayToCloud = useCallback(
    (day: CurrentDayState) => {
      if (!supabase || !shopId) return;
      if (cashSyncTimer.current) window.clearTimeout(cashSyncTimer.current);
      cashSyncTimer.current = window.setTimeout(async () => {
        if (!navigator.onLine) {
          markShopDirty(shopId, true);
          setSyncStatus('offline');
          return;
        }
        setSyncStatus('syncing');
        const { error } = await supabase!.from('shop_cash_days').upsert({
          shop_id: shopId,
          date_key: day.dateKey,
          opening_cash: day.openingCash,
          counted_cash: day.countedCash,
          bill_counts: day.billCounts,
          expenses: day.expenses,
          checked_summary_keys: day.checkedSummaryKeys,
          note: day.note,
          updated_at: new Date().toISOString(),
        });
        if (error) {
          markShopDirty(shopId, true);
          setSyncStatus('offline');
        } else {
          setSyncStatus('synced');
        }
      }, 350);
    },
    [shopId],
  );

  const upsertProductCloud = useCallback(
    async (p: Product) => {
      if (!supabase || !shopId) return;
      if (!navigator.onLine) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      const { error } = await supabase.from('shop_products').upsert({
        id: p.id,
        shop_id: shopId,
        name: p.name,
        aliases: p.aliases,
        category: p.category,
        price: p.price,
        opening_stock: p.openingStock,
        restocked_today: p.restockedToday,
        low_stock_threshold: p.lowStockThreshold,
        created_at: p.createdAt,
      });
      if (error) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
      } else {
        setSyncStatus('synced');
      }
    },
    [shopId],
  );

  const upsertSaleCloud = useCallback(
    async (sale: SaleEntry, dateKey: string) => {
      if (!supabase || !shopId) return;
      if (!navigator.onLine) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      const { error } = await supabase.from('shop_sales').upsert({
        id: sale.id,
        shop_id: shopId,
        date_key: dateKey,
        product_id: sale.productId,
        product_name: sale.productName,
        category: sale.category,
        unit_price: sale.unitPrice,
        quantity: sale.quantity,
        sold_by: sale.soldBy || '',
        source: sale.source,
        created_at: sale.timestamp,
      });
      if (error) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
      } else {
        setSyncStatus('synced');
      }
    },
    [shopId],
  );

  // Pull complet depuis Supabase pour la boutique active et la date courante
  const pullFromCloud = useCallback(
    async (targetDateKey?: string) => {
      if (!supabase || !shopId) return;
      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      const dateKey = targetDateKey || dataRef.current.currentDay.dateKey;
      setSyncStatus('syncing');

      try {
        const [prodRes, salesRes, cashRes, closedRes] = await Promise.all([
          supabase
            .from('shop_products')
            .select('*')
            .eq('shop_id', shopId)
            .order('name', { ascending: true }),
          supabase
            .from('shop_sales')
            .select('*')
            .eq('shop_id', shopId)
            .eq('date_key', dateKey)
            .order('created_at', { ascending: false }),
          supabase
            .from('shop_cash_days')
            .select('*')
            .eq('shop_id', shopId)
            .eq('date_key', dateKey)
            .maybeSingle(),
          supabase
            .from('shop_closed_days')
            .select('*')
            .eq('shop_id', shopId)
            .order('closed_at', { ascending: false })
            .limit(60),
        ]);

        if (prodRes.error || salesRes.error || cashRes.error || closedRes.error) {
          setSyncStatus('offline');
          return;
        }

        const cloudProducts: Product[] = (prodRes.data || []).map((row) => ({
          id: row.id,
          name: row.name,
          aliases: Array.isArray(row.aliases) ? row.aliases : [],
          category: (row.category as CategoryId) || 'autres',
          price: Number(row.price) || 0,
          openingStock: row.opening_stock === null ? null : Number(row.opening_stock),
          restockedToday: Number(row.restocked_today) || 0,
          lowStockThreshold:
            row.low_stock_threshold !== null && row.low_stock_threshold !== undefined
              ? Math.max(0, Number(row.low_stock_threshold))
              : 0,
          createdAt: row.created_at || new Date().toISOString(),
        }));

        const cloudSales: SaleEntry[] = (salesRes.data || []).map((row) => ({
          id: row.id,
          productId: row.product_id || null,
          productName: row.product_name,
          category: (row.category as CategoryId) || 'autres',
          unitPrice: Number(row.unit_price) || 0,
          quantity: Number(row.quantity) || 1,
          timestamp: row.created_at || new Date().toISOString(),
          source: (row.source as SaleEntry['source']) || 'tap',
          soldBy: row.sold_by || '',
        }));

        const cashRow = cashRes.data;
        const cloudHistory: ClosedDayRecord[] = (closedRes.data || [])
          .map((r) => r.record as ClosedDayRecord)
          .filter(Boolean);

        setData((prev) => ({
          ...prev,
          products: cloudProducts,
          currentDay: {
            dateKey,
            sales: cloudSales,
            openingCash: cashRow ? Number(cashRow.opening_cash) || 0 : 0,
            countedCash:
              cashRow && cashRow.counted_cash !== null
                ? Number(cashRow.counted_cash)
                : null,
            billCounts: {
              ...createEmptyBillCounts(),
              ...((cashRow?.bill_counts as Partial<BillCounts>) || {}),
            },
            expenses: Array.isArray(cashRow?.expenses) ? cashRow.expenses : [],
            checkedSummaryKeys: Array.isArray(cashRow?.checked_summary_keys)
              ? cashRow.checked_summary_keys
              : [],
            note: cashRow?.note || '',
          },
          history: cloudHistory,
        }));

        setSyncStatus('synced');
      } catch {
        setSyncStatus('offline');
      }
    },
    [shopId],
  );

  // Push complet de rattrapage quand internet revient après une coupure (persistant via localStorage)
  const flushOfflineChanges = useCallback(async () => {
    if (!supabase || !shopId || !navigator.onLine) return;
    if (!isShopDirty(shopId)) {
      await pullFromCloud();
      return;
    }
    setSyncStatus('syncing');
    const snap = dataRef.current;
    try {
      if (snap.products.length > 0) {
        await supabase.from('shop_products').upsert(
          snap.products.map((p) => ({
            id: p.id,
            shop_id: shopId,
            name: p.name,
            aliases: p.aliases,
            category: p.category,
            price: p.price,
            opening_stock: p.openingStock,
            restocked_today: p.restockedToday,
            low_stock_threshold: p.lowStockThreshold,
            created_at: p.createdAt,
          })),
        );
      }
      if (snap.currentDay.sales.length > 0) {
        await supabase.from('shop_sales').upsert(
          snap.currentDay.sales.map((s) => {
            const parsedTs = s.timestamp ? new Date(s.timestamp) : null;
            const trueDateKey =
              parsedTs && !Number.isNaN(parsedTs.getTime())
                ? getDateKeyInHaiti(parsedTs)
                : snap.currentDay.dateKey;
            return {
              id: s.id,
              shop_id: shopId,
              date_key: trueDateKey,
              product_id: s.productId,
              product_name: s.productName,
              category: s.category,
              unit_price: s.unitPrice,
              quantity: s.quantity,
              sold_by: s.soldBy || '',
              source: s.source,
              created_at: s.timestamp,
            };
          }),
        );
      }
      await supabase.from('shop_cash_days').upsert({
        shop_id: shopId,
        date_key: snap.currentDay.dateKey,
        opening_cash: snap.currentDay.openingCash,
        counted_cash: snap.currentDay.countedCash,
        bill_counts: snap.currentDay.billCounts,
        expenses: snap.currentDay.expenses,
        checked_summary_keys: snap.currentDay.checkedSummaryKeys,
        note: snap.currentDay.note,
        updated_at: new Date().toISOString(),
      });
      if (snap.history.length > 0) {
        await supabase.from('shop_closed_days').upsert(
          snap.history.slice(0, 15).map((rec) => ({
            id: rec.id,
            shop_id: shopId,
            date_key: rec.dateKey,
            closed_at: rec.closedAt,
            closed_by: rec.sellerName,
            record: rec,
          })),
        );
      }
      markShopDirty(shopId, false);
      await pullFromCloud();
    } catch {
      setSyncStatus('offline');
    }
  }, [shopId, pullFromCloud]);

  // Chargement initial + abonnement Realtime + reprise connexion + réparation date + sauvegarde quotidienne
  useEffect(() => {
    if (!supabase || !shopId) return;

    if (repairedShopRef.current !== shopId && navigator.onLine) {
      repairedShopRef.current = shopId;
      void Promise.resolve(supabase.rpc('repair_misdated_sales', { p_shop_id: shopId })).catch(
        () => {},
      );
    }

    const lastBackupKey = `zolo_boutik_last_backup_day_${shopId}`;
    const todayKey = getTodayKey();
    if (localStorage.getItem(lastBackupKey) !== todayKey && navigator.onLine) {
      localStorage.setItem(lastBackupKey, todayKey);
      triggerAutoBackup('daily_auto');
    }

    // Si des ventes ont été saisies hors-ligne avant fermeture, on les pousse AVANT de lire le cloud !
    if (isShopDirty(shopId)) {
      flushOfflineChanges();
    } else {
      pullFromCloud();
    }

    const channel = supabase
      .channel(`zolo-shop-${shopId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_products', filter: `shop_id=eq.${shopId}` },
        () => pullFromCloud(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_sales', filter: `shop_id=eq.${shopId}` },
        () => pullFromCloud(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_cash_days', filter: `shop_id=eq.${shopId}` },
        () => pullFromCloud(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_closed_days', filter: `shop_id=eq.${shopId}` },
        () => pullFromCloud(),
      )
      .subscribe();

    const onOnline = () => {
      flushOfflineChanges();
    };
    const onOffline = () => {
      setSyncStatus('offline');
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      supabase?.removeChannel(channel);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [shopId, pullFromCloud, flushOfflineChanges, triggerAutoBackup]);

  // Mise à jour automatique de la date (heure d'Haïti) à minuit ou au retour sur l'application
  useEffect(() => {
    const syncTodayDate = () => {
      const todayKey = getTodayKey();
      const currentKey = dataRef.current.currentDay.dateKey;
      if (currentKey === todayKey) {
        if (manualDateKeyRef.current && manualDateKeyRef.current !== todayKey) {
          manualDateKeyRef.current = null;
        }
        return;
      }
      if (manualDateKeyRef.current === currentKey) return;

      const prevDay = dataRef.current.currentDay;
      if (prevDay.sales.length > 0) {
        try {
          localStorage.setItem(
            `zolo_boutik_unclosed_${shopId ?? 'local'}_${prevDay.dateKey}`,
            JSON.stringify(prevDay),
          );
        } catch {
          // ignore
        }
      }

      setData((prev) => ({
        ...prev,
        currentDay: createFreshDay(todayKey, prev.currentDay.openingCash),
      }));
      if (supabase && shopId && navigator.onLine) {
        void pullFromCloud(todayKey);
      }
    };

    syncTodayDate();
    const timer = window.setInterval(syncTodayDate, 30000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncTodayDate();
    };
    window.addEventListener('focus', syncTodayDate);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncTodayDate);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [shopId, pullFromCloud]);

  const vibrate = useCallback((ms = 15) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignorer
      }
    }
  }, []);

  const addProductSale = useCallback(
    (
      product: Product,
      quantity = 1,
      source: SaleEntry['source'] = 'tap',
      overridePrice?: number,
    ): SaleEntry | null => {
      if (!guardWrite()) return null;
      const nowIso = new Date().toISOString();
      const saleDateKey = getTodayKey();
      const entry: SaleEntry = {
        id: generateId('sale'),
        productId: product.id,
        productName: product.name,
        category: product.category,
        unitPrice: overridePrice !== undefined && overridePrice > 0 ? overridePrice : product.price,
        quantity: Math.max(1, quantity),
        timestamp: nowIso,
        source,
        soldBy: activeSeller,
      };
      vibrate(14);
      setData((prev) => {
        const sameDay = prev.currentDay.dateKey === saleDateKey;
        return {
          ...prev,
          currentDay: sameDay
            ? {
                ...prev.currentDay,
                sales: [entry, ...prev.currentDay.sales],
              }
            : {
                ...createFreshDay(saleDateKey, prev.currentDay.openingCash),
                sales: [entry],
              },
        };
      });
      upsertSaleCloud(entry, saleDateKey);
      return entry;
    },
    [guardWrite, vibrate, activeSeller, upsertSaleCloud],
  );

  const addCustomSale = useCallback(
    (params: {
      name: string;
      unitPrice: number;
      quantity: number;
      category: CategoryId;
      saveToCatalog: boolean;
      openingStock?: number | null;
    }): SaleEntry | null => {
      if (!guardWrite()) return null;
      const cleanName = params.name.trim();
      const qty = Math.max(1, params.quantity);
      const price = Math.max(0, params.unitPrice);
      const newProductId = params.saveToCatalog ? generateId('prod') : null;

      const entry: SaleEntry = {
        id: generateId('sale'),
        productId: newProductId,
        productName: cleanName,
        category: params.category,
        unitPrice: price,
        quantity: qty,
        timestamp: new Date().toISOString(),
        source: 'custom',
        soldBy: activeSeller,
      };

      const newProduct: Product | null =
        params.saveToCatalog && newProductId
          ? {
              id: newProductId,
              name: cleanName,
              aliases: [],
              category: params.category,
              price,
              openingStock: params.openingStock !== undefined ? params.openingStock : null,
              restockedToday: 0,
              lowStockThreshold: 0,
              createdAt: new Date().toISOString(),
            }
          : null;

      vibrate(18);
      const saleDateKey = getTodayKey();
      setData((prev) => {
        const sameDay = prev.currentDay.dateKey === saleDateKey;
        return {
          ...prev,
          products: newProduct ? [...prev.products, newProduct] : prev.products,
          currentDay: sameDay
            ? {
                ...prev.currentDay,
                sales: [entry, ...prev.currentDay.sales],
              }
            : {
                ...createFreshDay(saleDateKey, prev.currentDay.openingCash),
                sales: [entry],
              },
        };
      });

      if (newProduct) upsertProductCloud(newProduct);
      upsertSaleCloud(entry, saleDateKey);
      return entry;
    },
    [guardWrite, vibrate, activeSeller, upsertProductCloud, upsertSaleCloud],
  );

  const removeSale = useCallback(
    (saleId: string) => {
      if (!guardWrite()) return;
      setData((prev) => ({
        ...prev,
        currentDay: {
          ...prev.currentDay,
          sales: prev.currentDay.sales.filter((s) => s.id !== saleId),
        },
      }));
      if (supabase && shopId && !navigator.onLine) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
      } else if (supabase && shopId && navigator.onLine) {
        supabase
          .from('shop_sales')
          .delete()
          .eq('shop_id', shopId)
          .eq('id', saleId)
          .then();
      }
    },
    [guardWrite, shopId],
  );

  const updateSaleQuantity = useCallback(
    (saleId: string, quantity: number) => {
      if (!guardWrite()) return;
      const dateKey = dataRef.current.currentDay.dateKey;
      let updated: SaleEntry | null = null;
      setData((prev) => ({
        ...prev,
        currentDay: {
          ...prev.currentDay,
          sales:
            quantity <= 0
              ? prev.currentDay.sales.filter((s) => s.id !== saleId)
              : prev.currentDay.sales.map((s) => {
                  if (s.id !== saleId) return s;
                  updated = { ...s, quantity };
                  return updated;
                }),
        },
      }));

      if (supabase && shopId) {
        if (quantity <= 0) {
          supabase
            .from('shop_sales')
            .delete()
            .eq('shop_id', shopId)
            .eq('id', saleId)
            .then();
        } else if (updated) {
          upsertSaleCloud(updated, dateKey);
        }
      }
    },
    [guardWrite, shopId, upsertSaleCloud],
  );

  const updateCashDay = useCallback(
    (updater: (day: CurrentDayState) => CurrentDayState) => {
      if (!guardWrite()) return;
      setData((prev) => {
        const nextDay = updater(prev.currentDay);
        syncCashDayToCloud(nextDay);
        return { ...prev, currentDay: nextDay };
      });
    },
    [guardWrite, syncCashDayToCloud],
  );

  const setOpeningCash = useCallback(
    (amount: number) => {
      updateCashDay((day) => ({ ...day, openingCash: Math.max(0, amount) }));
    },
    [updateCashDay],
  );

  const setCountedCash = useCallback(
    (amount: number | null) => {
      updateCashDay((day) => ({
        ...day,
        countedCash: amount === null ? null : Math.max(0, amount),
      }));
    },
    [updateCashDay],
  );

  const updateBillCount = useCallback(
    (denom: BillDenomination, count: number) => {
      updateCashDay((day) => {
        const nextBills = {
          ...day.billCounts,
          [denom]: Math.max(0, Math.floor(count)),
        };
        return {
          ...day,
          billCounts: nextBills,
          countedCash: sumBillCounts(nextBills),
        };
      });
    },
    [updateCashDay],
  );

  const resetBillCounts = useCallback(() => {
    updateCashDay((day) => ({
      ...day,
      billCounts: createEmptyBillCounts(),
      countedCash: null,
    }));
  }, [updateCashDay]);

  const addExpense = useCallback(
    (label: string, amount: number) => {
      if (!label.trim() || amount <= 0) return;
      updateCashDay((day) => ({
        ...day,
        expenses: [
          {
            id: generateId('exp'),
            label: label.trim(),
            amount,
            timestamp: new Date().toISOString(),
          },
          ...day.expenses,
        ],
      }));
    },
    [updateCashDay],
  );

  const removeExpense = useCallback(
    (expenseId: string) => {
      updateCashDay((day) => ({
        ...day,
        expenses: day.expenses.filter((e) => e.id !== expenseId),
      }));
    },
    [updateCashDay],
  );

  const toggleCheckedSummaryKey = useCallback(
    (key: string) => {
      updateCashDay((day) => {
        const exists = day.checkedSummaryKeys.includes(key);
        return {
          ...day,
          checkedSummaryKeys: exists
            ? day.checkedSummaryKeys.filter((k) => k !== key)
            : [...day.checkedSummaryKeys, key],
        };
      });
    },
    [updateCashDay],
  );

  const setDayNote = useCallback(
    (note: string) => {
      updateCashDay((day) => ({ ...day, note }));
    },
    [updateCashDay],
  );

  const setDateKey = useCallback(
    (dateKey: string) => {
      manualDateKeyRef.current = dateKey === getTodayKey() ? null : dateKey;
      setData((prev) => ({
        ...prev,
        currentDay: { ...prev.currentDay, dateKey },
      }));
      if (supabase && shopId) {
        pullFromCloud(dateKey);
      }
    },
    [shopId, pullFromCloud],
  );

  const addProduct = useCallback(
    (input: {
      name: string;
      aliases: string[];
      category: CategoryId;
      price: number;
      openingStock: number | null;
      lowStockThreshold: number;
    }) => {
      if (!guardWrite()) return null;
      const prod: Product = {
        id: generateId('prod'),
        name: input.name.trim(),
        aliases: input.aliases.map((a) => a.trim()).filter(Boolean),
        category: input.category,
        price: Math.max(0, input.price),
        openingStock: input.openingStock,
        restockedToday: 0,
        lowStockThreshold: Math.max(0, input.lowStockThreshold),
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        products: [...prev.products, prod],
      }));
      upsertProductCloud(prod);
      return prod;
    },
    [guardWrite, upsertProductCloud],
  );

  const updateProduct = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          Product,
          'name' | 'aliases' | 'category' | 'price' | 'openingStock' | 'lowStockThreshold'
        >
      >,
    ) => {
      if (!guardWrite()) return;
      let updated: Product | null = null;
      setData((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          updated = { ...p, ...patch };
          return updated;
        }),
      }));
      if (updated) upsertProductCloud(updated);
    },
    [upsertProductCloud],
  );

  const restockProduct = useCallback(
    (id: string, addedQty: number) => {
      if (!guardWrite() || addedQty === 0) return;
      let updated: Product | null = null;
      setData((prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          if (p.id !== id) return p;
          updated =
            p.openingStock === null
              ? { ...p, openingStock: Math.max(0, addedQty), restockedToday: 0 }
              : { ...p, restockedToday: p.restockedToday + addedQty };
          return updated;
        }),
      }));
      if (updated) upsertProductCloud(updated);
    },
    [upsertProductCloud],
  );

  const deleteProduct = useCallback(
    (id: string) => {
      if (!guardWrite()) return;
      setData((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== id),
      }));
      if (supabase && shopId && !navigator.onLine) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
      } else if (supabase && shopId && navigator.onLine) {
        supabase
          .from('shop_products')
          .delete()
          .eq('shop_id', shopId)
          .eq('id', id)
          .then();
      }
    },
    [shopId],
  );

  const clearCatalog = useCallback(() => {
    if (!guardWrite()) return;
    triggerAutoBackup('before_clear_catalog');
    setData((prev) => ({ ...prev, products: [] }));
    if (supabase && shopId && navigator.onLine) {
      supabase.from('shop_products').delete().eq('shop_id', shopId).then();
    }
  }, [guardWrite, shopId, triggerAutoBackup]);

  const closeCurrentDay = useCallback(
    (carryOverStock = true): ClosedDayRecord | null => {
      if (!guardWrite()) return null;
      triggerAutoBackup('before_close_day');
      const prev = dataRef.current;
      const summaryRows = computeProductSummary(prev.currentDay.sales, prev.products);
      const totals = computeDayTotals(prev.currentDay, summaryRows);
      const soldByProduct = computeSoldByProductId(prev.currentDay.sales);

      const record: ClosedDayRecord = {
        id: generateId('day'),
        dateKey: prev.currentDay.dateKey,
        closedAt: new Date().toISOString(),
        shopName: prev.settings.shopName,
        sellerName: activeSeller || prev.settings.sellerName,
        totalSales: totals.totalSales,
        totalItems: totals.totalItems,
        distinctProducts: totals.distinctProducts,
        openingCash: prev.currentDay.openingCash,
        totalExpenses: totals.totalExpenses,
        expectedCash: totals.expectedCash,
        countedCash: prev.currentDay.countedCash,
        cashDifference: totals.cashDifference,
        summaryRows,
        expenses: prev.currentDay.expenses,
        salesCount: prev.currentDay.sales.length,
        note: prev.currentDay.note,
      };

      const nextProducts = prev.products.map((p) => {
        if (!carryOverStock || p.openingStock === null) {
          return { ...p, restockedToday: 0 };
        }
        const sold = soldByProduct[p.id] || 0;
        const remaining = Math.max(0, p.openingStock + p.restockedToday - sold);
        return {
          ...p,
          openingStock: remaining,
          restockedToday: 0,
        };
      });

      const nextDay = createFreshDay(getTodayKey(), prev.currentDay.openingCash);
      const closedDateKey = prev.currentDay.dateKey;

      setData({
        ...prev,
        products: nextProducts,
        currentDay: nextDay,
        history: [record, ...prev.history],
      });

      if (supabase && shopId && !navigator.onLine) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
      } else if (supabase && shopId && navigator.onLine) {
        (async () => {
          setSyncStatus('syncing');
          await supabase.from('shop_closed_days').upsert({
            id: record.id,
            shop_id: shopId,
            date_key: record.dateKey,
            closed_at: record.closedAt,
            closed_by: record.sellerName,
            record,
          });
          if (nextProducts.length > 0) {
            await supabase.from('shop_products').upsert(
              nextProducts.map((p) => ({
                id: p.id,
                shop_id: shopId,
                name: p.name,
                aliases: p.aliases,
                category: p.category,
                price: p.price,
                opening_stock: p.openingStock,
                restocked_today: 0,
                low_stock_threshold: p.lowStockThreshold,
                created_at: p.createdAt,
              })),
            );
          }
          await supabase
            .from('shop_sales')
            .delete()
            .eq('shop_id', shopId)
            .eq('date_key', closedDateKey);
          await supabase.from('shop_cash_days').upsert({
            shop_id: shopId,
            date_key: nextDay.dateKey,
            opening_cash: nextDay.openingCash,
            counted_cash: null,
            bill_counts: nextDay.billCounts,
            expenses: [],
            checked_summary_keys: [],
            note: '',
            updated_at: new Date().toISOString(),
          });
          setSyncStatus('synced');
        })();
      }

      return record;
    },
    [shopId, activeSeller],
  );

  const clearCurrentDaySales = useCallback(() => {
    if (!guardWrite()) return;
    triggerAutoBackup('before_clear_sales');
    const dateKey = dataRef.current.currentDay.dateKey;
    setData((prev) => ({
      ...prev,
      currentDay: {
        ...prev.currentDay,
        sales: [],
        checkedSummaryKeys: [],
      },
    }));
    if (supabase && shopId && navigator.onLine) {
      supabase
        .from('shop_sales')
        .delete()
        .eq('shop_id', shopId)
        .eq('date_key', dateKey)
        .then();
    }
  }, [shopId]);

  const deleteHistoryRecord = useCallback(
    (id: string) => {
      if (!guardWrite()) return;
      triggerAutoBackup('before_delete_history');
      setData((prev) => ({
        ...prev,
        history: prev.history.filter((h) => h.id !== id),
      }));
      if (supabase && shopId && !navigator.onLine) {
        markShopDirty(shopId, true);
        setSyncStatus('offline');
      } else if (supabase && shopId && navigator.onLine) {
        supabase
          .from('shop_closed_days')
          .delete()
          .eq('shop_id', shopId)
          .eq('id', id)
          .then();
      }
    },
    [shopId],
  );

  const updateSettings = useCallback(
    (patch: Partial<ShopSettings>) => {
      if (!guardWrite()) return;
      setData((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [guardWrite],
  );

  const exportBackupJson = useCallback((): string => {
    return JSON.stringify(data, null, 2);
  }, [data]);

  const importBackupJson = useCallback(
    (rawText: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(rawText) as Partial<BoutikData>;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.products)) {
          return { ok: false, error: 'Fichier de sauvegarde invalide.' };
        }
        const base = createInitialData(activeShop, sellerName);
        setData({
          version: 1,
          settings: {
            ...base.settings,
            ...(parsed.settings || {}),
            currency: normalizeCurrency(parsed.settings?.currency || base.settings.currency),
          },
          products: parsed.products,
          currentDay: {
            ...createFreshDay(),
            ...(parsed.currentDay || {}),
            billCounts: {
              ...createEmptyBillCounts(),
              ...(parsed.currentDay?.billCounts || {}),
            },
            sales: Array.isArray(parsed.currentDay?.sales) ? parsed.currentDay.sales : [],
            expenses: Array.isArray(parsed.currentDay?.expenses)
              ? parsed.currentDay.expenses
              : [],
            checkedSummaryKeys: Array.isArray(parsed.currentDay?.checkedSummaryKeys)
              ? parsed.currentDay.checkedSummaryKeys
              : [],
          },
          history: Array.isArray(parsed.history) ? parsed.history : [],
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Impossible de lire le fichier JSON.' };
      }
    },
    [activeShop, sellerName],
  );

  return {
    data,
    syncStatus,
    activeSeller,
    addProductSale,
    addCustomSale,
    removeSale,
    updateSaleQuantity,
    setOpeningCash,
    setCountedCash,
    updateBillCount,
    resetBillCounts,
    addExpense,
    removeExpense,
    toggleCheckedSummaryKey,
    setDayNote,
    setDateKey,
    addProduct,
    updateProduct,
    restockProduct,
    deleteProduct,
    clearCatalog,
    closeCurrentDay,
    clearCurrentDaySales,
    deleteHistoryRecord,
    updateSettings,
    exportBackupJson,
    importBackupJson,
    pullFromCloud,
  };
}
