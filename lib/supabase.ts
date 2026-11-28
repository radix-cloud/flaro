import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const PLACEHOLDER_URL = "https://your-project.supabase.co";
const PLACEHOLDER_KEY = "your-anon-key";

export function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !key) return false;
  if (url === PLACEHOLDER_URL || key === PLACEHOLDER_KEY) return false;
  return url.startsWith("https://") && key.length > 20;
}

let browserClient: SupabaseClient | null = null;

export function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (typeof window === "undefined") return null;
  if (!browserClient) {
    browserClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(),
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      },
    );
  }
  return browserClient;
}

export function errorText(error: unknown) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : "";
  if (!message) return "Что-то пошло не так";
  if (/duplicate key|profiles_username/i.test(message)) return "Этот никнейм уже занят";
  if (/Invalid login credentials/i.test(message)) return "Неверный email или пароль";
  if (/Database error saving new user/i.test(message)) {
    return "Не удалось создать профиль. Проверьте ник и что выполнен supabase/schema.sql";
  }
  if (/Email not confirmed/i.test(message)) return "Сначала подтвердите email — письмо уже отправлено";
  if (/row-level security|permission denied/i.test(message)) {
    return "Нет доступа. Выполните supabase/schema.sql в SQL Editor";
  }
  if (/bucket not found|Bucket not found/i.test(message)) {
    return "Бакет media не найден. Выполните supabase/schema.sql";
  }
  if (/payload too large|exceeded the maximum/i.test(message)) {
    return "Файл слишком большой";
  }
  return message;
}
