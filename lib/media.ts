import { getSupabase } from "@/lib/supabase";
import type { TranslateFn } from "@/lib/i18n";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Проверяет файл перед загрузкой.
 * Возвращает локализованное сообщение об ошибке либо null, если файл допустим.
 */
export function inspectMedia(file: File, t?: TranslateFn) {
  const isImage = IMAGE_TYPES.has(file.type);
  const isVideo = VIDEO_TYPES.has(file.type);
  if (!isImage && !isVideo) {
    return t ? t("media.invalidType") : "You can upload JPG, PNG, WEBP, GIF, MP4, WEBM or MOV";
  }
  if (file.size > MAX_BYTES) {
    return t ? t("media.tooLarge") : "The file is larger than 25 MB";
  }
  return null;
}

export async function uploadMedia(file: File, userId: string, t?: TranslateFn) {
  const invalid = inspectMedia(file, t);
  if (invalid) throw new Error(invalid);
  const supabase = getSupabase();
  if (!supabase) throw new Error(t ? t("common.supabaseNotConfigured") : "Supabase is not configured");

  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, file, {
    cacheControl: "3600",
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from("media").getPublicUrl(path);
  return {
    url: data.publicUrl,
    mediaType: file.type.startsWith("video/") ? ("video" as const) : ("image" as const),
  };
}
