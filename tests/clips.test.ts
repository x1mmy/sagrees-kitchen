import { describe, expect, it } from "vitest";

import { baseMime, clipExtension, formatClipLength, friendlyStorageError, isAllowedClipMime, sniffClip } from "@/lib/clips";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((part) => (typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : part)));

describe("clips", () => {
  it("accepts real containers for the right kind", () => {
    expect(sniffClip("video", bytes([0, 0, 0, 24], "ftypqt  "))).toBe(true);
    expect(sniffClip("video", bytes([0x1a, 0x45, 0xdf, 0xa3]))).toBe(true);
    expect(sniffClip("audio", bytes("OggS", [0, 2]))).toBe(true);
    expect(sniffClip("audio", bytes("RIFF", [0, 0, 0, 0], "WAVE"))).toBe(true);
    expect(sniffClip("audio", bytes("ID3", [4]))).toBe(true);
    expect(sniffClip("audio", bytes([0, 0, 0, 32], "ftypM4A "))).toBe(true);
  });

  it("rejects pages, scripts and audio posing as video", () => {
    expect(sniffClip("video", bytes("<!doctype html>"))).toBe(false);
    expect(sniffClip("audio", bytes("<script>alert(1)"))).toBe(false);
    expect(sniffClip("video", bytes("OggS", [0, 2]))).toBe(false);
    expect(sniffClip("audio", new Uint8Array())).toBe(false);
  });

  it("allows only listed types and strips codec params", () => {
    expect(baseMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(isAllowedClipMime("audio", "audio/webm;codecs=opus")).toBe(true);
    expect(isAllowedClipMime("video", "video/quicktime")).toBe(true);
    expect(isAllowedClipMime("video", "text/html")).toBe(false);
    expect(isAllowedClipMime("audio", "video/mp4")).toBe(false);
    expect(clipExtension("video/quicktime")).toBe("mov");
    expect(clipExtension("audio/mp4")).toBe("m4a");
  });

  it("says plainly when storage is full or the file is too big", () => {
    expect(friendlyStorageError({ message: "Storage quota exceeded", statusCode: "403" })).toMatch(/storage is full/);
    expect(friendlyStorageError({ message: "The object exceeded the maximum allowed size", statusCode: "413" })).toMatch(/too big/);
    expect(friendlyStorageError(new TypeError("Failed to fetch"), "voice note")).toMatch(/voice note didn't upload/);
    expect(friendlyStorageError({ message: "weird" }, "photo")).toBe("The photo didn't save. Try again in a moment.");
  });

  it("formats lengths", () => {
    expect(formatClipLength(65_400)).toBe("1:05");
  });
});
