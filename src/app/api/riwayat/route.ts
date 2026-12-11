import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function GET() {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  if (!user.id_pelanggan) {
    return NextResponse.json({ online: [], kasir: [] });
  }

  const [online, kasir] = await Promise.all([
    prisma.pesananOnline.findMany({
      where: { id_pelanggan: user.id_pelanggan },
      include: {
        resep: true,
        detail: {
          include: {
            obat: { select: { nama_obat: true, satuan: true, golongan: true } },
          },
        },
      },
      orderBy: { tgl_pesanan: "desc" },
    }),
    prisma.penjualan.findMany({
      where: { id_pelanggan: user.id_pelanggan },
      include: {
        kasir: { select: { nama_pengguna: true } },
        detail: {
          include: {
            obat: { select: { nama_obat: true, satuan: true, golongan: true } },
            batch: { select: { no_batch: true } },
          },
        },
      },
      orderBy: { tgl_penjualan: "desc" },
    }),
  ]);

  return NextResponse.json({
    online: online.map((o) => ({
      ...o,
      biaya_pengantaran: Number(o.biaya_pengantaran),
      total_bayar: Number(o.total_bayar),
      detail: o.detail.map((d) => ({
        ...d,
        harga_satuan: Number(d.harga_satuan),
        subtotal: Number(d.subtotal),
      })),
    })),
    kasir: kasir.map((p) => ({
      ...p,
      total_bayar: Number(p.total_bayar),
      jumlah_bayar: Number(p.jumlah_bayar),
      detail: p.detail.map((d) => ({
        ...d,
        harga_satuan: Number(d.harga_satuan),
        subtotal: Number(d.subtotal),
      })),
    })),
  });
}
