// Server-only image upload helpers (no client imports).
// Pure + filesystem logic lives here so it stays out of the browser bundle
// and can be smoke-tested directly with node.
import { mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_BASE64_LENGTH = 6_000_000;

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

export function getUploadsDir(): string {
  const override = process.env["UPLOADS_DIR"];
  if (override && override.trim() !== "") return override;
  return join(process.cwd(), "public", "uploads");
}

/** Public URL prefix that serves files from the uploads dir. */
export function getUploadsUrlPrefix(): string {
  return "/uploads";
}

export function validateUpload(
  mime: unknown,
  byteLength: number,
): { ext: string } | { error: string } {
  if (typeof mime !== "string") return { error: "Missing file type." };
  const ext = MIME_TO_EXT[mime];
  if (!ext) return { error: "Only PNG, JPG, WEBP, GIF or SVG images are allowed." };
  if (!Number.isFinite(byteLength) || byteLength <= 0) return { error: "Empty file." };
  if (byteLength > MAX_UPLOAD_BYTES) return { error: "Image must be under 4MB." };
  return { ext };
}

export function isPlausibleSvg(text: string): boolean {
  return text.includes("<svg");
}

/** Strip executable bits from admin-uploaded SVGs (defence in depth). */
export function sanitizeSvg(text: string): string {
  return text
    .replace(/<script[\s\S]*?<\/script\s*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*("|')\s*javascript:[^"']*(")/gi, '$1="#"');
}

export async function storeUpload(
  buf: Buffer,
  ext: string,
): Promise<{ fileName: string; url: string }> {
  const dir = getUploadsDir();
  await mkdir(dir, { recursive: true });
  const fileName = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
  if (ext === "svg") {
    await writeFile(join(dir, fileName), sanitizeSvg(buf.toString("utf8")), "utf8");
  } else {
    await writeFile(join(dir, fileName), buf);
  }
  return { fileName, url: `${getUploadsUrlPrefix()}/${fileName}` };
}
