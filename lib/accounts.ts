/**
 * Хранилище аккаунтов, авторизованных на этом устройстве (мультиаккаунт, как в X).
 *
 * Данные лежат в localStorage: id, username, имя, аватар и токены сессии Supabase.
 * Токены нужны для мгновенного переключения между аккаунтами без ввода пароля
 * через `supabase.auth.setSession`.
 */

export type StoredAccount = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  access_token: string;
  refresh_token: string;
};

const STORAGE_KEY = "flaro-accounts";
const CHANGE_EVENT = "flaro-accounts-change";

function isStoredAccount(value: unknown): value is StoredAccount {
  if (!value || typeof value !== "object") return false;
  const account = value as StoredAccount;
  return typeof account.id === "string" && typeof account.access_token === "string";
}

/** Список сохранённых аккаунтов (в порядке добавления). */
export function getAccounts(): StoredAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredAccount);
  } catch {
    return [];
  }
}

function write(list: StoredAccount[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Сохраняет или обновляет аккаунт (по id) и возвращает новый список. */
export function saveAccount(account: StoredAccount): StoredAccount[] {
  const list = getAccounts().filter((item) => item.id !== account.id);
  list.push(account);
  write(list);
  return list;
}

/** Удаляет аккаунт из хранилища и возвращает новый список. */
export function removeAccount(id: string): StoredAccount[] {
  const list = getAccounts().filter((item) => item.id !== id);
  write(list);
  return list;
}

/** Подписка на изменения списка аккаунтов (в том числе между вкладками). */
export function subscribeAccounts(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
