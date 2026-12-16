import { createClient } from "@supabase/supabase-js";
import type { Piece } from "./types";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export const PHOTO_BUCKET = "wardrobe-photos";

export async function fetchSignedPhotoMap(pieces: Piece[]): Promise<{
  urls: Record<string, string>;
  signedAt: number;
}> {
  const withPath = pieces.filter((p) => p.photo_path);
  const paths = withPath.map((p) => p.photo_path as string);
  const urls: Record<string, string> = {};
  if (paths.length === 0) return { urls, signedAt: Date.now() };

  // Supabase createSignedUrls accepts batches cleanly
  const chunkSize = 100;
  for (let i = 0; i < paths.length; i += chunkSize) {
    const slice = paths.slice(i, i + chunkSize);
    const { data, error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .createSignedUrls(slice, 3600);
    if (error || !data) continue;
    data.forEach((entry, idx) => {
      const piece = withPath[i + idx];
      if (entry.signedUrl && piece) {
        const sep = entry.signedUrl.includes("?") ? "&" : "?";
        urls[piece.id] = `${entry.signedUrl}${sep}v=${piece.photo_version || 1}`;
      }
    });
  }
  return { urls, signedAt: Date.now() };
}

export async function fetchSingleSignedUrl(photoPath: string, version = 1): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrl(photoPath, 3600);
  if (error || !data?.signedUrl) return null;
  const sep = data.signedUrl.includes("?") ? "&" : "?";
  return `${data.signedUrl}${sep}v=${version}`;
}
