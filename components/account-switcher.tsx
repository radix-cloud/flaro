"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Avatar } from "@/components/ui";
import { errorText } from "@/lib/supabase";
import type { StoredAccount } from "@/lib/accounts";

/**
 * Компактный переключатель аккаунтов в стиле X:
 * список сохранённых аккаунтов (текущий — с галочкой), «Добавить ещё один аккаунт»
 * и выход из текущего аккаунта. Используется в сайдбаре (ПК) и в меню (мобильный).
 */
export function AccountSwitcher({ onDone }: { onDone?: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const { user, profile, accounts, switchAccount, removeStoredAccount, signOut } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleSwitch = async (account: StoredAccount) => {
    if (busyId) return;
    if (account.id === user?.id) {
      onDone?.();
      return;
    }
    setError("");
    setBusyId(account.id);
    try {
      await switchAccount(account.id);
      onDone?.();
      router.refresh();
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusyId(null);
    }
  };

  const handleLogout = async () => {
    if (busyId) return;
    setBusyId(user?.id ?? "logout");
    try {
      await signOut();
      onDone?.();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col">
      <p className="px-3 pb-1 pt-2 text-sm font-bold text-muted">{t("accounts.title")}</p>
      <ul className="flex flex-col">
        {accounts.map((account) => {
          const current = account.id === user?.id;
          const name = current && profile ? profile.display_name : account.display_name || account.username;
          const avatar = current && profile ? profile.avatar_url : account.avatar_url;
          const username = current && profile ? profile.username : account.username;
          return (
            <li key={account.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleSwitch(account)}
                disabled={busyId !== null}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-hover disabled:opacity-60"
              >
                <Avatar url={avatar} name={name} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{name}</span>
                  <span className="block truncate text-sm text-muted">@{username}</span>
                </span>
                {busyId === account.id ? (
                  <span className="shrink-0 text-xs text-muted">{t("accounts.switching")}</span>
                ) : current ? (
                  <CheckIcon />
                ) : null}
              </button>
              {!current ? (
                <button
                  type="button"
                  aria-label={t("accounts.remove")}
                  onClick={() => removeStoredAccount(account.id)}
                  className="shrink-0 rounded-full p-2 text-muted transition hover:bg-hover"
                >
                  <CloseIcon />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() => {
          onDone?.();
          router.push("/login");
        }}
        className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-left font-bold transition hover:bg-hover"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-zinc-800">
          <PlusIcon />
        </span>
        <span className="truncate">{t("accounts.add")}</span>
      </button>

      {error ? <p className="px-3 py-1 text-sm text-danger">{error}</p> : null}

      {user ? (
        <button
          type="button"
          onClick={handleLogout}
          disabled={busyId !== null}
          className="mt-1 rounded-xl px-3 py-3 text-left font-bold text-danger transition hover:bg-hover disabled:opacity-60"
        >
          {t("settings.logout")}
        </button>
      ) : null}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
