import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function GET() {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  if (!user.id_pelanggan) {
    return NextResponse.json({ profil: null });
  }

  const profil = await prisma.pelanggan.findUnique({
    where: { id_pelanggan: user.id_pelanggan },
    select: {
      id_pelanggan: true,
      nama_pelanggan: true,
      telepon: true,
      alamat: true,
      email: true,
      tgl_daftar: true,
    },
  });

  return NextResponse.json({ profil });
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  if (!user.id_pelanggan) {
    return NextResponse.json({ error: "Profil pelanggan tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = await req.json();
    const nama = String(body.nama_pelanggan ?? "").trim();
    const telepon = String(body.telepon ?? "").trim();
    const alamat = String(body.alamat ?? "").trim();

    if (nama.length < 2) {
      return NextResponse.json({ error: "Nama lengkap minimal 2 karakter." }, { status: 400 });
    }

    const updated = await prisma.pelanggan.update({
      where: { id_pelanggan: user.id_pelanggan },
      data: {
        nama_pelanggan: nama,
        telepon: telepon || "-",
        alamat: alamat || "-",
      },
      select: {
        id_pelanggan: true,
        nama_pelanggan: true,
        telepon: true,
        alamat: true,
        email: true,
        tgl_daftar: true,
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { name: nama },
    });

    return NextResponse.json({ profil: updated });
  } catch (err) {
    console.error("PATCH /api/profil error:", err);
    return NextResponse.json({ error: "Gagal menyimpan perubahan profil." }, { status: 500 });
  }
}
