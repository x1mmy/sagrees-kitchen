/** Video clips and voice notes on a recipe. Shared by the server and the phone. */

export type ClipKind = "video" | "audio";

export type ClipView = {
  id: string;
  kind: ClipKind;
  caption: string;
  durationMs: number;
  url: string;
};

export const CLIP_LIMITS: Record<ClipKind, { bytes: number; label: string }> = {
  // Supabase's free plan caps one file at 50 MB: about a minute of phone video.
  video: { bytes: 50 * 1024 * 1024, label: "50 MB" },
  audio: { bytes: 20 * 1024 * 1024, label: "20 MB" },
};
export const MAX_VOICE_NOTE_MS = 10 * 60 * 1000;
export const MAX_CLIPS_PER_RECIPE = 6;
export const MAX_CLIPS = 300;
/** All clips in the book together. Supabase's free plan has 1 GB, shared with photos. */
export const MAX_CLIP_BOOK_BYTES = 750 * 1024 * 1024;
/** Supabase signed upload links last 2 hours; a removed clip keeps counting until its link is dead. */
export const UPLOAD_LINK_MS = 2 * 60 * 60 * 1000;

const MIMES: Record<ClipKind, readonly string[]> = {
  video: ["video/mp4", "video/quicktime", "video/webm"],
  audio: ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac", "audio/mpeg", "audio/webm", "audio/ogg", "audio/wav", "audio/x-wav"],
};

/** "audio/webm;codecs=opus" -> "audio/webm". */
export function baseMime(mime: string): string {
  return mime.split(";")[0]!.trim().toLowerCase();
}

export function isAllowedClipMime(kind: ClipKind, mime: string): boolean {
  return MIMES[kind].includes(baseMime(mime));
}

export function clipExtension(mime: string): string {
  const base = baseMime(mime);
  if (base === "video/quicktime") return "mov";
  if (base === "audio/mpeg") return "mp3";
  if (base.endsWith("wav")) return "wav";
  if (base.endsWith("ogg")) return "ogg";
  if (base.endsWith("webm")) return "webm";
  if (base === "audio/aac") return "aac";
  return base.startsWith("audio/") ? "m4a" : "mp4";
}

/**
 * Checks the file's first bytes, so a renamed web page or script can never be
 * stored as a clip. Returns false for anything that is not a known container.
 */
export function sniffClip(kind: ClipKind, head: Uint8Array): boolean {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  const isoMedia = head.length >= 8 && ascii(4, 8) === "ftyp"; // mp4, mov, m4a
  const matroska = head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3; // webm
  if (kind === "video") return isoMedia || matroska;
  const ogg = ascii(0, 4) === "OggS";
  const wav = ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE";
  const mp3 = ascii(0, 3) === "ID3" || (head[0] === 0xff && ((head[1] ?? 0) & 0xe0) === 0xe0);
  return isoMedia || matroska || ogg || wav || mp3;
}

/**
 * Turns a storage error (Supabase or the network) into words a family member
 * can act on. Full storage is the one most likely to happen on the free plan.
 */
export function friendlyStorageError(error: unknown, what: "photo" | "video" | "voice note" = "video"): string {
  const raw = error && typeof error === "object" ? (error as { message?: unknown; statusCode?: unknown; status?: unknown }) : {};
  const message = String(raw.message ?? error ?? "").toLowerCase();
  const status = Number(raw.statusCode ?? raw.status ?? 0);
  if (/quota|storage (limit|full)|insufficient storage|space|exceeded the (storage|plan)/.test(message) || status === 507) {
    return "The book's storage is full. Delete a few old videos or voice notes, or ask whoever looks after the app to make more room.";
  }
  if (status === 413 || /too large|maximum allowed size|payload/.test(message)) {
    return what === "video" ? "That video is too big. Try a shorter clip, about a minute or less." : `That ${what} is too big. Try a smaller one.`;
  }
  if (status === 415 || /mime|content type|not supported|invalid.*type/.test(message)) {
    return `That ${what} type can't be saved here. Try an MP4 video, or a photo from the camera.`;
  }
  if (status === 429 || /rate|too many/.test(message)) return "Lots happening at once. Wait a moment and try again.";
  if (/network|fetch|failed to fetch|load failed|offline|timeout/.test(message)) {
    return `The ${what} didn't upload. Check the connection and try again.`;
  }
  return `The ${what} didn't save. Try again in a moment.`;
}

export function formatClipLength(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
