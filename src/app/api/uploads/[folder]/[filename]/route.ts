import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/rbac";

const ALLOWED_FOLDERS = new Set(["resep", "bukti_bayar"]);
const SAFE_FILENAME = /^[a-zA-Z0-9._-]+$/;

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ folder: string; filename: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi belum aktif." }, { status: 401 });
  }

  const { folder, filename } = await context.params;

  if (!ALLOWED_FOLDERS.has(folder) || !SAFE_FILENAME.test(filename) || filename.includes("..")) {
    return NextResponse.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  }

  const baseDir = path.resolve(process.cwd(), "uploads", folder);
  const filePath = path.resolve(baseDir, filename);
  if (!filePath.startsWith(baseDir + path.sep)) {
    return NextResponse.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  }

  const targetUrl = `/api/uploads/${folder}/${filename}`;
  if (user.peran === "pelanggan") {
    if (!user.id_pelanggan) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    if (folder === "resep") {
      const own = await prisma.resep.findFirst({
        where: { id_pelanggan: user.id_pelanggan, foto_resep: targetUrl },
        select: { id_resep: true },
      });
      if (!own) {
        return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
      }
    } else {
      const own = await prisma.pesananOnline.findFirst({
        where: { id_pelanggan: user.id_pelanggan, bukti_bayar: targetUrl },
        select: { id_pesanan: true },
      });
      if (!own) {
        return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
      }
    }
  } else {
    const allowedStaff =
      folder === "resep"
        ? new Set(["apoteker", "pemilik", "kasir"])
        : new Set(["kasir", "pemilik"]);
    if (!allowedStaff.has(user.peran)) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
  }

  try {
    const fileBuffer = await fs.readFile(filePath);
    const ext = path.extname(filename).toLowerCase();
    const contentType = CONTENT_TYPES[ext] ?? "application/octet-stream";

    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    };

    if (contentType === "application/pdf") {
      headers["Content-Disposition"] = `attachment; filename="${filename}"`;
    }

    return new NextResponse(fileBuffer, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  }
}
