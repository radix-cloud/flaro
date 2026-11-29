import { getSupabase } from "@/lib/supabase";
import type { Author, Profile } from "@/lib/types";

/** Размер общего холста «Пиксель-Батл» (64×64). */
export const BOARD_SIZE = 64;

/** Палитра из 16 чётких цветов. */
export const PALETTE = [
  "#000000", // чёрный
  "#FFFFFF", // белый
  "#898D90", // серый
  "#D4D4D8", // светло-серый
  "#FF4500", // красный
  "#FFA800", // оранжевый
  "#FFD635", // жёлтый
  "#00A368", // тёмно-зелёный
  "#7EED56", // салатовый
  "#00CCC0", // бирюзовый
  "#3690EA", // голубой
  "#2450A4", // синий
  "#B44AC0", // фиолетовый
  "#FF99AA", // розовый
  "#9C6926", // коричневый
  "#6D482F", // тёмно-коричневый
];

/** Обычный и ускоренный (для создателей) кулдаун в миллисекундах. */
export const COOLDOWN_MS = 10_000;
export const COOLDOWN_CREATOR_MS = 2_000;

export type PixelCell = {
  x: number;
  y: number;
  color: string;
  userId: string;
  updatedAt: string;
};

const PIXEL_FIELDS = "x, y, color, user_id, updated_at";
const AUTHOR_FIELDS = "id, username, display_name, avatar_url, is_verified, badge_text";

type RawPixel = { x: number; y: number; color: string; user_id: string; updated_at: string };

/** Ключ клетки для карты (например, «12,34»). */
export function pixelKey(x: number, y: number) {
  return `${x},${y}`;
}

function mapPixel(row: RawPixel): PixelCell {
  return { x: row.x, y: row.y, color: row.color, userId: row.user_id, updatedAt: row.updated_at };
}

/** Кулдаун для аккаунта: у создателей он короче. */
export function cooldownMs(profile: Profile | null) {
  if (profile && (profile.is_verified || profile.badge_text === "creators")) return COOLDOWN_CREATOR_MS;
  return COOLDOWN_MS;
}

/** Ключ кулдауна в localStorage — отдельный для каждого аккаунта. */
export function cooldownKey(userId: string) {
  return `flaro:pixel-cooldown:${userId}`;
}

/** Загружает все закрашенные пиксели холста. */
export async function fetchPixels(): Promise<PixelCell[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.from("pixel_canvas").select(PIXEL_FIELDS);
  if (error) throw error;
  return ((data ?? []) as RawPixel[]).map(mapPixel);
}

/** Профили авторов пикселей — нужны для плашки «кто поставил». */
export async function fetchPixelAuthors(userIds: string[]): Promise<Author[]> {
  const supabase = getSupabase();
  if (!supabase || userIds.length === 0) return [];
  const { data, error } = await supabase.from("profiles").select(AUTHOR_FIELDS).in("id", userIds);
  if (error) throw error;
  return (data ?? []) as Author[];
}

/** Ставит новый пиксель или перекрашивает уже существующий. */
export async function placePixel(x: number, y: number, color: string, userId: string): Promise<PixelCell> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase не настроен");
  const { data, error } = await supabase
    .from("pixel_canvas")
    .upsert({ x, y, color, user_id: userId, updated_at: new Date().toISOString() }, { onConflict: "x,y" })
    .select(PIXEL_FIELDS)
    .single();
  if (error) throw error;
  return mapPixel(data as RawPixel);
}

/** Подписка на изменения холста в реальном времени. Возвращает функцию отписки. */
export function subscribePixels(onPixel: (pixel: PixelCell) => void) {
  const supabase = getSupabase();
  if (!supabase) return () => {};
  const channel = supabase
    .channel("pixel_canvas_changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "pixel_canvas" },
      (payload) => {
        const row = payload.new as RawPixel | null;
        if (row && typeof row.x === "number" && typeof row.y === "number") onPixel(mapPixel(row));
      },
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
