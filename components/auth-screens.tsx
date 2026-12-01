"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Logo, primaryButtonClass } from "@/components/ui";
import { LANGUAGES } from "@/lib/i18n";
import { errorText, getSupabase } from "@/lib/supabase";

const fieldClass =
  "h-12 w-full rounded-xl border border-line bg-transparent px-3 outline-none focus:border-accent";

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
        <input className={fieldClass} type="password" required autoComplete="current-password" placeholder={t("auth.password")} value={password} onChange={(event) => setPassword(event.target.value)} />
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
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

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
    if (phone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(phone.trim())) {
      setError(t("validation.phone"));
      return;
    }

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
        <input className={fieldClass} type="password" required autoComplete="new-password" placeholder={t("auth.password")} value={password} onChange={(event) => setPassword(event.target.value)} />
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {notice ? <p className="text-sm text-accent">{notice}</p> : null}
        <button className={`${primaryButtonClass} h-12 w-full`} disabled={busy}>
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
