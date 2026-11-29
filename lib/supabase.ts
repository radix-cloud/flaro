import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { TranslateFn } from "@/lib/i18n";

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

/**
 * Преобразует ошибку Supabase в понятный текст.
 * Если передана функция перевода `t`, известные случаи локализуются.
 */
export function errorText(error: unknown, t?: TranslateFn) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : "";
  const tr = (key: Parameters<TranslateFn>[0], fallback: string) => (t ? t(key) : fallback);
  if (!message) return tr("common.somethingWrong", "Something went wrong");
  if (/duplicate key|profiles_username/i.test(message)) {
    return tr("validation.usernameTaken", "This username is already taken");
  }
  if (/Invalid login credentials/i.test(message)) {
    return tr("error.invalidCredentials", "Wrong email or password");
  }
  if (/Database error saving new user/i.test(message)) {
    return tr(
      "error.profileCreateFailed",
      "Could not create the profile. Check the username and that supabase/schema.sql has been run",
    );
  }
  if (/Email not confirmed/i.test(message)) {
    return tr("error.emailNotConfirmed", "Confirm your email first — the message has already been sent");
  }
  if (/row-level security|permission denied/i.test(message)) {
    return tr("error.noAccess", "Access denied. Run supabase/schema.sql in the SQL Editor");
  }
  if (/bucket not found|Bucket not found/i.test(message)) {
    return tr("error.bucketMissing", "The media bucket was not found. Run supabase/schema.sql");
  }
  if (/payload too large|exceeded the maximum/i.test(message)) {
    return tr("error.tooLarge", "The file is too large");
  }
  return message;
}
