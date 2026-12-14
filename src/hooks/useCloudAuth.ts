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

    const { data, error } = await supabase
      .from('shop_members')
      .select('display_name, shop:shops(id, name, invite_code, currency)')
      .eq('user_id', currentUser.id);

    if (error || !data) return;

    const list: ShopInfo[] = [];
    for (const row of data as unknown as Array<{
      display_name: string;
      shop: { id: string; name: string; invite_code: string; currency: string } | null;
    }>) {
      if (row.shop) {
        list.push({
          id: row.shop.id,
          name: row.shop.name,
          inviteCode: row.shop.invite_code,
          currency: row.shop.currency || 'HTG',
        });
        if (row.display_name && !localStorage.getItem(DISPLAY_NAME_KEY)) {
          setDisplayName(row.display_name);
        }
      }
    }

    setShops(list);

    setActiveShopId((prev) => {
      if (prev && list.some((s) => s.id === prev)) return prev;
      const next = list[0]?.id ?? null;
      if (next) localStorage.setItem(ACTIVE_SHOP_KEY, next);
      else localStorage.removeItem(ACTIVE_SHOP_KEY);
      return next;
    });
  }, [setDisplayName]);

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

      const created: ShopInfo = {
        id: data.id,
        name: data.name,
        inviteCode: data.invite_code,
        currency: data.currency || 'HTG',
      };

      await loadShopsForUser(user);
      selectShop(created.id);
      await loadMembers(created.id);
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

      const joined: ShopInfo = {
        id: data.id,
        name: data.name,
        inviteCode: data.invite_code,
        currency: data.currency || 'HTG',
      };

      await loadShopsForUser(user);
      selectShop(joined.id);
      await loadMembers(joined.id);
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
