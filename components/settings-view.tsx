"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { usePreferences } from "@/components/preferences-provider";
import { Logo, VerifiedBadge } from "@/components/ui";
import { setPreference } from "@/lib/preferences";
import { errorText, getSupabase } from "@/lib/supabase";

const APP_VERSION = "0.1.1";
const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

const WHATS_NEW = [
  "Подписки и подписчики: кнопка «Подписаться» в профилях и счётчики «Читаемые» и «Подписчики».",
  "Вкладки в главной ленте: «Для вас» и «Подписки».",
  "Закреплённый пост в профиле со значком «Закреплено».",
  "Репосты и закладки под каждым постом.",
  "Раздел «Уведомления»: лайки, комментарии, репосты и новые подписчики.",
  "Обновлённый значок верификации и доработанный дизайн профиля.",
];

export function SettingsView() {
  return (
    <AppShell title="Настройки">
      <div className="divide-y divide-line">
        <AppearanceSection />
        <AccountSection />
        <FeedSection />
        <AboutSection />
        <LogoutSection />
      </div>
    </AppShell>
  );
}

function AppearanceSection() {
  const prefs = usePreferences();
  return (
    <SettingsSection title="Внешний вид" description="Выберите тему оформления приложения.">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <span className="text-[15px]">Тема</span>
        <div className="flex gap-1 rounded-full bg-surface-2 p-1">
          <ThemeChoice label="Чёрная" active={prefs.theme === "dark"} onClick={() => setPreference("theme", "dark")} />
          <ThemeChoice label="Белая" active={prefs.theme === "light"} onClick={() => setPreference("theme", "light")} />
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
      setPhoneError("Телефон выглядит неверно");
      return;
    }
    setPhoneBusy(true);
    try {
      const { error } = await supabase.from("profiles").update({ phone: value || null }).eq("id", user.id);
      if (error) throw error;
      await refreshProfile();
      setPhoneDraft(null);
      setPhoneMessage("Номер телефона сохранён");
    } catch (cause) {
      setPhoneError(errorText(cause));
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
      setPasswordError("Пароль — минимум 6 символов");
      return;
    }
    setPasswordBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setPasswordMessage("Пароль обновлён");
    } catch (cause) {
      setPasswordError(errorText(cause));
    } finally {
      setPasswordBusy(false);
    }
  }

  if (!configured) {
    return (
      <SettingsSection title="Аккаунт" description="Email, телефон и пароль.">
        <p className="px-4 py-4 text-sm text-muted">Подключите Supabase, чтобы управлять аккаунтом.</p>
      </SettingsSection>
    );
  }

  if (!user) {
    return (
      <SettingsSection title="Аккаунт" description="Email, телефон и пароль.">
        <div className="px-4 py-4">
          <p className="text-sm text-muted">Вы не вошли в аккаунт.</p>
          <Link href="/login" className="mt-3 inline-flex h-10 items-center rounded-full bg-accent px-5 text-[15px] font-bold text-white">
            Войти
          </Link>
        </div>
      </SettingsSection>
    );
  }

  return (
    <SettingsSection title="Аккаунт" description="Email, телефон и пароль.">
      <SettingRow label="Email" hint="Используется для входа">
        <span className="text-[15px] text-muted">{user.email}</span>
      </SettingRow>

      <div className="px-4 py-3">
        <label className="block text-sm text-muted" htmlFor="settings-phone">
          Номер телефона
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="settings-phone"
            value={phone}
            inputMode="tel"
            placeholder="Необязательно"
            onChange={(event) => setPhoneDraft(event.target.value)}
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
          />
          <button
            type="button"
            disabled={phoneBusy}
            onClick={() => void savePhone()}
            className="h-11 shrink-0 rounded-full bg-accent px-5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
          >
            {phoneBusy ? "…" : "Сохранить"}
          </button>
        </div>
        {phoneMessage ? <p className="mt-2 text-sm text-accent">{phoneMessage}</p> : null}
        {phoneError ? <p className="mt-2 text-sm text-danger">{phoneError}</p> : null}
      </div>

      <div className="px-4 py-3">
        <label className="block text-sm text-muted" htmlFor="settings-password">
          Новый пароль
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="settings-password"
            type="password"
            autoComplete="new-password"
            value={password}
            placeholder="Минимум 6 символов"
            onChange={(event) => setPassword(event.target.value)}
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-transparent px-3 text-foreground outline-none focus:border-accent"
          />
          <button
            type="button"
            disabled={passwordBusy}
            onClick={() => void savePassword()}
            className="h-11 shrink-0 rounded-full bg-accent px-5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
          >
            {passwordBusy ? "…" : "Сменить"}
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
  return (
    <SettingsSection title="Приватность и лента" description="Настройки отображения контента.">
      <ToggleRow
        label="Скрывать номер телефона от других"
        description="Не показывать номер телефона в профилях"
        checked={prefs.hidePhone}
        onChange={(value) => setPreference("hidePhone", value)}
      />
      <ToggleRow
        label="Автовоспроизведение видео"
        description="Запускать видео в ленте автоматически без звука"
        checked={prefs.autoplayVideo}
        onChange={(value) => setPreference("autoplayVideo", value)}
      />
    </SettingsSection>
  );
}

function AboutSection() {
  const { profile } = useAuth();
  const verified = profile?.is_verified ?? false;
  const status = verified ? "Подтверждённый создатель" : "Обычный аккаунт";

  return (
    <SettingsSection title="О приложении Flaro" description="Версия, статус и создатель.">
      <SettingRow label="Версия">
        <span className="text-[15px] text-muted">{APP_VERSION}</span>
      </SettingRow>
      <SettingRow label="Статус аккаунта">
        <span className="flex items-center gap-1.5 text-[15px] text-muted">
          {status}
          {verified ? <VerifiedBadge /> : null}
        </span>
      </SettingRow>
      <div className="px-4 py-3">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2">
            <SparkIcon />
            <h3 className="text-[15px] font-bold">Что нового в v{APP_VERSION}</h3>
          </div>
          <ul className="mt-3 space-y-2">
            {WHATS_NEW.map((item) => (
              <li key={item} className="flex gap-2 text-sm text-muted">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="px-4 py-3">
        <span className="block text-sm text-muted">Создатель</span>
        <div className="mt-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          <Logo withWord={false} size={44} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-bold">Flaro</span>
              <VerifiedBadge text="Создатель" size="lg" />
            </div>
            <p className="truncate text-sm text-muted">@flaro · официальный аккаунт приложения</p>
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}

function LogoutSection() {
  const { user, signOut } = useAuth();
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
      setError(errorText(cause));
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
        {busy ? "Выходим…" : "Выйти из аккаунта"}
      </button>
      {error ? <p className="mt-2 text-center text-sm text-danger">{error}</p> : null}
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
