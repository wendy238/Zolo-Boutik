import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ShopInfo, ShopMemberInfo } from '../types';

const ACTIVE_SHOP_KEY = 'zolo_boutik_active_shop_id';
const DISPLAY_NAME_KEY = 'zolo_boutik_display_name';

export function useCloudAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [shops, setShops] = useState<ShopInfo[]>([]);
  const [activeShopId, setActiveShopId] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_SHOP_KEY),
  );
  const [members, setMembers] = useState<ShopMemberInfo[]>([]);
  const [displayName, setDisplayNameState] = useState<string>(
    () => localStorage.getItem(DISPLAY_NAME_KEY) || '',
  );

  const setDisplayName = useCallback((name: string) => {
    setDisplayNameState(name);
    localStorage.setItem(DISPLAY_NAME_KEY, name);
  }, []);

  const loadShopsForUser = useCallback(async (currentUser: User | null) => {
    if (!supabase || !currentUser) {
      setShops([]);
      setMembers([]);
      return;
    }

    // Grâce à la policy RLS sur public.shops (is_shop_member),
    // cette requête renvoie directement toutes les boutiques du membre sans jointure fragile.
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

    setShops(list);

    setActiveShopId((prev) => {
      if (prev && list.some((s) => s.id === prev)) return prev;
      const next = list[0]?.id ?? null;
      if (next) localStorage.setItem(ACTIVE_SHOP_KEY, next);
      else localStorage.removeItem(ACTIVE_SHOP_KEY);
      return next;
    });
  }, []);

  const loadMembers = useCallback(async (shopId: string | null) => {
    if (!supabase || !shopId) {
      setMembers([]);
      return;
    }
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
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      const u = session?.user ?? null;
      setUser(u);
      const metaName = (u?.user_metadata?.display_name as string | undefined) || '';
      if (metaName && !localStorage.getItem(DISPLAY_NAME_KEY)) {
        setDisplayName(metaName);
      }
      loadShopsForUser(u).finally(() => {
        if (mounted) setAuthLoading(false);
      });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setUser(u);
      loadShopsForUser(u);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadShopsForUser, setDisplayName]);

  useEffect(() => {
    loadMembers(activeShopId);
  }, [activeShopId, loadMembers]);

  const activeShop = shops.find((s) => s.id === activeShopId) ?? null;

  const selectShop = useCallback((shopId: string) => {
    setActiveShopId(shopId);
    localStorage.setItem(ACTIVE_SHOP_KEY, shopId);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return { error: 'Supabase non configuré.' };
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return { error: error.message };
    return { error: null };
  }, []);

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
      return { error: null, needsEmailConfirm };
    },
    [setDisplayName],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setShops([]);
    setActiveShopId(null);
    setMembers([]);
    localStorage.removeItem(ACTIVE_SHOP_KEY);
  }, []);

  const createShop = useCallback(
    async (shopName: string, memberName: string) => {
      if (!supabase || !user) return { shop: null, error: 'Non connecté.' };
      const cleanMember = memberName.trim() || displayName || user.email?.split('@')[0] || 'Membre';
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

      setShops((prev) =>
        prev.some((s) => s.id === created.id) ? prev : [...prev, created],
      );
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
      const cleanMember = memberName.trim() || displayName || user.email?.split('@')[0] || 'Membre';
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

      setShops((prev) =>
        prev.some((s) => s.id === joined.id) ? prev : [...prev, joined],
      );
      selectShop(joined.id);
      loadShopsForUser(user);
      loadMembers(joined.id);
      return { shop: joined, error: null };
    },
    [user, displayName, setDisplayName, loadShopsForUser, selectShop, loadMembers],
  );

  const updateShopName = useCallback(
    async (shopId: string, newName: string) => {
      if (!supabase || !newName.trim()) return;
      const { error } = await supabase
        .from('shops')
        .update({ name: newName.trim() })
        .eq('id', shopId);
      if (!error) {
        setShops((prev) =>
          prev.map((s) => (s.id === shopId ? { ...s, name: newName.trim() } : s)),
        );
      }
    },
    [],
  );

  return {
    isSupabaseConfigured,
    user,
    authLoading,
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
