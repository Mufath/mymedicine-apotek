import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function PATCH(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  const { id } = await context.params;
  const idPesanan = Number(id);
  if (!Number.isFinite(idPesanan)) {
    return NextResponse.json({ error: "ID pesanan tidak valid." }, { status: 400 });
  }

  if (!user.id_pelanggan) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  }

  const res = await prisma.pesananOnline.updateMany({
    where: {
      id_pesanan: idPesanan,
      id_pelanggan: user.id_pelanggan,
      status_bayar: "belum_bayar",
      status_pesanan: { in: ["menunggu_resep", "menunggu_bayar"] },
    },
    data: { status_pesanan: "batal" },
  });

  if (res.count === 0) {
    const existing = await prisma.pesananOnline.findUnique({
      where: { id_pesanan: idPesanan },
      select: { id_pelanggan: true, status_bayar: true, status_pesanan: true },
    });
    if (!existing || existing.id_pelanggan !== user.id_pelanggan) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }
    if (existing.status_bayar === "menunggu_konfirmasi") {
      return NextResponse.json(
        {
          error:
            "Bukti pembayaran sudah diunggah dan sedang diverifikasi kasir. Hubungi apotek bila perlu membatalkan pesanan.",
        },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Pesanan yang sudah dibayar lunas atau sedang disiapkan tidak dapat dibatalkan." },
      { status: 400 }
    );
  }

  const updated = await prisma.pesananOnline.findUnique({
    where: { id_pesanan: idPesanan },
  });

  return NextResponse.json({ pesanan: updated });
}
