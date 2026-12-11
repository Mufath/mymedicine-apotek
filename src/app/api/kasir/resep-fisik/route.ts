import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function GET() {
  const { error } = await requireApiRole(["kasir", "apoteker"]);
  if (error) return error;

  // Resep fisik dari kasir adalah resep yang belum terhubung ke pesanan_online
  const list = await prisma.resep.findMany({
    where: {
      pesanan_online: { none: {} },
    },
    include: {
      apoteker: { select: { nama_pengguna: true } },
      pelanggan: { select: { nama_pelanggan: true } },
    },
    orderBy: { id_resep: "desc" },
    take: 25,
  });

  return NextResponse.json({ items: list });
}

export async function POST(req: NextRequest) {
  const { error } = await requireApiRole(["kasir"]);
  if (error) return error;

  try {
    const body = await req.json();
    const namaPasien = String(body.nama_pasien ?? "").trim();
    const namaDokter = String(body.nama_dokter ?? "").trim();
    const catatan = String(body.catatan ?? "").trim();
    const idPelanggan = body.id_pelanggan ? Number(body.id_pelanggan) : null;
    const fotoResep = body.foto_resep ? String(body.foto_resep).trim() : null;

    if (!namaPasien || !namaDokter) {
      return NextResponse.json(
        { error: "Isi nama pasien dan nama dokter sesuai lembar resep fisik." },
        { status: 400 }
      );
    }

    const resep = await prisma.resep.create({
      data: {
        id_pelanggan: idPelanggan,
        nama_pasien: namaPasien,
        nama_dokter: namaDokter,
        tgl_resep: body.tgl_resep ? new Date(body.tgl_resep) : new Date(),
        foto_resep: fotoResep,
        status_verifikasi: "menunggu",
        catatan_apoteker: catatan ? `Catatan kasir: ${catatan}` : null,
      },
    });

    return NextResponse.json({ resep }, { status: 201 });
  } catch (err) {
    console.error("POST /api/kasir/resep-fisik error:", err);
    return NextResponse.json(
      { error: "Gagal mengirim resep fisik ke antrean Apoteker." },
      { status: 500 }
    );
  }
}
