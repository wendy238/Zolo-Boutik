import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ShopInfo, ShopMemberInfo } from '../types';

const ACTIVE_SHOP_KEY = 'zolo_boutik_active_shop_id';
const DISPLAY_NAME_KEY = 'zolo_boutik_display_name';
const CACHED_USER_KEY = 'zolo_boutik_cached_user_v1';
const CACHED_SHOPS_KEY = 'zolo_boutik_cached_shops_v1';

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
  const [members, setMembers] = useState<ShopMemberInfo[]>([]);
  const [displayName, setDisplayNameState] = useState<string>(
    () => localStorage.getItem(DISPLAY_NAME_KEY) || '',
  );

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
      if (!navigator.onLine) return; // En mode hors-ligne, garder le cache local intact !

      setShopsLoading(true);
      try {
        const { data, error } = await supabase
          .from('shops')
          .select('id, name, invite_code, currency')
          .order('created_at', { ascending: true });

        if (error || !data) {
          console.error('Erreur chargement boutiques:', error);
          return;
        }

        const list: ShopInfo[] = data.map((row) => ({
          id: row.id,
          name: row.name,
          inviteCode: row.invite_code,
          currency: row.currency || 'HTG',
        }));

        persistShops(list);
      } finally {
        setShopsLoading(false);
      }
    },
    [persistShops],
  );

  const loadMembers = useCallback(async (shopId: string | null) => {
    if (!supabase || !shopId || !navigator.onLine) return;
    const { data, error } = await supabase
      .from('shop_members')
      .select('user_id, display_name, role')
      .eq('shop_id', shopId)
      .order('joined_at', { ascending: true });

    if (!error && data) {
      setMembers(
        data.map((m) => ({
          userId: m.user_id,
          displayName: m.display_name,
          role: m.role,
        })),
      );
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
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

          await loadShopsForUser(summary);
        } else if (navigator.onLine && !readCachedUser()) {
          // Aucune session active ni en cache
          setUser(null);
        }
      })
      .catch(() => {
        // Hors-ligne : on garde le cache local sans déconnecter l'utilisateur
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
        setShops([]);
        setActiveShopId(null);
        setMembers([]);
        saveCachedUser(null);
        localStorage.removeItem(CACHED_SHOPS_KEY);
        localStorage.removeItem(ACTIVE_SHOP_KEY);
        return;
      }

      if (session?.user) {
        const summary: AuthUserSummary = {
          id: session.user.id,
          email: session.user.email || '',
        };
        if (readCachedShops().length === 0) {
          setShopsLoading(true);
        }
        setUser(summary);
        saveCachedUser(summary);
        await loadShopsForUser(summary);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadShopsForUser, setDisplayName]);

  useEffect(() => {
    loadMembers(activeShopId);
  }, [activeShopId, loadMembers]);

  const activeShop = shops.find((s) => s.id === activeShopId) ?? shops[0] ?? null;

  const selectShop = useCallback((shopId: string) => {
    setActiveShopId(shopId);
    localStorage.setItem(ACTIVE_SHOP_KEY, shopId);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) return { error: 'Supabase non configuré.' };
      setShopsLoading(true);
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setShopsLoading(false);
          return { error: error.message };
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
          // Charger les boutiques AVANT de rendre la main pour atterrir direct sur le tableau de bord !
          await loadShopsForUser(summary);
        }
        return { error: null };
      } catch {
        setShopsLoading(false);
        return { error: 'Impossible de se connecter. Vérifie ta connexion internet.' };
      }
    },
    [loadShopsForUser, setDisplayName],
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
        await loadShopsForUser(summary);
      }
      return { error: null, needsEmailConfirm };
    },
    [loadShopsForUser, setDisplayName],
  );

  const signOut = useCallback(async () => {
    // Nettoyer d'abord l'état local pour déconnexion immédiate même hors-ligne
    setUser(null);
    setShops([]);
    setActiveShopId(null);
    setMembers([]);
    saveCachedUser(null);
    localStorage.removeItem(CACHED_SHOPS_KEY);
    localStorage.removeItem(ACTIVE_SHOP_KEY);

    if (supabase && navigator.onLine) {
      await supabase.auth.signOut().catch(() => {});
    }
  }, []);

  const createShop = useCallback(
    async (shopName: string, memberName: string) => {
      if (!supabase || !user) return { shop: null, error: 'Non connecté.' };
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
        currency: row.currency || 'HTG',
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
    [user, displayName, setDisplayName, loadShopsForUser, selectShop, loadMembers],
  );

  const joinShop = useCallback(
    async (inviteCode: string, memberName: string) => {
      if (!supabase || !user) return { shop: null, error: 'Non connecté.' };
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
        inviteCode: row.invite_code,
        currency: row.currency || 'HTG',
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
    [user, displayName, setDisplayName, loadShopsForUser, selectShop, loadMembers],
  );

  const updateShopName = useCallback(
    async (shopId: string, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      setShops((prev) => {
        const next = prev.map((s) => (s.id === shopId ? { ...s, name: clean } : s));
        saveCachedShops(next);
        return next;
      });
      if (supabase && navigator.onLine) {
        await supabase.from('shops').update({ name: clean }).eq('id', shopId);
      }
    },
    [],
  );

  return {
    isSupabaseConfigured,
    user,
    authLoading,
    shopsLoading,
    shops,
    activeShop,
    members,
    displayName,
    setDisplayName,
    selectShop,
    signIn,
    signUp,
    signOut,
    createShop,
    joinShop,
    updateShopName,
    refreshShops: () => loadShopsForUser(user),
  };
}
