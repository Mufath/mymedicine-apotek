import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getWibTodayDate } from "@/lib/timezone";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const keluhan = searchParams.get("keluhan")?.trim() ?? "";
    const golongan = searchParams.get("golongan")?.trim() ?? "";
    const kategoriId = searchParams.get("kategori")?.trim() ?? "";

    const today = getWibTodayDate();

    const medicines = await prisma.obat.findMany({
      where: {
        status_aktif: 1,
        ...(keluhan && keluhan !== "semua" ? { keluhan } : {}),
        ...(golongan && golongan !== "semua" ? { golongan } : {}),
        ...(kategoriId ? { id_kategori: Number(kategoriId) } : {}),
        ...(q
          ? {
              OR: [
                { nama_obat: { contains: q } },
                { kode_obat: { contains: q } },
                { kegunaan: { contains: q } },
              ],
            }
          : {}),
      },
      include: {
        kategori: true,
        batch_obat: {
          where: {
            stok_batch: { gt: 0 },
            tgl_kedaluwarsa: { gt: today },
          },
          orderBy: { tgl_kedaluwarsa: "asc" },
        },
      },
      orderBy: [{ nama_obat: "asc" }],
    });

    const items = medicines.map((m) => {
      const stokAktif = m.batch_obat.reduce((acc, b) => acc + b.stok_batch, 0);
      const nearest = m.batch_obat[0] ?? null;
      return {
        id_obat: m.id_obat,
        kode_obat: m.kode_obat,
        nama_obat: m.nama_obat,
        golongan: m.golongan,
        satuan: m.satuan,
        harga_jual: Number(m.harga_jual),
        stok_minimum: m.stok_minimum,
        stok_aktif: stokAktif,
        keluhan: m.keluhan ?? "demam",
        gambar_url: m.gambar_url ?? "/images/paracetamol.jpg",
        kegunaan: m.kegunaan ?? "",
        dosis_ringkas: m.dosis_ringkas ?? "",
        kategori: m.kategori.nama_kategori,
        id_kategori: m.id_kategori,
        ed_terdekat: nearest ? nearest.tgl_kedaluwarsa.toISOString() : null,
        no_batch_terdekat: nearest ? nearest.no_batch : null,
      };
    });

    const kategori = await prisma.kategoriObat.findMany({
      where: { status_aktif: 1 },
      orderBy: { nama_kategori: "asc" },
    });

    return NextResponse.json({ items, kategori });
  } catch (err) {
    console.error("GET /api/katalog error:", err);
    return NextResponse.json(
      { error: "Gagal memuat katalog obat. Silakan muat ulang halaman." },
      { status: 500 }
    );
  }
}
