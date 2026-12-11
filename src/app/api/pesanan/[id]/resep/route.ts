import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

function isTrustedResepUrl(url: string): boolean {
  return (
    url.startsWith("/api/uploads/resep/") ||
    url.startsWith("https://res.cloudinary.com/")
  );
}

/**
 * Mengizinkan pelanggan mengunggah ulang foto resep saat pesanan berstatus `ditolak`
 * agar tidak mengalami dead-end harus membuat pesanan dari nol.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  if (!user.id_pelanggan) {
    return NextResponse.json({ error: "Profil pelanggan belum terhubung." }, { status: 400 });
  }

  const { id } = await context.params;
  const idPesanan = Number(id);
  if (!Number.isFinite(idPesanan)) {
    return NextResponse.json({ error: "ID pesanan tidak valid." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const fotoResep = String(body.foto_resep ?? "").trim();
    const namaPasien = body.nama_pasien ? String(body.nama_pasien).trim() : "";
    const namaDokter = body.nama_dokter ? String(body.nama_dokter).trim() : "";

    if (!fotoResep || !isTrustedResepUrl(fotoResep)) {
      return NextResponse.json(
        { error: "Unggah foto resep yang valid terlebih dahulu." },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<
        Array<{
          id_pesanan: number;
          id_pelanggan: number;
          id_resep: number | null;
          status_pesanan: string;
        }>
      >`
        SELECT id_pesanan, id_pelanggan, id_resep, status_pesanan
        FROM pesanan_online
        WHERE id_pesanan = ${idPesanan}
        FOR UPDATE
      `;

      const pesanan = lockedRows[0];
      if (!pesanan || pesanan.id_pelanggan !== user.id_pelanggan) {
        return { error: "Pesanan tidak ditemukan.", status: 404 as const };
      }

      if (pesanan.status_pesanan !== "ditolak" || !pesanan.id_resep) {
        return {
          error: "Unggah ulang resep hanya tersedia untuk pesanan resep yang ditolak.",
          status: 400 as const,
        };
      }

      await tx.resep.update({
        where: { id_resep: pesanan.id_resep },
        data: {
          foto_resep: fotoResep,
          ...(namaPasien ? { nama_pasien: namaPasien } : {}),
          ...(namaDokter ? { nama_dokter: namaDokter } : {}),
          status_verifikasi: "menunggu",
          tgl_verifikasi: null,
          catatan_apoteker: null,
          id_pengguna: null,
        },
      });

      const details = await tx.detailPesananOnline.findMany({
        where: { id_pesanan: pesanan.id_pesanan },
      });

      let subtotalBaru = 0;
      for (const d of details) {
        if (d.jumlah > 0) {
          const lineTotal = Number(d.harga_satuan) * d.jumlah;
          subtotalBaru += lineTotal;
          await tx.detailPesananOnline.update({
            where: { id_detail_pesanan: d.id_detail_pesanan },
            data: { status_item: "diterima", subtotal: lineTotal },
          });
        }
      }

      const fullPesanan = await tx.pesananOnline.findUnique({
        where: { id_pesanan: pesanan.id_pesanan },
        select: { biaya_pengantaran: true },
      });

      const totalBaru = subtotalBaru + Number(fullPesanan?.biaya_pengantaran ?? 0);
      await tx.pesananOnline.update({
        where: { id_pesanan: pesanan.id_pesanan },
        data: {
          status_pesanan: "menunggu_resep",
          total_bayar: totalBaru,
        },
      });

      return { error: null, status: 200 as const };
    });

    if (updated.error) {
      return NextResponse.json({ error: updated.error }, { status: updated.status });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/pesanan/[id]/resep error:", err);
    return NextResponse.json(
      { error: "Gagal mengirim ulang foto resep." },
      { status: 500 }
    );
  }
}
