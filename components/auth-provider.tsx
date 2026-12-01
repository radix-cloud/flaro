"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getAccounts,
  removeAccount,
  saveAccount,
  subscribeAccounts,
  type StoredAccount,
} from "@/lib/accounts";
import type { Profile } from "@/lib/types";

type AuthValue = {
  configured: boolean;
  loading: boolean;
  user: User | null;
  profile: Profile | null;
  /** Аккаунты, сохранённые на этом устройстве (для быстрого переключения). */
  accounts: StoredAccount[];
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Мгновенное переключение на сохранённый аккаунт по его id. */
  switchAccount: (id: string) => Promise<void>;
  /** Удаляет аккаунт из локального списка устройства. */
  removeStoredAccount: (id: string) => void;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [loading, setLoading] = useState(configured);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);

  // Загружаем сохранённые аккаунты и следим за изменениями (в т.ч. между вкладками).
  useEffect(() => {
    setAccounts(getAccounts());
    return subscribeAccounts(() => setAccounts(getAccounts()));
  }, []);

  const refreshProfile = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    setProfile((data as Profile | null) ?? null);
  }, [user]);

  useEffect(() => {
    if (!configured) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
      // Обновляем сохранённые токены, чтобы переключение аккаунтов оставалось рабочим.
      if (event === "TOKEN_REFRESHED" && session) {
        const existing = getAccounts().find((account) => account.id === session.user.id);
        if (existing) {
          setAccounts(
            saveAccount({
              ...existing,
              access_token: session.access_token,
              refresh_token: session.refresh_token,
            }),
          );
        }
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [configured]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    getSupabase()
      ?.from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setProfile((data as Profile | null) ?? null);
      });
    return () => {
      active = false;
    };
  }, [user]);

  // Сохраняем текущую сессию (профиль + токены) в список аккаунтов устройства.
  useEffect(() => {
    if (!user) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (!active || !session) return;
      setAccounts(
        saveAccount({
          id: user.id,
          username: profile?.username ?? user.email?.split("@")[0] ?? "",
          display_name: profile?.display_name ?? "",
          avatar_url: profile?.avatar_url ?? null,
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        }),
      );
    });
    return () => {
      active = false;
    };
  }, [user, profile]);

  /** Переключается на сохранённый аккаунт через setSession (без ввода пароля). */
  const switchAccount = useCallback(async (id: string) => {
    const supabase = getSupabase();
    if (!supabase) return;
    const account = getAccounts().find((item) => item.id === id);
    if (!account) return;
    const { error } = await supabase.auth.setSession({
      access_token: account.access_token,
      refresh_token: account.refresh_token,
    });
    if (error) throw error;
  }, []);

  const removeStoredAccount = useCallback((id: string) => {
    setAccounts(removeAccount(id));
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    const currentId = user?.id ?? null;
    // Локальный выход не трогает сессии других сохранённых аккаунтов.
    await supabase?.auth.signOut({ scope: "local" });
    if (currentId) removeAccount(currentId);
    // Если на устройстве остались аккаунты — переключаемся на следующий.
    const remaining = getAccounts();
    setAccounts(remaining);
    if (remaining.length > 0 && supabase) {
      const next = remaining[0];
      const { error } = await supabase.auth.setSession({
        access_token: next.access_token,
        refresh_token: next.refresh_token,
      });
      if (!error) return;
    }
    setUser(null);
    setProfile(null);
  }, [user]);

  const visibleProfile = user && profile?.id === user.id ? profile : null;

  const value = useMemo(
    () => ({
      configured,
      loading,
      user,
      profile: visibleProfile,
      accounts,
      refreshProfile,
      signOut,
      switchAccount,
      removeStoredAccount,
    }),
    [configured, loading, user, visibleProfile, accounts, refreshProfile, signOut, switchAccount, removeStoredAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth должен вызываться внутри AuthProvider");
  return value;
}

type RefreshValue = { version: number; bump: () => void };
const RefreshContext = createContext<RefreshValue>({ version: 0, bump: () => {} });

export function RefreshProvider({ children }: { children: React.ReactNode }) {
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((value) => value + 1), []);
  const value = useMemo(() => ({ version, bump }), [version, bump]);
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

export function useRefresh() {
  return useContext(RefreshContext);
}
