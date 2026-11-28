export type Theme = "dark" | "light";

export type Preferences = {
  theme: Theme;
  hidePhone: boolean;
  autoplayVideo: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "dark",
  hidePhone: false,
  autoplayVideo: false,
};

const STORAGE_KEY = "flaro-settings";
const CHANGE_EVENT = "flaro-settings-change";

let cachedRaw: string | null = null;
let cachedValue: Preferences = DEFAULT_PREFERENCES;

function parse(raw: string | null): Preferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const value = JSON.parse(raw) as Partial<Preferences>;
    return {
      theme: value.theme === "light" ? "light" : "dark",
      hidePhone: Boolean(value.hidePhone),
      autoplayVideo: Boolean(value.autoplayVideo),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/** Текущие настройки из localStorage (стабильная ссылка между вызовами). */
export function getPreferences(): Preferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValue = parse(raw);
  }
  return cachedValue;
}

export function getServerPreferences(): Preferences {
  return DEFAULT_PREFERENCES;
}

export function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
  if (typeof window === "undefined") return;
  const next = { ...getPreferences(), [key]: value };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribePreferences(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
