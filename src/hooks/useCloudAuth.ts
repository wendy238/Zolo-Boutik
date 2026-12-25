import { useCallback, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  CurrencyCode,
  PaymentTransaction,
  ShopInfo,
  ShopMemberInfo,
  ShopMemberRole,
  ShopNotification,
  ShopPlan,
  ShopStatus,
  SubscriptionAuditLog,
  SubscriptionPlan,
  SubscriptionStatus,
} from '../types';
import { normalizeCurrency } from '../utils/format';

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  { id: 'monthly', name: 'Abonnement mensuel', price_htg: 800, duration_days: 30, is_active: true, sort_order: 1 },
  { id: 'quarterly', name: 'Abonnement trimestriel', price_htg: 2100, duration_days: 90, is_active: true, sort_order: 2 },
  { id: 'annual', name: 'Abonnement annuel', price_htg: 7500, duration_days: 365, is_active: true, sort_order: 3 },
];

const ACTIVE_SHOP_KEY = 'zolo_boutik_active_shop_id';
const DISPLAY_NAME_KEY = 'zolo_boutik_display_name';
const CACHED_USER_KEY = 'zolo_boutik_cached_user_v1';
const CACHED_SHOPS_KEY = 'zolo_boutik_cached_shops_v1';
const CACHED_SAAS_ADMIN_KEY = 'zolo_boutik_is_saas_admin_v1';

const DEFAULT_SAAS_ADMINS = ['wendyfontain4@gmail.com'];

