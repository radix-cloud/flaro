import { getSupabase } from "@/lib/supabase";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_BYTES = 50 * 1024 * 1024;

export function inspectMedia(file: File) {
  const isImage = IMAGE_TYPES.has(file.type);
  const isVideo = VIDEO_TYPES.has(file.type);
  if (!isImage && !isVideo) {
    return "Можно загрузить JPG, PNG, WEBP, GIF, MP4, WEBM или MOV";
  }
  if (file.size > MAX_BYTES) return "Файл больше 50 МБ";
  return null;
}

export async function uploadMedia(file: File, userId: string) {
  const invalid = inspectMedia(file);
  if (invalid) throw new Error(invalid);
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase не настроен");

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
