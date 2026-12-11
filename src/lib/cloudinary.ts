import { v2 as cloudinary } from "cloudinary";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export type UploadFolder = "resep" | "bukti_bayar";

const RESEP_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const BUKTI_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const MAX_RESEP_BYTES = 5 * 1024 * 1024; // 5 MB agar foto kamera ponsel tidak mudah ditolak
const MAX_BUKTI_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Memeriksa magic bytes buffer agar ekstensi/MIME palsu (HTML/SVG/polyglot) ditolak.
 */
function detectMagicBytesMime(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  return null;
}

async function saveToLocalStorage(
  buffer: Buffer,
  folder: UploadFolder,
  mimeType: string
): Promise<{ url: string; publicId: string; storage: "local" }> {
  const ext = MIME_TO_EXT[mimeType] ?? ".jpg";
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const targetDir = path.join(process.cwd(), "uploads", folder);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, filename), buffer);

  return {
    url: `/api/uploads/${folder}/${filename}`,
    publicId: `local/${folder}/${filename}`,
    storage: "local",
  };
}

export async function uploadToCloudinary(
  file: File,
  folder: UploadFolder
): Promise<{ url: string; publicId: string; storage?: "cloudinary" | "local" }> {
  const allowed = folder === "resep" ? RESEP_MIME_TYPES : BUKTI_MIME_TYPES;
  const maxBytes = folder === "resep" ? MAX_RESEP_BYTES : MAX_BUKTI_BYTES;

  if (file.size <= 0) {
    throw new Error("Berkas kosong tidak dapat diunggah.");
  }

  if (file.size > maxBytes) {
    throw new Error(
      folder === "resep"
        ? "Ukuran foto resep maksimal 5 MB. Coba kompres atau ambil ulang dengan resolusi sedang."
        : "Ukuran berkas bukti pembayaran maksimal 5 MB."
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const detectedMime = detectMagicBytesMime(buffer);

  if (!detectedMime || !allowed.has(detectedMime)) {
    throw new Error(
      folder === "resep"
        ? "Foto resep harus berformat asli JPG, PNG, atau WebP agar terbaca jelas oleh Apoteker."
        : "Format isi berkas belum didukung. Gunakan berkas asli JPG, PNG, WebP, atau PDF."
    );
  }

  const hasCloudinary = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );

  if (hasCloudinary) {
    try {
      const uploaded = await new Promise<{ url: string; publicId: string }>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: `mymedicine/${folder}`,
            resource_type: "auto",
          },
          (error, result) => {
            if (error || !result) {
              reject(error ?? new Error("Cloudinary upload failed"));
              return;
            }
            resolve({
              url: result.secure_url,
              publicId: result.public_id,
            });
          }
        );
        stream.end(buffer);
      });
      return { ...uploaded, storage: "cloudinary" };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("Gagal mengunggah berkas ke penyimpanan cloud.");
      }
      // Fallback otomatis ke penyimpanan lokal khusus mode pengembangan
      console.warn("Cloudinary gagal, beralih ke penyimpanan lokal:", err);
    }
  } else if (process.env.NODE_ENV === "production") {
    throw new Error("Penyimpanan berkas cloud belum dikonfigurasi di server produksi.");
  }

  return saveToLocalStorage(buffer, folder, detectedMime);
}
