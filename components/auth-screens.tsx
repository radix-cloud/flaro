"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Logo, primaryButtonClass } from "@/components/ui";
import { ageFromDate, DateWheelPicker, type BirthDate } from "@/components/wheel-picker";
import { LANGUAGES } from "@/lib/i18n";
import { errorText, getSupabase } from "@/lib/supabase";

const fieldClass =
  "h-12 w-full rounded-xl border border-line bg-transparent px-3 outline-none focus:border-accent";

/** Поле пароля с минималистичной кнопкой-«глазиком» для показа/скрытия текста. */
function PasswordField({
  value,
  onChange,
  placeholder,
  autoComplete,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
}) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        className={`${fieldClass} pr-12`}
        type={visible ? "text" : "password"}
        required
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        onClick={() => setVisible((state) => !state)}
        aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}
        aria-pressed={visible}
        className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-full text-muted transition hover:text-foreground"
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <path d="M3 3l18 18" />
      <path d="M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a16.6 16.6 0 0 1-3.2 3.9M6.4 6.5A16.3 16.3 0 0 0 2.5 12S6 18 12 18a9.3 9.3 0 0 0 3.9-.8" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}

/** Детерминированное значение по умолчанию: пререндер не должен читать текущую дату. */
const FALLBACK_YEAR = 2000;
const INITIAL_BIRTH: BirthDate = { month: 1, day: 1, year: FALLBACK_YEAR };

export function LoginScreen() {
  const { configured } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    if (!configured) {
      setError(t("auth.errorNotConfigured"));
      return;
    }
    setBusy(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error(t("common.supabaseNotConfigured"));
      const { error: signError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signError) throw signError;
      router.push("/");
      router.refresh();
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={t("auth.login.title")} subtitle={t("auth.login.subtitle")}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input className={fieldClass} type="email" required autoComplete="email" placeholder={t("common.email")} value={email} onChange={(event) => setEmail(event.target.value)} />
        <PasswordField value={password} onChange={setPassword} placeholder={t("auth.password")} autoComplete="current-password" />
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <button className={`${primaryButtonClass} h-12 w-full`} disabled={busy}>
          {busy ? t("auth.login.busy") : t("common.login")}
        </button>
      </form>
      <p className="mt-6 text-muted">
        {t("auth.login.noAccount")}{" "}
        <Link href="/register" className="font-semibold text-accent">
          {t("auth.login.register")}
        </Link>
      </p>
    </AuthLayout>
  );
}

