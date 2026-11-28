"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { Logo, primaryButtonClass } from "@/components/ui";
import { errorText, getSupabase } from "@/lib/supabase";

const fieldClass =
  "h-12 w-full rounded-xl border border-line bg-transparent px-3 outline-none focus:border-accent";

export function LoginScreen() {
  const { configured } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    if (!configured) {
      setError("Сначала вставьте ключи в .env.local и перезапустите сервер");
      return;
    }
    setBusy(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Supabase не настроен");
      const { error: signError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signError) throw signError;
      router.push("/");
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Войти в Flaro" subtitle="Лента, посты и профили — в одном тёмном окне.">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input className={fieldClass} type="email" required autoComplete="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
        <input className={fieldClass} type="password" required autoComplete="current-password" placeholder="Пароль" value={password} onChange={(event) => setPassword(event.target.value)} />
        {error ? <p className="text-sm text-rose-400">{error}</p> : null}
        <button className={`${primaryButtonClass} h-12 w-full`} disabled={busy}>
          {busy ? "Входим…" : "Войти"}
        </button>
      </form>
      <p className="mt-6 text-muted">
        Нет аккаунта?{" "}
        <Link href="/register" className="font-semibold text-accent">
          Зарегистрироваться
        </Link>
      </p>
    </AuthLayout>
  );
}

export function RegisterScreen() {
  const { configured } = useAuth();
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
      setError("Сначала вставьте ключи в .env.local и перезапустите сервер");
      return;
    }
    const nick = username.trim().toLowerCase();
    const name = displayName.trim();
    if (!/^[a-z0-9_]{3,20}$/.test(nick)) {
      setError("Ник: 3–20 символов, латиница, цифры и _");
      return;
    }
    if (name.length < 1 || name.length > 50) {
      setError("Имя должно быть от 1 до 50 символов");
      return;
    }
    if (password.length < 6) {
      setError("Пароль — минимум 6 символов");
      return;
    }
    if (phone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(phone.trim())) {
      setError("Телефон выглядит неверно");
      return;
    }

    setBusy(true);
    try {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Supabase не настроен");
      const { data: taken } = await supabase.from("profiles").select("id").eq("username", nick).maybeSingle();
      if (taken) {
        setError("Этот никнейм уже занят");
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
        setError("Этот email уже зарегистрирован");
        return;
      }
      if (!data.session) {
        setNotice("Аккаунт создан. Подтвердите email, затем войдите. Профиль сохранится автоматически.");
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
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Создать аккаунт" subtitle="Ник, имя и по желанию телефон сохраняются в профиле.">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <input className={fieldClass} required placeholder="Отображаемое имя" value={displayName} maxLength={50} onChange={(event) => setDisplayName(event.target.value)} />
        <input className={fieldClass} required placeholder="Никнейм" autoCapitalize="none" value={username} maxLength={20} onChange={(event) => setUsername(event.target.value)} />
        <input className={fieldClass} type="email" required autoComplete="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
        <input className={fieldClass} type="tel" placeholder="Телефон — необязательно" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <input className={fieldClass} type="password" required autoComplete="new-password" placeholder="Пароль" value={password} onChange={(event) => setPassword(event.target.value)} />
        {error ? <p className="text-sm text-rose-400">{error}</p> : null}
        {notice ? <p className="text-sm text-emerald-300">{notice}</p> : null}
        <button className={`${primaryButtonClass} h-12 w-full`} disabled={busy}>
          {busy ? "Создаём…" : "Зарегистрироваться"}
        </button>
      </form>
      <p className="mt-6 text-muted">
        Уже есть аккаунт?{" "}
        <Link href="/login" className="font-semibold text-accent">
          Войти
        </Link>
      </p>
    </AuthLayout>
  );
}

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-black px-4 py-10 text-foreground">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 inline-flex">
          <Logo />
        </Link>
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-2 mb-6 text-muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