const ENV_SAAS_ADMINS = Array.from(
  new Set([
    ...DEFAULT_SAAS_ADMINS,
    ...String(import.meta.env.VITE_SAAS_ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  ]),
);

function getCachedMembersKey(shopId: string): string {
  return `zolo_boutik_cached_members_${shopId}`;
}

function readCachedMembers(shopId: string | null): ShopMemberInfo[] {
  if (!shopId) return [];
  try {
    const raw = localStorage.getItem(getCachedMembersKey(shopId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ShopMemberInfo[]) : [];
  } catch {
    return [];
  }
}

function saveCachedMembers(shopId: string | null, list: ShopMemberInfo[]) {
  if (!shopId) return;
  try {
    localStorage.setItem(getCachedMembersKey(shopId), JSON.stringify(list));
  } catch {
    // ignore quota error
  }
}

function normalizeRole(role?: string | null): ShopMemberRole {
  if (role === 'owner' || role === 'admin') return role;
  return 'member';
}

export interface AuthUserSummary {
  id: string;
  email: string;
}

function readCachedUser(): AuthUserSummary | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUserSummary;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

function readCachedShops(): ShopInfo[] {
  try {
    const raw = localStorage.getItem(CACHED_SHOPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ShopInfo[]) : [];
  } catch {
    return [];
  }
}

function saveCachedUser(u: AuthUserSummary | null) {
  if (u) localStorage.setItem(CACHED_USER_KEY, JSON.stringify(u));
  else localStorage.removeItem(CACHED_USER_KEY);
}

function saveCachedShops(list: ShopInfo[]) {
  localStorage.setItem(CACHED_SHOPS_KEY, JSON.stringify(list));
}

export function useCloudAuth() {
  const [user, setUser] = useState<AuthUserSummary | null>(() => readCachedUser());
  const [shops, setShops] = useState<ShopInfo[]>(() => readCachedShops());
  const [activeShopId, setActiveShopId] = useState<string | null>(() => {
    const saved = localStorage.getItem(ACTIVE_SHOP_KEY);
    if (saved) return saved;
    const cached = readCachedShops();
    return cached[0]?.id ?? null;
  });

  // Si on a déjà un utilisateur + boutique en cache local, on ouvre l'app INSTANTANÉMENT (0ms, même hors-ligne !)
  const [authLoading, setAuthLoading] = useState<boolean>(() => {
    if (!isSupabaseConfigured) return false;
    return !readCachedUser();
  });
  const [shopsLoading, setShopsLoading] = useState<boolean>(false);
  const [shopsError, setShopsError] = useState<string | null>(null);
  const [shopsResolvedForUserId, setShopsResolvedForUserId] = useState<string | null>(() => {
    const cachedUser = readCachedUser();
    const cachedShops = readCachedShops();
    return cachedUser && cachedShops.length > 0 ? cachedUser.id : null;
  });
  const inflightShopsRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const [members, setMembers] = useState<ShopMemberInfo[]>(() =>
    readCachedMembers(
      localStorage.getItem(ACTIVE_SHOP_KEY) || readCachedShops()[0]?.id || null,
    ),
  );
  const [displayName, setDisplayNameState] = useState<string>(
    () => localStorage.getItem(DISPLAY_NAME_KEY) || '',
  );
  const [isSaasAdmin, setIsSaasAdmin] = useState<boolean>(
    () => localStorage.getItem(CACHED_SAAS_ADMIN_KEY) === '1',
  );
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.hash.includes('type=recovery') ||
      window.location.search.includes('type=recovery')
    );
  });
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_SUBSCRIPTION_PLANS);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<SubscriptionAuditLog[]>([]);
  const [notifications, setNotifications] = useState<ShopNotification[]>([]);

  const checkSaasAdmin = useCallback(async (currentUser: AuthUserSummary | null) => {
    if (!currentUser) {
      setIsSaasAdmin(false);
      localStorage.removeItem(CACHED_SAAS_ADMIN_KEY);
      return;
    }
    const envMatch = ENV_SAAS_ADMINS.includes(currentUser.email.trim().toLowerCase());
    if (!supabase || !navigator.onLine) {
      if (envMatch) setIsSaasAdmin(true);
      return;
    }
    try {
      const { data, error } = await supabase.rpc('is_saas_admin');
      if (!error && typeof data === 'boolean') {
        const flag = data || envMatch;
        setIsSaasAdmin(flag);
        if (flag) localStorage.setItem(CACHED_SAAS_ADMIN_KEY, '1');
        else localStorage.removeItem(CACHED_SAAS_ADMIN_KEY);
      } else if (envMatch) {
        setIsSaasAdmin(true);
      }
    } catch {
      if (envMatch) setIsSaasAdmin(true);
    }
  }, []);

  const setDisplayName = useCallback((name: string) => {
    setDisplayNameState(name);
    localStorage.setItem(DISPLAY_NAME_KEY, name);
  }, []);

  const persistShops = useCallback((list: ShopInfo[]) => {
    setShops(list);
    saveCachedShops(list);
    setActiveShopId((prev) => {
      if (prev && list.some((s) => s.id === prev)) return prev;
      const next = list[0]?.id ?? null;
      if (next) localStorage.setItem(ACTIVE_SHOP_KEY, next);
      else localStorage.removeItem(ACTIVE_SHOP_KEY);
      return next;
    });
  }, []);

  const loadShopsForUser = useCallback(
    async (currentUser: AuthUserSummary | null) => {
      if (!supabase || !currentUser) return;
      if (!navigator.onLine) {
        setShopsResolvedForUserId(currentUser.id);
        return; // En mode hors-ligne, garder le cache local intact !
      }

      // Dédupliquer les appels simultanés (signIn + onAuthStateChange)
      if (inflightShopsRef.current?.userId === currentUser.id) {
        return inflightShopsRef.current.promise;
      }

      setShopsLoading(true);
      setShopsError(null);
      const run = (async () => {
        let loadedOk = false;
        let lastErrorMsg: string | null = null;
        try {
          const timeoutPromise = new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Délai dépassé')), 15000),
          );

          const fetchShops = async () => {
            let rows: Record<string, unknown>[] | null = null;

            // Exécuter en parallèle (1 seul aller-retour réseau au lieu de 4-5 séquentiels)
            const [rpcRes, fullRes, basicRes, memRes] = await Promise.all([
              supabase!.rpc('get_my_shops'),
              supabase!
                .from('shops')
                .select(
                  'id, name, invite_code, currency, created_by, plan, status, subscription_status, current_plan_id, trial_started_at, trial_ends_at, subscription_starts_at, subscription_expires_at',
                )
                .order('created_at', { ascending: true }),
              supabase!
                .from('shops')
                .select('id, name, invite_code, currency, created_by')
                .order('created_at', { ascending: true }),
              supabase!
                .from('shop_members')
                .select('shop_id')
                .eq('user_id', currentUser.id),
            ]);

            if (!rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length > 0) {
              rows = rpcRes.data as Record<string, unknown>[];
              loadedOk = true;
            } else if (!fullRes.error && fullRes.data && fullRes.data.length > 0) {
              rows = fullRes.data as Record<string, unknown>[];
              loadedOk = true;
            } else if (!basicRes.error && basicRes.data && basicRes.data.length > 0) {
              rows = basicRes.data as Record<string, unknown>[];
              loadedOk = true;
            } else if (!memRes.error && memRes.data && memRes.data.length > 0) {
              const shopIds = memRes.data.map((m) => m.shop_id);
              const byIdsRes = await supabase!
                .from('shops')
                .select('id, name, invite_code, currency, created_by')
                .in('id', shopIds);
              if (!byIdsRes.error && byIdsRes.data) {
                rows = byIdsRes.data as Record<string, unknown>[];
                loadedOk = true;
              } else if (byIdsRes.error) {
                lastErrorMsg = byIdsRes.error.message;
              }
            } else if (!rpcRes.error || !fullRes.error || !basicRes.error || !memRes.error) {
              // Au moins une requête a réussi et retourne 0 boutique : nouveau compte sans boutique
              rows = [];
              loadedOk = true;
            } else {
              lastErrorMsg =
                basicRes.error?.message ||
                memRes.error?.message ||
                fullRes.error?.message ||
                rpcRes.error?.message ||
                null;
            }

            return rows;
          };

          const rows = await Promise.race([fetchShops(), timeoutPromise]);

          if (rows !== null) {
            const list: ShopInfo[] = rows.map((row) => ({
              id: String(row.id),
              name: String(row.name),
              inviteCode: String(row.invite_code ?? ''),
              currency: normalizeCurrency((row.currency as string | undefined) || '$HT'),
              phone: typeof row.phone === 'string' ? row.phone : undefined,
              address: typeof row.address === 'string' ? row.address : undefined,
              shopType: typeof row.shop_type === 'string' ? row.shop_type : undefined,
              createdBy: (row.created_by as string | null) ?? null,
              plan: ((row.plan as ShopPlan) || 'free'),
              status: ((row.status as ShopStatus) || 'active'),
              subscriptionStatus:
                (row.subscription_status as SubscriptionStatus | undefined) || 'trial',
              currentPlanId: (row.current_plan_id as string | null) ?? null,
              trialStartedAt: (row.trial_started_at as string | null) ?? null,
              trialEndsAt: (row.trial_ends_at as string | null) ?? null,
              subscriptionStartsAt: (row.subscription_starts_at as string | null) ?? null,
              subscriptionExpiresAt: (row.subscription_expires_at as string | null) ?? null,
            }));

            persistShops(list);
          } else {
            setShopsError(
              lastErrorMsg
                ? `Impossible de charger ta boutique (${lastErrorMsg}).`
                : 'Impossible de charger ta boutique. Vérifie ta connexion internet.',
            );
          }
        } catch (err) {
          setShopsError(
            err instanceof Error
              ? `Impossible de charger ta boutique (${err.message}).`
              : 'Impossible de charger ta boutique. Vérifie ta connexion internet.',
          );
        } finally {
          if (loadedOk) {
            setShopsResolvedForUserId(currentUser.id);
            setShopsError(null);
          }
          setShopsLoading(false);
          if (inflightShopsRef.current?.userId === currentUser.id) {
            inflightShopsRef.current = null;
          }
        }
      })();

      inflightShopsRef.current = { userId: currentUser.id, promise: run };
      return run;
    },
    [persistShops],
  );

  const loadMembers = useCallback(async (shopId: string | null) => {
    if (!shopId) {
      setMembers([]);
      return;
    }
    const cached = readCachedMembers(shopId);
    if (cached.length > 0) {
      setMembers(cached);
    }
    if (!supabase || !navigator.onLine) return;
    const { data, error } = await supabase
      .from('shop_members')
      .select('user_id, display_name, role, joined_at')
      .eq('shop_id', shopId)
      .order('joined_at', { ascending: true });

    if (!error && data) {
      const next: ShopMemberInfo[] = data.map((m) => ({
        userId: m.user_id,
        displayName: m.display_name,
        role: normalizeRole(m.role),
        joinedAt: m.joined_at,
      }));
      setMembers(next);
      saveCachedMembers(shopId, next);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    const sessionTimeout = window.setTimeout(() => {
      if (mounted) setAuthLoading(false);
    }, 5000);

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!mounted) return;
        if (session?.user) {
          const summary: AuthUserSummary = {
            id: session.user.id,
            email: session.user.email || '',
          };
          setUser(summary);
          saveCachedUser(summary);

          const metaName =
            (session.user.user_metadata?.display_name as string | undefined) || '';
          if (metaName && !localStorage.getItem(DISPLAY_NAME_KEY)) {
            setDisplayName(metaName);
          }

          void loadShopsForUser(summary);
          void checkSaasAdmin(summary);
        } else if (navigator.onLine && !readCachedUser()) {
          // Aucune session active ni en cache
          setUser(null);
          setIsSaasAdmin(false);
        }
      })
      .catch(() => {
        // Hors-ligne : on garde le cache local sans déconnecter l'utilisateur
      })
      .finally(() => {
        window.clearTimeout(sessionTimeout);
        if (mounted) setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      }

      if (event === 'SIGNED_OUT') {
        setUser(null);
        setShops([]);
        setActiveShopId(null);
        setMembers([]);
        setIsSaasAdmin(false);
        setShopsError(null);
        setShopsLoading(false);
        setShopsResolvedForUserId(null);
        inflightShopsRef.current = null;
        saveCachedUser(null);
        localStorage.removeItem(CACHED_SAAS_ADMIN_KEY);
        localStorage.removeItem(CACHED_SHOPS_KEY);
        localStorage.removeItem(ACTIVE_SHOP_KEY);
        return;
      }

      if (session?.user) {
        const summary: AuthUserSummary = {
          id: session.user.id,
          email: session.user.email || '',
        };
        setUser(summary);
        saveCachedUser(summary);
        // Ne jamais faire de requêtes Supabase (await) dans onAuthStateChange
        // pour éviter le deadlock du verrou GoTrueClient v2 ; on délègue au useEffect ci-dessous.
        setTimeout(() => {
          if (mounted) {
            void loadShopsForUser(summary);
            void checkSaasAdmin(summary);
          }
        }, 0);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadShopsForUser, setDisplayName, checkSaasAdmin]);

  useEffect(() => {
    loadMembers(activeShopId);
  }, [activeShopId, loadMembers]);

  const loadSubscriptionContext = useCallback(
    async (shopId: string | null) => {
      if (!supabase || !navigator.onLine) return;
      try {
        const plansRes = await supabase
          .from('subscription_plans')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true });
        if (!plansRes.error && plansRes.data && plansRes.data.length > 0) {
          setPlans(
            plansRes.data.map((p) => ({
              id: p.id,
              name: p.name,
              price_htg: Number(p.price_htg),
              duration_days: Number(p.duration_days),
              is_active: Boolean(p.is_active),
              sort_order: Number(p.sort_order),
            })),
          );
        }

        if (!shopId) {
          setTransactions([]);
          setAuditLogs([]);
          setNotifications([]);
          return;
        }

        // Synchroniser automatiquement expiration + rappels J-3 côté serveur
        const syncRes = await supabase.rpc('sync_shop_subscription_state', {
          p_shop_id: shopId,
        });
        if (!syncRes.error && syncRes.data) {
          const updated = syncRes.data as Record<string, unknown>;
          setShops((prev) => {
            const next = prev.map((s) =>
              s.id === shopId
                ? {
                    ...s,
                    subscriptionStatus:
                      (updated.subscription_status as SubscriptionStatus) || s.subscriptionStatus,
                    currentPlanId: (updated.current_plan_id as string | null) ?? s.currentPlanId,
                    trialStartedAt: (updated.trial_started_at as string | null) ?? s.trialStartedAt,
                    trialEndsAt: (updated.trial_ends_at as string | null) ?? s.trialEndsAt,
                    subscriptionStartsAt:
                      (updated.subscription_starts_at as string | null) ?? s.subscriptionStartsAt,
                    subscriptionExpiresAt:
                      (updated.subscription_expires_at as string | null) ?? s.subscriptionExpiresAt,
                  }
                : s,
            );
            saveCachedShops(next);
            return next;
          });
        }

        const [txRes, auditRes, notifRes] = await Promise.all([
          supabase
            .from('payment_transactions')
            .select('*')
            .eq('shop_id', shopId)
            .order('created_at', { ascending: false })
            .limit(30),
          supabase
            .from('subscription_audit_logs')
            .select('*')
            .eq('shop_id', shopId)
            .order('created_at', { ascending: false })
            .limit(30),
          supabase
            .from('shop_notifications')
            .select('*')
            .eq('shop_id', shopId)
            .order('created_at', { ascending: false })
            .limit(30),
        ]);

        if (!txRes.error && txRes.data) {
          setTransactions(txRes.data as PaymentTransaction[]);
        }
        if (!auditRes.error && auditRes.data) {
          setAuditLogs(auditRes.data as SubscriptionAuditLog[]);
        }
        if (!notifRes.error && notifRes.data) {
          setNotifications(notifRes.data as ShopNotification[]);
        }
      } catch {
        // Ignorer si les tables abonnement ne sont pas encore créées dans Supabase
      }
    },
    [],
  );

  useEffect(() => {
    loadSubscriptionContext(activeShopId);
  }, [activeShopId, loadSubscriptionContext]);

  const markNotificationRead = useCallback(async (notifId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, is_read: true } : n)),
    );
    if (supabase && navigator.onLine) {
      await supabase
        .from('shop_notifications')
        .update({ is_read: true })
        .eq('id', notifId);
    }
  }, []);

  const activeShop = shops.find((s) => s.id === activeShopId) ?? shops[0] ?? null;

  const selectShop = useCallback((shopId: string) => {
    setActiveShopId(shopId);
    localStorage.setItem(ACTIVE_SHOP_KEY, shopId);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) return { error: 'Supabase non configuré.' };
      const cleanEmail = email.trim().toLowerCase();
      const lockStorageKey = `zolo_boutik_login_lock_${cleanEmail}`;

      // 1. Vérifier le verrouillage local (anti brute-force hors-ligne / immédiat)
      try {
        const rawLock = localStorage.getItem(lockStorageKey);
        if (rawLock) {
          const parsed = JSON.parse(rawLock) as { count?: number; lockedUntil?: number };
          if (parsed.lockedUntil && parsed.lockedUntil > Date.now()) {
            const waitSec = Math.max(1, Math.ceil((parsed.lockedUntil - Date.now()) / 1000));
            return {
              error: `Trop de tentatives de connexion. Réessaie dans ${waitSec} secondes.`,
            };
          }
        }
      } catch {
        // ignore
      }

      // 2. Vérifier le verrouillage côté serveur (Supabase)
      if (navigator.onLine) {
        try {
          const { data: rl } = await supabase.rpc('check_and_record_login_attempt', {
            p_email: cleanEmail,
            p_action: 'check',
          });
          if (rl && rl.allowed === false) {
            const waitSec = Number(rl.retry_after_seconds) || 60;
            return {
              error: `Trop de tentatives de connexion. Réessaie dans ${waitSec} secondes.`,
            };
          }
        } catch {
          // ignore if RPC not yet deployed
        }
      }

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setShopsLoading(false);
          // Enregistrer l'échec localement + côté serveur
          let localWaitSec = 0;
          try {
            const rawLock = localStorage.getItem(lockStorageKey);
            const prev = rawLock ? (JSON.parse(rawLock) as { count?: number; updatedAt?: number }) : {};
            const expired = !prev.updatedAt || Date.now() - prev.updatedAt > 30 * 60 * 1000;
            const nextCount = expired ? 1 : (prev.count || 0) + 1;
            const lockMs =
              nextCount >= 10
                ? 15 * 60 * 1000
                : nextCount >= 8
                  ? 5 * 60 * 1000
                  : nextCount >= 5
                    ? 60 * 1000
                    : 0;
            const lockedUntil = lockMs > 0 ? Date.now() + lockMs : 0;
            if (lockMs > 0) localWaitSec = Math.ceil(lockMs / 1000);
            localStorage.setItem(
              lockStorageKey,
              JSON.stringify({ count: nextCount, lockedUntil, updatedAt: Date.now() }),
            );
          } catch {
            // ignore
          }
          if (navigator.onLine) {
            try {
              const { data: rlFail } = await supabase.rpc('check_and_record_login_attempt', {
                p_email: cleanEmail,
                p_action: 'fail',
              });
              if (rlFail && rlFail.allowed === false && Number(rlFail.retry_after_seconds) > 0) {
                localWaitSec = Number(rlFail.retry_after_seconds);
              }
            } catch {
              // ignore
            }
          }
          if (localWaitSec > 0) {
            return {
              error: `Identifiants incorrects. Trop de tentatives : réessaie dans ${localWaitSec} secondes.`,
            };
          }
          return { error: error.message };
        }

        localStorage.removeItem(lockStorageKey);
        if (navigator.onLine) {
          void Promise.resolve(
            supabase.rpc('check_and_record_login_attempt', {
              p_email: cleanEmail,
              p_action: 'success',
            }),
          ).catch(() => {});
        }

        if (data.user) {
          const summary: AuthUserSummary = {
            id: data.user.id,
            email: data.user.email || email.trim(),
          };
          const metaName =
            (data.user.user_metadata?.display_name as string | undefined) || '';
          if (metaName) setDisplayName(metaName);
          setUser(summary);
          saveCachedUser(summary);
          void checkSaasAdmin(summary);
          await loadShopsForUser(summary);
        }
        return { error: null };
      } catch {
        setShopsLoading(false);
        return { error: 'Impossible de se connecter. Vérifie ta connexion internet.' };
      }
    },
    [loadShopsForUser, setDisplayName, checkSaasAdmin],
  );

  const signUp = useCallback(
    async (email: string, password: string, name: string) => {
      if (!supabase) return { error: 'Supabase non configuré.' };
      const cleanName = name.trim();
      if (cleanName) setDisplayName(cleanName);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
          data: { display_name: cleanName },
        },
      });
      if (error) return { error: error.message };
      const needsEmailConfirm = Boolean(data.user && !data.session);
      if (data.user && data.session) {
        const summary: AuthUserSummary = {
          id: data.user.id,
          email: data.user.email || email.trim(),
        };
        setUser(summary);
        saveCachedUser(summary);
        await Promise.all([loadShopsForUser(summary), checkSaasAdmin(summary)]);
      }
      return { error: null, needsEmailConfirm };
    },
    [loadShopsForUser, setDisplayName, checkSaasAdmin],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    if (!supabase) return { error: 'Supabase non configuré.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/` : undefined,
    });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!supabase) return { error: 'Supabase non configuré.' };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    setPasswordRecoveryMode(false);
    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    // Nettoyer d'abord l'état local pour déconnexion immédiate même hors-ligne
    setUser(null);
    setShops([]);
    setActiveShopId(null);
    setMembers([]);
    setIsSaasAdmin(false);
    setShopsError(null);
    setShopsResolvedForUserId(null);
    inflightShopsRef.current = null;
    saveCachedUser(null);
    localStorage.removeItem(CACHED_SAAS_ADMIN_KEY);
    localStorage.removeItem(CACHED_SHOPS_KEY);
    localStorage.removeItem(ACTIVE_SHOP_KEY);

    if (supabase && navigator.onLine) {
      await supabase.auth.signOut().catch(() => {});
    }
  }, []);

  const createShop = useCallback(
    async (shopName: string, memberName: string) => {
      if (!supabase || !user) return { shop: null, error: 'Non connecté.' };
      if (shops.length > 0) {
        return {
          shop: null,
          error:
            'Ce compte est déjà rattaché à une boutique. Un compte ne peut appartenir qu’à une seule boutique.',
        };
      }
      const cleanMember =
        memberName.trim() || displayName || user.email?.split('@')[0] || 'Membre';
      setDisplayName(cleanMember);

      const { data, error } = await supabase.rpc('create_shop', {
        p_name: shopName.trim(),
        p_display_name: cleanMember,
      });

      if (error || !data) {
        return { shop: null, error: error?.message || 'Impossible de créer la boutique.' };
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.id) {
        return { shop: null, error: 'Réponse invalide lors de la création.' };
      }

      const created: ShopInfo = {
        id: row.id,
        name: row.name,
        inviteCode: row.invite_code,
        currency: normalizeCurrency(row.currency || '$HT'),
        createdBy: row.created_by ?? user.id,
      };

      setShops((prev) => {
        const next = prev.some((s) => s.id === created.id) ? prev : [...prev, created];
        saveCachedShops(next);
        return next;
      });
      selectShop(created.id);
      loadShopsForUser(user);
      loadMembers(created.id);
      return { shop: created, error: null };
    },
    [user, shops.length, displayName, setDisplayName, loadShopsForUser, selectShop, loadMembers],
  );

  const joinShop = useCallback(
    async (inviteCode: string, memberName: string) => {
      if (!supabase || !user) return { shop: null, error: 'Non connecté.' };
      if (shops.length > 0) {
        return {
          shop: null,
          error:
            'Ce compte est déjà rattaché à une boutique. Un compte ne peut appartenir qu’à une seule boutique.',
        };
      }
      const cleanMember =
        memberName.trim() || displayName || user.email?.split('@')[0] || 'Membre';
      setDisplayName(cleanMember);

      const { data, error } = await supabase.rpc('join_shop_by_code', {
        p_invite_code: inviteCode.trim().toUpperCase(),
        p_display_name: cleanMember,
      });

      if (error || !data) {
        return {
          shop: null,
          error: error?.message || 'Code boutique introuvable.',
        };
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.id) {
        return { shop: null, error: 'Réponse invalide pour ce code boutique.' };
      }

      const joined: ShopInfo = {
        id: row.id,
        name: row.name,
        inviteCode: row.created_by && user.id && row.created_by === user.id ? String(row.invite_code || '') : '',
        currency: normalizeCurrency(row.currency || '$HT'),
        createdBy: row.created_by ?? null,
      };

      setShops((prev) => {
        const next = prev.some((s) => s.id === joined.id) ? prev : [...prev, joined];
        saveCachedShops(next);
        return next;
      });
      selectShop(joined.id);
      loadShopsForUser(user);
      loadMembers(joined.id);
      return { shop: joined, error: null };
    },
    [user, shops.length, displayName, setDisplayName, loadShopsForUser, selectShop, loadMembers],
  );

  const updateShopName = useCallback(
    async (shopId: string, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      const targetShop = shops.find((s) => s.id === shopId);
      const isShopOwner =
        Boolean(targetShop?.createdBy && user?.id && targetShop.createdBy === user.id) ||
        (activeShop?.id === shopId && members.some((m) => m.userId === user?.id && m.role === 'owner'));
      if (!isShopOwner) return;
      setShops((prev) => {
        const next = prev.map((s) => (s.id === shopId ? { ...s, name: clean } : s));
        saveCachedShops(next);
        return next;
      });
      if (supabase && navigator.onLine) {
        await supabase.from('shops').update({ name: clean }).eq('id', shopId);
      }
    },
    [shops, user?.id, activeShop?.id, members],
  );

  const updateShopCurrency = useCallback(
    async (shopId: string, currency: CurrencyCode) => {
      const targetShop = shops.find((s) => s.id === shopId);
      const isShopOwner =
        Boolean(targetShop?.createdBy && user?.id && targetShop.createdBy === user.id) ||
        (activeShop?.id === shopId && members.some((m) => m.userId === user?.id && m.role === 'owner'));
      if (!isShopOwner) return;
      const normalized = normalizeCurrency(currency);
      setShops((prev) => {
        const next = prev.map((s) =>
          s.id === shopId ? { ...s, currency: normalized } : s,
        );
        saveCachedShops(next);
        return next;
      });
      if (supabase && navigator.onLine) {
        await supabase.from('shops').update({ currency: normalized }).eq('id', shopId);
      }
    },
    [shops, user?.id, activeShop?.id, members],
  );

  const updateShopDetails = useCallback(
    async (
      shopId: string,
      details: { name?: string; phone?: string; address?: string; shopType?: string; displayName?: string },
    ): Promise<{ error: string | null }> => {
      const targetShop = shops.find((s) => s.id === shopId);
      const isShopOwner =
        Boolean(targetShop?.createdBy && user?.id && targetShop.createdBy === user.id) ||
        (activeShop?.id === shopId && members.some((m) => m.userId === user?.id && m.role === 'owner'));
      if (!isShopOwner) {
        return { error: 'Action réservée au propriétaire.' };
      }

      const patch: Record<string, string> = {};
      if (details.name !== undefined && details.name.trim()) patch.name = details.name.trim();
      if (details.phone !== undefined) patch.phone = details.phone.trim();
      if (details.address !== undefined) patch.address = details.address.trim();
      if (details.shopType !== undefined) patch.shop_type = details.shopType.trim();

      setShops((prev) => {
        const next = prev.map((s) =>
          s.id === shopId
            ? {
                ...s,
                name: patch.name ?? s.name,
                phone: patch.phone ?? s.phone,
                address: patch.address ?? s.address,
                shopType: patch.shop_type ?? s.shopType,
              }
            : s,
        );
        saveCachedShops(next);
        return next;
      });

      if (supabase && navigator.onLine) {
        if (Object.keys(patch).length > 0) {
          const { error } = await supabase.from('shops').update(patch).eq('id', shopId);
          if (error) return { error: error.message };
        }
        if (details.displayName !== undefined && details.displayName.trim() && user?.id) {
          await supabase
            .from('shop_members')
            .update({ display_name: details.displayName.trim() })
            .eq('shop_id', shopId)
            .eq('user_id', user.id);
        }
      }
      return { error: null };
    },
    [shops, user?.id, activeShop?.id, members],
  );

  const updateMemberRole = useCallback(
    async (
      shopId: string,
      targetUserId: string,
      role: ShopMemberRole,
    ): Promise<{ error: string | null }> => {
      if (!supabase || !navigator.onLine) {
        return { error: 'Connexion internet requise pour modifier les rôles.' };
      }
      const { error } = await supabase
        .from('shop_members')
        .update({ role })
        .eq('shop_id', shopId)
        .eq('user_id', targetUserId);
      if (error) {
        return { error: error.message };
      }
      setMembers((prev) => {
        const next = prev.map((m) => (m.userId === targetUserId ? { ...m, role } : m));
        saveCachedMembers(shopId, next);
        return next;
      });
      return { error: null };
    },
    [],
  );

  const removeMember = useCallback(
    async (shopId: string, targetUserId: string): Promise<{ error: string | null }> => {
      if (!supabase || !navigator.onLine) {
        return { error: 'Connexion internet requise pour retirer un membre.' };
      }
      const { error } = await supabase
        .from('shop_members')
        .delete()
        .eq('shop_id', shopId)
        .eq('user_id', targetUserId);
      if (error) {
        return { error: error.message };
      }
      setMembers((prev) => {
        const next = prev.filter((m) => m.userId !== targetUserId);
        saveCachedMembers(shopId, next);
        return next;
      });
      return { error: null };
    },
    [],
  );

  const regenerateInviteCode = useCallback(
    async (shopId: string): Promise<{ code: string | null; error: string | null }> => {
      if (!supabase || !navigator.onLine) {
        return { code: null, error: 'Connexion internet requise pour changer le code.' };
      }
      const { data, error } = await supabase.rpc('regenerate_shop_invite_code', {
        p_shop_id: shopId,
      });
      if (error || !data) {
        return {
          code: null,
          error:
            error?.message ||
            'Impossible de régénérer le code (vérifie que supabase/schema.sql est à jour).',
        };
      }
      const newCode = String(data);
      setShops((prev) => {
        const next = prev.map((s) => (s.id === shopId ? { ...s, inviteCode: newCode } : s));
        saveCachedShops(next);
        return next;
      });
      return { code: newCode, error: null };
    },
    [],
  );

  const currentMember = user ? members.find((m) => m.userId === user.id) ?? null : null;
  const currentUserRole: ShopMemberRole =
    currentMember?.role ??
    (activeShop?.createdBy && user?.id && activeShop.createdBy === user.id ? 'owner' : 'member');
  const isOwner =
    currentUserRole === 'owner' ||
    Boolean(activeShop?.createdBy && user?.id && activeShop.createdBy === user.id);
  const isAdmin =
    isOwner ||
    currentUserRole === 'admin';

  // Calcul précis du statut d'abonnement / essai 7 jours et du mode lecture seule
  const subscriptionInfo = (() => {
    if (!activeShop) {
      return {
        effectiveStatus: 'trial' as SubscriptionStatus,
        isReadOnly: false,
        daysRemaining: 7,
        startsAt: null as string | null,
        expiresAt: null as string | null,
        planName: 'Essai gratuit (7 jours)',
      };
    }
    if (activeShop.status === 'suspended') {
      return {
        effectiveStatus: 'suspended' as SubscriptionStatus,
        isReadOnly: true,
        daysRemaining: 0,
        startsAt: activeShop.subscriptionStartsAt ?? activeShop.trialStartedAt ?? null,
        expiresAt: activeShop.subscriptionExpiresAt ?? activeShop.trialEndsAt ?? null,
        planName: 'Suspendu',
      };
    }

    const nowMs = Date.now();
    const rawStatus = activeShop.subscriptionStatus || 'trial';

    if (rawStatus === 'active' && activeShop.subscriptionExpiresAt) {
      const expMs = new Date(activeShop.subscriptionExpiresAt).getTime();
      const diffDays = Math.max(0, Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24)));
      const expired = expMs <= nowMs;
      const planObj = plans.find((p) => p.id === activeShop.currentPlanId);
      return {
        effectiveStatus: (expired ? 'expired' : 'active') as SubscriptionStatus,
        isReadOnly: expired,
        daysRemaining: diffDays,
        startsAt: activeShop.subscriptionStartsAt ?? null,
        expiresAt: activeShop.subscriptionExpiresAt,
        planName: planObj?.name || 'Abonnement actif',
      };
    }

    if (rawStatus === 'trial' && activeShop.trialEndsAt) {
      const expMs = new Date(activeShop.trialEndsAt).getTime();
      const diffDays = Math.max(0, Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24)));
      const expired = expMs <= nowMs;
      return {
        effectiveStatus: (expired ? 'expired' : 'trial') as SubscriptionStatus,
        isReadOnly: expired,
        daysRemaining: diffDays,
        startsAt: activeShop.trialStartedAt ?? null,
        expiresAt: activeShop.trialEndsAt,
        planName: 'Essai gratuit (7 jours)',
      };
    }

    if (rawStatus === 'expired') {
      return {
        effectiveStatus: 'expired' as SubscriptionStatus,
        isReadOnly: true,
        daysRemaining: 0,
        startsAt: activeShop.subscriptionStartsAt ?? activeShop.trialStartedAt ?? null,
        expiresAt: activeShop.subscriptionExpiresAt ?? activeShop.trialEndsAt ?? null,
        planName:
          plans.find((p) => p.id === activeShop.currentPlanId)?.name || 'Essai gratuit terminé',
      };
    }

    return {
      effectiveStatus: 'trial' as SubscriptionStatus,
      isReadOnly: false,
      daysRemaining: 7,
      startsAt: activeShop.trialStartedAt ?? null,
      expiresAt: activeShop.trialEndsAt ?? null,
      planName: 'Essai gratuit (7 jours)',
    };
  })();

  const shopsResolved = Boolean(user && shopsResolvedForUserId === user.id);

  return {
    isSupabaseConfigured,
    user,
    authLoading,
    shopsLoading,
    shopsError,
    shopsResolved,
    shops,
    activeShop,
    members,
    currentUserRole,
    isOwner,
    isAdmin,
    isSaasAdmin,
    plans,
    transactions,
    auditLogs,
    notifications,
    subscriptionInfo,
    markNotificationRead,
    refreshSubscription: () => loadSubscriptionContext(activeShop?.id ?? null),
    displayName,
    setDisplayName,
    selectShop,
    signIn,
    signUp,
    signOut,
    passwordRecoveryMode,
    requestPasswordReset,
    updatePassword,
    cancelPasswordRecovery: () => setPasswordRecoveryMode(false),
    createShop,
    joinShop,
    updateShopName,
    updateShopCurrency,
    updateShopDetails,
    updateMemberRole,
    removeMember,
    regenerateInviteCode,
    refreshMembers: () => loadMembers(activeShop?.id ?? null),
    refreshShops: () => loadShopsForUser(user),
  };
}
