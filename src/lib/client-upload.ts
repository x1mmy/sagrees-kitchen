/**
 * Vercel refuses any request body over about 4.5 MB with its own page, not our
 * JSON, so photos are shrunk on the phone first. 2400px JPEG lands well under.
 */
const PHOTO_SAFE_BYTES = 3.5 * 1024 * 1024;
const PHOTO_MAX_EDGE = 2400;

export async function shrinkPhoto(file: File): Promise<File> {
  if (file.size <= PHOTO_SAFE_BYTES || !file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    // A format this browser can't draw: send it as is and let the server judge.
    return file;
  }
}

/** Words for an upload that failed before our server could answer in JSON. */
export function friendlyHttpError(status: number, what: string): string {
  if (status === 413) return `That ${what} is too big to send. Try a smaller one.`;
  if (status === 429) return "Lots happening at once. Wait a moment and try again.";
  if (status === 502 || status === 503 || status === 504) return `The ${what} took too long to send. Check the connection and try again.`;
  if (status >= 500) return `Something went wrong saving the ${what}. Try again in a moment.`;
  return `The ${what} didn't save. Try again.`;
}

/** Reads our JSON `{ message }`, or falls back to plain words when Vercel answered instead. */
export async function uploadMessage(response: Response, what: string): Promise<string> {
  const text = await response.text().catch(() => "");
  try {
    const message = (JSON.parse(text) as { message?: string }).message;
    if (message) return message;
  } catch {
    // Vercel's own error page or an empty body.
  }
  return friendlyHttpError(response.status, what);
}
