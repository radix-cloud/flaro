import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

/**
 * Безопасное серверное удаление аккаунта.
 *
 * Требует переменную окружения SUPABASE_SERVICE_ROLE_KEY (никогда не отдаётся в браузер).
 * Если ключ не задан — возвращаем 501, и клиент переходит к фолбэку
 * (очистка данных профиля по anon-ключу + выход из сессии).
 */
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !anonKey) {
    return NextResponse.json({ error: "supabase_not_configured" }, { status: 503 });
  }
  if (!serviceKey) {
    return NextResponse.json({ error: "service_role_missing" }, { status: 501 });
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Проверяем токен пользователя через anon-клиент.
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Удаляем пользователя (и каскадно связанные данные) через admin-ключ.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { error } = await admin.auth.admin.deleteUser(userData.user.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
