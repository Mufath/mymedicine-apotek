import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function GET() {
  const { error } = await requireApiRole(["kasir", "pemilik", "apoteker"]);
  if (error) return error;

  const orders = await prisma.pesananOnline.findMany({
    include: {
      pelanggan: {
        select: {
          id_pelanggan: true,
          nama_pelanggan: true,
          telepon: true,
          alamat: true,
          email: true,
        },
      },
      resep: {
        include: {
          apoteker: { select: { nama_pengguna: true } },
        },
      },
      petugas: { select: { nama_pengguna: true } },
      detail: {
        include: {
          obat: { select: { id_obat: true, kode_obat: true, nama_obat: true, satuan: true, golongan: true } },
          batch: { select: { no_batch: true, tgl_kedaluwarsa: true } },
        },
      },
    },
    orderBy: { tgl_pesanan: "desc" },
  });

  return NextResponse.json({
    items: orders.map((o) => ({
      ...o,
      biaya_pengantaran: Number(o.biaya_pengantaran),
      total_bayar: Number(o.total_bayar),
      detail: o.detail.map((d) => ({
        ...d,
        harga_satuan: Number(d.harga_satuan),
        subtotal: Number(d.subtotal),
      })),
    })),
  });
}
