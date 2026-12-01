"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { usePreferences } from "@/components/preferences-provider";
import { useI18n } from "@/components/i18n-provider";
import { Logo, VerifiedBadge } from "@/components/ui";
import { LANGUAGES, type TranslationKey } from "@/lib/i18n";
import { setPreference } from "@/lib/preferences";
import { errorText, getSupabase } from "@/lib/supabase";

const APP_VERSION = "0.1.5";
const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

/** Список нововведений блока «Что нового» — ключи словаря. */
const WHATS_NEW_KEYS: TranslationKey[] = [
  "settings.whatsNew.1",
  "settings.whatsNew.2",
  "settings.whatsNew.3",
  "settings.whatsNew.4",
  "settings.whatsNew.5",
  "settings.whatsNew.6",
  "settings.whatsNew.7",
  "settings.whatsNew.8",
  "settings.whatsNew.9",
];

export function SettingsView() {
  return (
    <AppShell title="settings.title">
      <div className="divide-y divide-line">
        <AppearanceSection />
        <LanguageSection />
        <AccountSection />
        <FeedSection />
        <PrivacySection />
        <AboutSection />
        <LogoutSection />
        <DeleteAccountSection />
      </div>
    </AppShell>
  );
}

function AppearanceSection() {
  const prefs = usePreferences();
  const { t } = useI18n();
  return (
    <SettingsSection title={t("settings.appearance.title")} description={t("settings.appearance.desc")}>
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <span className="text-[15px]">{t("settings.theme")}</span>
        <div className="flex gap-1 rounded-full bg-surface-2 p-1">
          <ThemeChoice
            label={t("settings.theme.dark")}
            active={prefs.theme === "dark"}
            onClick={() => setPreference("theme", "dark")}
          />
          <ThemeChoice
            label={t("settings.theme.light")}
            active={prefs.theme === "light"}
            onClick={() => setPreference("theme", "light")}
          />
        </div>
      </div>
    </SettingsSection>
  );
}

