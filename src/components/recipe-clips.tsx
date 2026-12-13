"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { RiCloseLine, RiFileMusicLine, RiMicLine, RiStopFill, RiVideoAddLine } from "@remixicon/react";

import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ApiError, api } from "@/lib/client-api";
import {
  baseMime,
  CLIP_LIMITS,
  formatClipLength,
  friendlyStorageError,
  isAllowedClipMime,
  MAX_CLIPS_PER_RECIPE,
  MAX_VOICE_NOTE_MS,
  type ClipKind,
  type ClipView,
} from "@/lib/clips";
import { cx } from "@/utils/cx";

/* ------------------------------------------------------------------ viewing */

/** Videos first as a swipeable row, then voice notes as a list. */
export function ClipShelf({ clips }: { clips: ClipView[] }) {
  if (!clips.length) return null;
  const videos = clips.filter((clip) => clip.kind === "video");
  const voices = clips.filter((clip) => clip.kind === "audio");
  return (
    <section aria-labelledby="clips" className="no-print mt-8">
      <h2 id="clips" className="text-title-2-semibold text-text-primary">
        Watch and listen
      </h2>
      {videos.length ? (
        <div className="shelf -mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
          {videos.map((clip) => (
            <figure key={clip.id} className="w-[85%] shrink-0 snap-start lg:w-auto">
              <video
                src={clip.url}
                controls
                playsInline
                preload="metadata"
                className="aspect-video w-full rounded-2xl bg-background-tertiary-default object-cover"
              />
              {clip.caption ? <figcaption className="mt-1.5 text-body-regular text-text-secondary">{clip.caption}</figcaption> : null}
            </figure>
          ))}
        </div>
      ) : null}
      {voices.length ? (
        <ul className="mt-3 grid gap-2">
          {voices.map((clip) => (
            <li key={clip.id} className="rounded-2xl bg-accent-50 p-3">
              <p className="mb-2 flex items-baseline justify-between gap-3">
                <span className="font-hand text-title-3-medium text-accent-800">{clip.caption || "Voice note"}</span>
                <span className="shrink-0 text-caption-1-medium tabular-nums text-text-secondary">{formatClipLength(clip.durationMs)}</span>
              </p>
              <audio src={clip.url} controls preload="none" className="w-full" />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------ editing */

export type ClipDraftItem = { key: string; kind: ClipKind; file: File; durationMs: number; caption: string };
export type ClipDraft = { added: ClipDraftItem[]; removed: string[] };
export const EMPTY_CLIP_DRAFT: ClipDraft = { added: [], removed: [] };

/** Reads a file's length from its metadata. Some recordings report none: that is fine. */
function measure(file: File): Promise<number> {
  return new Promise((resolve) => {
    const element = document.createElement(file.type.startsWith("video/") ? "video" : "audio");
    const url = URL.createObjectURL(file);
    const done = (ms: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(ms) ? Math.round(ms) : 0);
    };
    element.preload = "metadata";
    element.onloadedmetadata = () => done(element.duration * 1000);
    element.onerror = () => done(0);
    element.src = url;
  });
}

function recorderMime(): string {
  for (const type of ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

export function ClipEditor({
  existing,
  draft,
  onChange,
}: {
  existing: ClipView[];
  draft: ClipDraft;
  onChange: (next: ClipDraft) => void;
}) {
  const videoPicker = useRef<HTMLInputElement>(null);
  const audioPicker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState<{ startedAt: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  // The recorder's stop callback outlives renders; it must add to the newest draft.
  const latest = useRef(draft);
  latest.current = draft;
  const kept = existing.filter((clip) => !draft.removed.includes(clip.id));
  const total = kept.length + draft.added.length;
  const full = total >= MAX_CLIPS_PER_RECIPE;

  // A one-second tick while recording, so the timer and the 10 minute stop work.
  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      const ms = Date.now() - recording.startedAt;
      setElapsed(ms);
      if (ms >= MAX_VOICE_NOTE_MS) recorder.current?.stop();
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Leaving the screen mid-recording releases the microphone.
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((track) => track.stop()), []);

  async function add(file: File, kind: ClipKind, knownMs?: number) {
    setError(null);
    if (full) return setError(`A recipe holds up to ${MAX_CLIPS_PER_RECIPE} clips. Remove one first.`);
    if (!isAllowedClipMime(kind, file.type)) {
      return setError(kind === "video" ? "That video type can't be used. Phone videos (MP4 or MOV) work." : "That audio type can't be used. Try M4A, MP3 or a recording made here.");
    }
    if (file.size > CLIP_LIMITS[kind].bytes) {
      return setError(kind === "video" ? `That video is too big. Keep it under ${CLIP_LIMITS.video.label}, about a minute of phone video.` : `That recording is too big. Keep it under ${CLIP_LIMITS.audio.label}.`);
    }
    const durationMs = knownMs ?? (await measure(file));
    if (kind === "audio" && durationMs > MAX_VOICE_NOTE_MS) return setError("Keep voice notes under 10 minutes.");
    const current = latest.current;
    onChange({ ...current, added: [...current.added, { key: crypto.randomUUID(), kind, file, durationMs, caption: "" }] });
  }

  async function startRecording() {
    setError(null);
    if (full) return setError(`A recipe holds up to ${MAX_CLIPS_PER_RECIPE} clips. Remove one first.`);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return setError("This browser can't record. Record in your phone's voice memo app, then add the file.");
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError("The microphone is blocked. Allow it for this site in your browser settings, then try again.");
    }
    const mime = recorderMime();
    const next = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    next.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    next.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(null);
      setElapsed(0);
      const type = baseMime(next.mimeType || mime || "audio/webm");
      const file = new File(chunks, `voice-note.${type.endsWith("mp4") ? "m4a" : type.split("/")[1]}`, { type });
      // Recorded webm has no length in its header, so use the clock instead.
      if (file.size) void add(file, "audio", Date.now() - startedAt);
    };
    recorder.current = next;
    next.start();
    setRecording({ startedAt });
  }

  function update(key: string, caption: string) {
    onChange({ ...draft, added: draft.added.map((item) => (item.key === key ? { ...item, caption } : item)) });
  }

  return (
    <fieldset className="grid gap-4 rounded-3xl bg-background-primary-default p-4 shadow-card">
      <legend className="float-left text-title-3-semibold text-text-primary">Videos and voice notes</legend>
      <p className="-mt-2 text-body-regular text-text-secondary">
        A short video of the tricky step, or their voice telling the story. Up to {MAX_CLIPS_PER_RECIPE} per recipe.
      </p>

      <input
        ref={videoPicker}
        type="file"
        accept="video/mp4,video/quicktime,video/webm"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void add(file, "video");
        }}
      />
      <input
        ref={audioPicker}
        type="file"
        accept="audio/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void add(file, "audio");
        }}
      />

      {recording ? (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-accent-50 p-3">
          <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-text-error-primary motion-reduce:animate-none" aria-hidden />
          <span className="flex-1 text-headline-medium tabular-nums text-text-primary">Recording {formatClipLength(elapsed)}</span>
          <Button type="button" leadingIcon={RiStopFill} className="h-11 rounded-xl" onClick={() => recorder.current?.stop()}>
            Stop
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Button type="button" variant="secondary" leadingIcon={RiMicLine} className="col-span-2 h-12 rounded-xl sm:col-span-1" disabled={full} onClick={() => void startRecording()}>
            Record voice note
          </Button>
          <Button type="button" variant="secondary" leadingIcon={RiVideoAddLine} className="h-12 rounded-xl" disabled={full} onClick={() => videoPicker.current?.click()}>
            Add video
          </Button>
          <Button type="button" variant="secondary" leadingIcon={RiFileMusicLine} className="h-12 rounded-xl" disabled={full} onClick={() => audioPicker.current?.click()}>
            Add audio
          </Button>
        </div>
      )}

      {error ? (
        <p role="alert" className="rounded-2xl bg-background-tertiary-error px-4 py-3 text-body-medium text-text-error-primary">
          {error}
        </p>
      ) : null}

      {kept.length || draft.added.length ? (
        <ul className="grid gap-2">
          {kept.map((clip) => (
            <ClipRow
              key={clip.id}
              kind={clip.kind}
              label={clip.caption || (clip.kind === "video" ? "Video" : "Voice note")}
              meta={formatClipLength(clip.durationMs)}
              onRemove={() => onChange({ ...draft, removed: [...draft.removed, clip.id] })}
            />
          ))}
          {draft.added.map((item) => (
            <ClipRow
              key={item.key}
              kind={item.kind}
              label={item.kind === "video" ? "New video" : "New voice note"}
              meta={`${formatClipLength(item.durationMs)}, saves with the recipe`}
              onRemove={() => onChange({ ...draft, added: draft.added.filter((other) => other.key !== item.key) })}
            >
              <Input label="Caption" placeholder="Folding the samosas" value={item.caption} onChange={(value) => update(item.key, value)} maxLength={240} fieldClassName="h-11" />
            </ClipRow>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}

function ClipRow({
  kind,
  label,
  meta,
  onRemove,
  children,
}: {
  kind: ClipKind;
  label: string;
  meta: string;
  onRemove: () => void;
  children?: React.ReactNode;
}) {
  const Icon = kind === "video" ? RiVideoAddLine : RiMicLine;
  return (
    <li className="grid gap-3 rounded-2xl bg-background-secondary-default p-3">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-100 text-accent-700">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-headline-medium text-text-primary">{label}</span>
          <span className="block truncate text-body-regular tabular-nums text-text-secondary">{meta}</span>
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          className={cx(
            "flex size-11 shrink-0 items-center justify-center rounded-full text-foreground-icon-secondary outline-none transition-colors",
            "hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring",
          )}
        >
          <RiCloseLine className="size-5" aria-hidden />
        </button>
      </div>
      {children}
    </li>
  );
}

/* ------------------------------------------------------------------ saving */

let browserStorage: ReturnType<typeof createClient> | null = null;
function storage() {
  browserStorage ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return browserStorage.storage.from("clips");
}

/**
 * Runs after the recipe itself saved. Each clip: ask for a signed slot, send
 * the file straight to storage, then confirm. Returns one plain message per
 * clip that failed, so the rest still land.
 */
export async function saveClips(bookId: string, recipeId: string, draft: ClipDraft): Promise<string[]> {
  const problems: string[] = [];
  for (const id of draft.removed) {
    try {
      await api(`/api/books/${bookId}/clips/${id}`, { method: "DELETE" });
    } catch (caught) {
      problems.push(caught instanceof ApiError ? caught.message : "A clip couldn't be removed. Try again from Edit.");
    }
  }
  for (const item of draft.added) {
    const what = item.kind === "video" ? "video" : "voice note";
    try {
      const slot = await api<{ clipId: string; path: string; token: string }>(`/api/books/${bookId}/recipes/${recipeId}/clips`, {
        method: "POST",
        body: JSON.stringify({ kind: item.kind, mime: item.file.type, size: item.file.size, durationMs: item.durationMs, caption: item.caption }),
      });
      const sent = await storage().uploadToSignedUrl(slot.path, slot.token, item.file, { contentType: baseMime(item.file.type) });
      if (sent.error) throw new Error(friendlyStorageError(sent.error, what));
      await api(`/api/books/${bookId}/clips/${slot.clipId}/ready`, { method: "POST" });
    } catch (caught) {
      problems.push(caught instanceof Error && caught.message ? caught.message : friendlyStorageError(caught, what));
    }
  }
  return problems;
}
