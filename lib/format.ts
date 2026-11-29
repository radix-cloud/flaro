import type { TranslateFn, TranslationKey } from "@/lib/i18n";

/**
 * Форматирует дату как «относительное» время на нужном языке.
 * `locale` — локаль для Intl, `t` — функция перевода (без неё используется английский).
 */
export function formatRelative(iso: string, locale = "en-US", t?: TranslateFn) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  const tr = (key: TranslationKey, fallback: string, params?: Record<string, string | number>) =>
    t ? t(key, params) : fallback;
  if (seconds < 30) return tr("time.now", "now");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return tr("time.minutes", `${minutes} min`, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return tr("time.hours", `${hours} h`, { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return tr("time.days", `${days} d`, { n: days });
  return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** Форматирует дату регистрации: месяц и год на нужной локали. */
export function formatJoined(iso: string, locale = "en-US") {
  return new Date(iso).toLocaleDateString(locale, { month: "long", year: "numeric" });
}

/** Форматирует число по правилам нужной локали. */
export function formatCount(value: number, locale = "en-US") {
  return new Intl.NumberFormat(locale).format(value);
}

export function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}