/** Компактный выпадающий список выбора языка интерфейса. */
function LanguageSection() {
  const { t, lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const current = LANGUAGES.find((item) => item.code === lang) ?? LANGUAGES[0];

  return (
    <SettingsSection title={t("settings.language.title")} description={t("settings.language.desc")}>
      <div className="px-4 py-2">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-left transition hover:bg-hover"
        >
          <span className="text-[15px] font-medium">{current.native}</span>
          <ChevronIcon open={open} />
        </button>

        {/* Список плавно раскрывается по нажатию и сворачивается после выбора */}
        <div
          className={`grid overflow-hidden transition-all duration-300 ease-out ${
            open ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0">
            <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {LANGUAGES.map((item) => {
                const active = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setLang(item.code);
                      setOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-hover"
                  >
                    <span className="text-[15px] font-medium">{item.native}</span>
                    {active ? <CheckIcon /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}

function ThemeChoice({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-8 rounded-full px-4 text-sm font-bold transition ${
        active ? "bg-accent text-white" : "text-muted hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

function AccountSection() {
  const { configured, user, profile, refreshProfile } = useAuth();
  const { t } = useI18n();
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const phone = phoneDraft ?? profile?.phone ?? "";

  async function savePhone() {
    setPhoneError("");
    setPhoneMessage("");
    const supabase = getSupabase();
    if (!supabase || !user) return;
    const value = phone.trim();
    if (value && !PHONE_PATTERN.test(value)) {
      setPhoneError(t("validation.phone"));
      return;
    }
    setPhoneBusy(true);
    try {
      const { error } = await supabase.from("profiles").update({ phone: value || null }).eq("id", user.id);
      if (error) throw error;
      await refreshProfile();
      setPhoneDraft(null);
      setPhoneMessage(t("settings.account.phoneSaved"));
    } catch (cause) {
      setPhoneError(errorText(cause, t));
    } finally {
      setPhoneBusy(false);
    }
  }

  async function savePassword() {
    setPasswordError("");
    setPasswordMessage("");
    const supabase = getSupabase();
    if (!supabase || !user) return;
    if (password.length < 6) {
      setPasswordError(t("validation.password"));
      return;
    }
    setPasswordBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setPasswordMessage(t("settings.account.passwordUpdated"));
    } catch (cause) {
      setPasswordError(errorText(cause, t));
    } finally {
      setPasswordBusy(false);
    }
  }

  if (!configured) {
    return (
      <SettingsSection title={t("settings.account.title")} description={t("settings.account.desc")}>
        <p className="px-4 py-4 text-sm text-muted">{t("settings.account.notConfigured")}</p>
      </SettingsSection>
    );
  }

  if (!user) {
    return (
      <SettingsSection title={t("settings.account.title")} description={t("settings.account.desc")}>
        <div className="px-4 py-4">
          <p className="text-sm text-muted">{t("settings.account.signedOut")}</p>
          <Link href="/login" className="mt-3 inline-flex h-10 items-center rounded-full bg-accent px-5 text-[15px] font-bold text-white">
            {t("common.login")}
          </Link>
        </div>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title={t("settings.account.title")} description={t("settings.account.desc")}>
      <SettingRow label={t("settings.account.email")} hint={t("settings.account.emailHint")}>
        <span className="text-[15px] text-muted">{user.email}</span>
      </SettingRow>

      <div className="px-4 py-3">
        <label className="block text-sm text-muted" htmlFor="settings-phone">
          {t("settings.account.phone")}
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="settings-phone"
            value={phone}
            inputMode="tel"
            placeholder={t("common.optional")}
            onChange={(event) => setPhoneDraft(event.target.value)}
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
          />
          <button
            type="button"
            disabled={phoneBusy}
            onClick={() => void savePhone()}
            className="h-11 shrink-0 rounded-full bg-accent px-5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
          >
            {phoneBusy ? "…" : t("settings.account.save")}
          </button>
        </div>
        {phoneMessage ? <p className="mt-2 text-sm text-accent">{phoneMessage}</p> : null}
        {phoneError ? <p className="mt-2 text-sm text-danger">{phoneError}</p> : null}
      </div>

      <div className="px-4 py-3">
        <label className="block text-sm text-muted" htmlFor="settings-password">
          {t("settings.account.newPassword")}
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="settings-password"
            type="password"
            autoComplete="new-password"
            value={password}
            placeholder={t("settings.account.passwordPlaceholder")}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
          />
          <button
            type="button"
            disabled={passwordBusy}
            onClick={() => void savePassword()}
            className="h-11 shrink-0 rounded-full bg-accent px-5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
          >
            {passwordBusy ? "…" : t("settings.account.change")}
          </button>
        </div>
        {passwordMessage ? <p className="mt-2 text-sm text-accent">{passwordMessage}</p> : null}
        {passwordError ? <p className="mt-2 text-sm text-danger">{passwordError}</p> : null}
      </div>
    </SettingsSection>
  );
}

function FeedSection() {
  const prefs = usePreferences();
  const { t } = useI18n();
  return (
    <SettingsSection title={t("settings.feed.title")} description={t("settings.feed.desc")}>
      <ToggleRow
        label={t("settings.feed.hidePhone")}
        description={t("settings.feed.hidePhoneDesc")}
        checked={prefs.hidePhone}
        onChange={(value) => setPreference("hidePhone", value)}
      />
      <ToggleRow
        label={t("settings.feed.autoplay")}
        description={t("settings.feed.autoplayDesc")}
        checked={prefs.autoplayVideo}
        onChange={(value) => setPreference("autoplayVideo", value)}
      />
    </SettingsSection>
  );
}

/** Переключатель «Закрытый аккаунт» (приватность профиля). */
function PrivacySection() {
  const { configured, user, profile, refreshProfile } = useAuth();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function toggle(value: boolean) {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { error: updateError } = await supabase.from("profiles").update({ is_private: value }).eq("id", user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      setMessage(t("settings.privacy.updated"));
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusy(false);
    }
  }

  if (!configured || !user) return null;

  return (
    <SettingsSection title={t("settings.privacy.title")} description={t("settings.privacy.desc")}>
      <ToggleRow
        label={t("settings.privacy.privateAccount")}
        description={t("settings.privacy.privateAccountDesc")}
        checked={profile?.is_private ?? false}
        onChange={(value) => void toggle(value)}
      />
      {message && !busy ? <p className="px-4 pb-2 text-sm text-accent">{message}</p> : null}
      {error ? <p className="px-4 pb-2 text-sm text-danger">{error}</p> : null}
    </SettingsSection>
  );
}

function AboutSection() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const verified = profile?.is_verified ?? false;
  const status = verified ? t("settings.about.statusVerified") : t("settings.about.statusRegular");

  return (
    <SettingsSection title={t("settings.about.title")} description={t("settings.about.desc")}>
      <SettingRow label={t("settings.about.version")}>
        <span className="text-[15px] text-muted">{APP_VERSION}</span>
      </SettingRow>
      <SettingRow label={t("settings.about.status")}>
        <span className="flex items-center gap-1.5 text-[15px] text-muted">
          {status}
          {verified ? <VerifiedBadge /> : null}
        </span>
      </SettingRow>
      <div className="px-4 py-3">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2">
            <SparkIcon />
            <h3 className="text-[15px] font-bold">{t("settings.about.whatsNew", { version: APP_VERSION })}</h3>
          </div>
          <ul className="mt-3 space-y-2">
            {WHATS_NEW_KEYS.map((key) => (
              <li key={key} className="flex gap-2 text-sm text-muted">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="px-4 py-3">
        <span className="block text-sm text-muted">{t("settings.about.creator")}</span>
        <div className="mt-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          <Logo withWord={false} size={44} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-bold">Flaro</span>
              <VerifiedBadge text={t("settings.about.creatorBadge")} size="lg" />
            </div>
            <p className="truncate text-sm text-muted">{t("settings.about.creatorHandle")}</p>
          </div>
        </div>
      </div>

      <div className="divide-y divide-line">
        <Link href="/privacy" className="flex items-center justify-between gap-4 px-4 py-3 transition hover:bg-hover">
          <span className="text-[15px]">{t("privacy.title")}</span>
          <ChevronRightIcon />
        </Link>
        <Link href="/terms" className="flex items-center justify-between gap-4 px-4 py-3 transition hover:bg-hover">
          <span className="text-[15px]">{t("terms.title")}</span>
          <ChevronRightIcon />
        </Link>
      </div>
    </SettingsSection>
  );
}

function LogoutSection() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await signOut();
      router.push("/login");
      router.refresh();
    } catch (cause) {
      setError(errorText(cause, t));
      setBusy(false);
    }
  }

  if (!user) return null;

  return (
    <section className="px-4 py-4">
      <button
        type="button"
        disabled={busy}
        onClick={() => void logout()}
        className="h-12 w-full rounded-full bg-danger text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-50"
      >
        {busy ? t("settings.loggingOut") : t("settings.logout")}
      </button>
      {error ? <p className="mt-2 text-center text-sm text-danger">{error}</p> : null}
    </section>
  );
}

/** Полное удаление аккаунта: модальное подтверждение и очистка данных. */
function DeleteAccountSection() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!user) return null;

  async function remove() {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    setBusy(true);
    setError("");
    try {
      // 1) Безопасный серверный роут — если задан SUPABASE_SERVICE_ROLE_KEY.
      let deletedOnServer = false;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (token) {
          const response = await fetch("/api/delete-account", {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
          });
          deletedOnServer = response.ok;
        }
      } catch {
        deletedOnServer = false;
      }
      // 2) Фолбэк: очистка данных профиля (каскадом удаляются посты, сообщения и т.д.).
      if (!deletedOnServer) {
        const { error: deleteError } = await supabase.from("profiles").delete().eq("id", user.id);
        if (deleteError) throw deleteError;
      }
      // 3) Удаляем сессию из localStorage и выходим из аккаунта.
      try {
        Object.keys(window.localStorage)
          .filter((key) => key.startsWith("sb-") && key.endsWith("-auth-token"))
          .forEach((key) => window.localStorage.removeItem(key));
      } catch {
        // localStorage может быть недоступен — не критично.
      }
      await signOut();
      router.push("/login");
      router.refresh();
    } catch (cause) {
      setError(errorText(cause, t));
      setBusy(false);
    }
  }

  return (
    <section className="px-4 py-4">
      <button
        type="button"
        onClick={() => {
          setError("");
          setWord("");
          setOpen(true);
        }}
        className="h-12 w-full rounded-full border border-danger text-[15px] font-bold text-danger transition hover:bg-danger/10"
      >
        {t("settings.delete.button")}
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
          onClick={() => {
            if (!busy) setOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-line bg-background p-5" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-lg font-extrabold">{t("settings.delete.confirmTitle")}</h3>
            <p className="mt-2 text-sm text-muted">{t("settings.delete.confirmBody")}</p>
            <input
              value={word}
              autoFocus
              onChange={(event) => setWord(event.target.value)}
              placeholder={t("settings.delete.placeholder")}
              className="mt-4 h-11 w-full rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-danger"
            />
            {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="h-11 flex-1 rounded-full border border-line text-sm font-bold transition hover:bg-hover disabled:opacity-40"
              >
                {t("settings.delete.cancel")}
              </button>
              <button
                type="button"
                disabled={busy || word.trim().toUpperCase() !== "DELETE"}
                onClick={() => void remove()}
                className="h-11 flex-1 rounded-full bg-danger text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
              >
                {busy ? t("settings.delete.deleting") : t("settings.delete.confirm")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="py-2">
      <div className="px-4 py-3">
        <h2 className="text-lg font-extrabold">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

function SettingRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="min-w-0">
        <span className="block text-[15px]">{label}</span>
        {hint ? <span className="block text-sm text-muted">{hint}</span> : null}
      </span>
      {children}
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="min-w-0">
        <span className="block text-[15px] font-medium">{label}</span>
        <span className="block text-sm text-muted">{description}</span>
      </span>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" className="shrink-0 text-accent">
      <path d="M12 2.5l1.9 5.3 5.3 1.9-5.3 1.9L12 17l-1.9-5.4L4.8 9.7l5.3-1.9L12 2.5Z" />
      <path d="M18.5 15l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4Z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" className="shrink-0 text-accent" aria-hidden>
      <path d="M5 12.5 10 17.5 19 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Стрелка выпадающего списка: поворачивается при раскрытии. */
function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 text-muted transition-transform duration-300 ${open ? "rotate-180" : ""}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** Стрелка вправо для навигационных строк. */
function ChevronRightIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="shrink-0 text-muted"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
        checked ? "bg-accent" : "bg-surface-2 ring-1 ring-line"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
          checked ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}