export function RegisterScreen() {
  const { configured } = useAuth();
  const { t, locale } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [birth, setBirth] = useState<BirthDate>(INITIAL_BIRTH);
  const [today, setToday] = useState<Date | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Текущая дата нужна для проверки 13+, но читать её во время рендера нельзя.
  // Заполняем после монтирования: SSR и первый рендер используют детерминированное значение.
  useEffect(() => {
    const now = new Date();
    startTransition(() => {
      setToday(now);
      setBirth({ month: now.getMonth() + 1, day: 1, year: now.getFullYear() - 20 });
    });
  }, []);

  const age = today ? ageFromDate(birth, today) : null;
  const ageOk = age !== null && age >= 13;

  async function submit() {
    setError("");
    setNotice("");
    if (!configured) {
      setError(t("auth.errorNotConfigured"));
      return;
    }
    const nick = username.trim().toLowerCase();
    const name = displayName.trim();
    if (!/^[a-z0-9_]{3,20}$/.test(nick)) {
      setError(t("validation.username"));
      return;
    }
    if (name.length < 1 || name.length > 50) {
      setError(t("validation.name"));
      return;
    }
    if (password.length < 6) {
      setError(t("validation.password"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("validation.passwordMismatch"));
      return;
    }
    if (phone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(phone.trim())) {
      setError(t("validation.phone"));
      return;
    }
    if (!ageOk) {
      setError(t("auth.register.ageError"));
      return;
    }
    if (!agreed) return;

    const birthDate = `${birth.year}-${String(birth.month).padStart(2, "0")}-${String(birth.day).padStart(2, "0")}`;

    setBusy(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error(t("common.supabaseNotConfigured"));
      const { data: taken } = await supabase.from("profiles").select("id").eq("username", nick).maybeSingle();
      if (taken) {
        setError(t("validation.usernameTaken"));
        setBusy(false);
        return;
      }
      const { data, error: signError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            username: nick,
            display_name: name,
            phone: phone.trim(),
            birth_date: birthDate,
          },
          emailRedirectTo: window.location.origin,
        },
      });
      if (signError) throw signError;
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        setError(t("auth.emailRegistered"));
        return;
      }
      if (!data.session) {
        setNotice(t("auth.register.notice"));
        return;
      }
      const { data: existing } = await supabase.from("profiles").select("id").eq("id", data.user!.id).maybeSingle();
      if (!existing) {
        const { error: profileError } = await supabase.from("profiles").insert({
          id: data.user!.id,
          username: nick,
          display_name: name,
          phone: phone.trim() || null,
        });
        if (profileError) throw profileError;
      }
      router.push("/");
      router.refresh();
    } catch (cause) {
      setError(errorText(cause, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={t("auth.register.title")} subtitle={t("auth.register.subtitle")}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input className={fieldClass} required placeholder={t("auth.register.name")} value={displayName} maxLength={50} onChange={(event) => setDisplayName(event.target.value)} />
        <input className={fieldClass} required placeholder={t("auth.register.username")} autoCapitalize="none" value={username} maxLength={20} onChange={(event) => setUsername(event.target.value)} />
        <input className={fieldClass} type="email" required autoComplete="email" placeholder={t("common.email")} value={email} onChange={(event) => setEmail(event.target.value)} />
        <input className={fieldClass} type="tel" placeholder={t("auth.register.phone")} value={phone} onChange={(event) => setPhone(event.target.value)} />
        <PasswordField value={password} onChange={setPassword} placeholder={t("auth.password")} autoComplete="new-password" />
        <PasswordField value={confirmPassword} onChange={setConfirmPassword} placeholder={t("auth.confirmPassword")} autoComplete="new-password" />
        {confirmPassword.length > 0 && password !== confirmPassword ? (
          <p className="text-sm text-danger">{t("validation.passwordMismatch")}</p>
        ) : null}

        <div className="pt-1">
          <span className="mb-2 block text-sm text-muted">{t("auth.register.birthdate")}</span>
          <DateWheelPicker
            value={birth}
            onChange={setBirth}
            locale={locale}
            currentYear={today ? today.getFullYear() : FALLBACK_YEAR}
            labels={{ month: t("auth.register.month"), day: t("auth.register.day"), year: t("auth.register.year") }}
          />
          {today && !ageOk ? (
            <p className="mt-2 text-sm text-danger">{t("auth.register.ageError")}</p>
          ) : (
            <p className="mt-2 text-xs text-muted">{t("auth.register.birthdateHint")}</p>
          )}
        </div>

        <ConsentCheckbox
          checked={agreed}
          onChange={setAgreed}
          prefix={t("auth.register.acceptPrefix")}
          and={t("auth.footer.and")}
          termsLabel={t("auth.register.termsLink")}
          privacyLabel={t("auth.register.privacyLink")}
        />

        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {notice ? <p className="text-sm text-accent">{notice}</p> : null}
        <button className={`${primaryButtonClass} h-12 w-full`} disabled={busy || !ageOk || !agreed || password !== confirmPassword}>
          {busy ? t("auth.register.busy") : t("auth.register.submit")}
        </button>
      </form>
      <p className="mt-6 text-muted">
        {t("auth.register.hasAccount")}{" "}
        <Link href="/login" className="font-semibold text-accent">
          {t("auth.register.login")}
        </Link>
      </p>
    </AuthLayout>
  );
}

/** Обязательный чекбокс согласия со ссылками на Условия и Политику. */
function ConsentCheckbox({
  checked,
  onChange,
  prefix,
  and,
  termsLabel,
  privacyLabel,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  prefix: string;
  and: string;
  termsLabel: string;
  privacyLabel: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 pt-1">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span className="mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border border-line transition peer-checked:border-contrast peer-checked:bg-contrast peer-focus-visible:ring-2 peer-focus-visible:ring-foreground">
        {checked ? (
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden className="text-contrast-ink">
            <path d="M5 12.5 10 17.5 19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
      </span>
      <span className="text-sm text-muted">
        {prefix}{" "}
        <Link href="/terms" className="font-semibold text-accent hover:underline">
          {termsLabel}
        </Link>{" "}
        {and}{" "}
        <Link href="/privacy" className="font-semibold text-accent hover:underline">
          {privacyLabel}
        </Link>
        .
      </span>
    </label>
  );
}

/** Компактный переключатель языка на экране входа и регистрации. */
function LanguageSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="flex gap-1 rounded-full border border-line p-1">
      {LANGUAGES.map((item) => {
        const active = item.code === lang;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => setLang(item.code)}
            aria-pressed={active}
            aria-label={item.native}
            title={item.native}
            className={`h-7 rounded-full px-3 text-xs font-bold uppercase tracking-wide transition ${
              active ? "bg-contrast text-contrast-ink" : "text-muted hover:text-foreground"
            }`}
          >
            {item.code}
          </button>
        );
      })}
    </div>
  );
}

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex">
            <Logo />
          </Link>
          <LanguageSwitch />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 mb-6 text-muted">{subtitle}</p>
        {children}
        <p className="mt-8 text-center text-sm text-muted">
          {t("auth.footer.prefix")}{" "}
          <Link href="/terms" className="font-semibold text-accent hover:underline">
            {t("terms.title")}
          </Link>{" "}
          {t("auth.footer.and")}{" "}
          <Link href="/privacy" className="font-semibold text-accent hover:underline">
            {t("privacy.title")}
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
