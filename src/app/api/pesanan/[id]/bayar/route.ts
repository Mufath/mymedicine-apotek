import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

const ALLOWED_METHODS = new Set([
  "transfer_bca",
  "transfer_mandiri",
  "transfer_bri",
  "qris",
  "tunai_ambil",
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  const { id } = await context.params;
  const idPesanan = Number(id);
  if (!Number.isFinite(idPesanan)) {
    return NextResponse.json({ error: "Nomor pesanan tidak valid." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const metode = String(body.metode_pembayaran ?? "");
    const buktiBayar = body.bukti_bayar ? String(body.bukti_bayar).trim() : null;

    if (!ALLOWED_METHODS.has(metode)) {
      return NextResponse.json({ error: "Pilih metode pembayaran yang tersedia." }, { status: 400 });
    }

    const pesanan = await prisma.pesananOnline.findUnique({
      where: { id_pesanan: idPesanan },
    });

    if (!pesanan || pesanan.id_pelanggan !== user.id_pelanggan) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    // Aturan bisnis kritis: Resep harus diverifikasi Apoteker dulu sebelum pembayaran!
    if (pesanan.status_pesanan === "menunggu_resep") {
      return NextResponse.json(
        {
          error:
            "Resep Anda sedang diperiksa oleh Apoteker. Pembayaran akan terbuka otomatis setelah resep disetujui.",
        },
        { status: 400 }
      );
    }

    if (pesanan.status_pesanan !== "menunggu_bayar") {
      return NextResponse.json(
        { error: "Status pesanan ini tidak lagi menunggu pembayaran." },
        { status: 400 }
      );
    }

    if (metode === "tunai_ambil") {
      if (pesanan.metode_pengambilan !== "ambil") {
        return NextResponse.json(
          { error: "Bayar tunai di apotek hanya berlaku untuk pesanan ambil di tempat." },
          { status: 400 }
        );
      }
    } else if (!buktiBayar) {
      return NextResponse.json(
        { error: "Unggah bukti transfer atau pembayaran QRIS terlebih dahulu." },
        { status: 400 }
      );
    }

    const updated = await prisma.pesananOnline.update({
      where: { id_pesanan: idPesanan },
      data: {
        metode_pembayaran: metode,
        bukti_bayar: metode === "tunai_ambil" ? null : buktiBayar,
        status_bayar: "menunggu_konfirmasi",
      },
    });

    return NextResponse.json({
      pesanan: {
        ...updated,
        total_bayar: Number(updated.total_bayar),
        biaya_pengantaran: Number(updated.biaya_pengantaran),
      },
    });
  } catch (err) {
    console.error("POST /api/pesanan/[id]/bayar error:", err);
    return NextResponse.json(
      { error: "Gagal mengirim konfirmasi pembayaran. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
