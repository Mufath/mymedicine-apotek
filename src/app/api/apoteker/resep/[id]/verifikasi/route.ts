import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { getWibTodayDate } from "@/lib/timezone";

interface ItemAdjustment {
  id_detail_pesanan: number;
  jumlah: number;
  status_item: "disetujui" | "disesuaikan" | "ditolak";
}

const ALLOWED_ITEM_STATUS = new Set(["disetujui", "disesuaikan", "ditolak"]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["apoteker"]);
  if (error) return error;

  if (!user.id_pengguna) {
    return NextResponse.json({ error: "Akun apoteker belum terhubung." }, { status: 400 });
  }

  const { id } = await context.params;
  const idResep = Number(id);
  if (!Number.isFinite(idResep)) {
    return NextResponse.json({ error: "ID resep tidak valid." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const keputusan: "disetujui" | "disesuaikan" | "ditolak" = body.keputusan;
    const catatan = String(body.catatan_apoteker ?? "").trim();
    const adjustments: ItemAdjustment[] = Array.isArray(body.items) ? body.items : [];

    if (!["disetujui", "disesuaikan", "ditolak"].includes(keputusan)) {
      return NextResponse.json({ error: "Keputusan verifikasi tidak valid." }, { status: 400 });
    }

    if ((keputusan === "ditolak" || keputusan === "disesuaikan") && catatan.length < 4) {
      return NextResponse.json(
        { error: "Tulis catatan singkat yang ramah untuk pasien atau kasir." },
        { status: 400 }
      );
    }

    const now = new Date();
    const today = getWibTodayDate(now);

    const outcome = await prisma.$transaction(async (tx) => {
      const lockedResepRows = await tx.$queryRaw<
        Array<{ id_resep: number; status_verifikasi: string }>
      >`
        SELECT id_resep, status_verifikasi
        FROM resep
        WHERE id_resep = ${idResep}
        FOR UPDATE
      `;

      const lockedResep = lockedResepRows[0];
      if (!lockedResep) {
        return { error: "Data resep tidak ditemukan.", status: 404 as const };
      }

      if (lockedResep.status_verifikasi !== "menunggu") {
        return {
          error: "Resep ini sudah pernah diverifikasi sebelumnya dan tidak dapat diubah ulang.",
          status: 409 as const,
        };
      }

      const pesanan = await tx.pesananOnline.findFirst({
        where: { id_resep: idResep },
        include: { detail: true },
      });

      if (pesanan && pesanan.status_pesanan !== "menunggu_resep") {
        return {
          error: "Status pesanan tidak lagi menunggu verifikasi resep.",
          status: 409 as const,
        };
      }

      await tx.resep.update({
        where: { id_resep: idResep },
        data: {
          id_pengguna: user.id_pengguna,
          status_verifikasi: keputusan,
          tgl_verifikasi: now,
          catatan_apoteker: catatan || null,
        },
      });

      if (!pesanan) return { error: null, status: 200 as const };

      if (keputusan === "ditolak") {
        await tx.detailPesananOnline.updateMany({
          where: { id_pesanan: pesanan.id_pesanan },
          data: { status_item: "ditolak" },
        });
        await tx.pesananOnline.update({
          where: { id_pesanan: pesanan.id_pesanan },
          data: { status_pesanan: "ditolak" },
        });
        return { error: null, status: 200 as const };
      }

      // Hitung stok aktif per obat untuk memastikan Apoteker tidak meloloskan qty melebihi stok
      const obatIds = [...new Set(pesanan.detail.map((d) => d.id_obat))];
      const batchRows = await tx.batchObat.groupBy({
        by: ["id_obat"],
        where: {
          id_obat: { in: obatIds },
          stok_batch: { gt: 0 },
          tgl_kedaluwarsa: { gt: today },
        },
        _sum: { stok_batch: true },
      });
      const stokMap = new Map(batchRows.map((b) => [b.id_obat, b._sum.stok_batch ?? 0]));

      // disetujui atau disesuaikan
      let subtotalBaru = 0;
      let adaItemAktif = false;

      for (const detail of pesanan.detail) {
        const adj = adjustments.find((a) => a.id_detail_pesanan === detail.id_detail_pesanan);
        const rawQty = adj ? Number(adj.jumlah) : detail.jumlah;
        if (!Number.isFinite(rawQty) || rawQty < 0) {
          throw new Error("VALIDATION:Jumlah item penyesuaian resep tidak valid.");
        }
        const qtyBaru = Math.floor(rawQty);

        if (adj?.status_item !== undefined && !ALLOWED_ITEM_STATUS.has(adj.status_item)) {
          throw new Error("VALIDATION:Status item penyesuaian resep tidak valid.");
        }

        const statusItem =
          adj?.status_item ??
          (qtyBaru === 0
            ? "ditolak"
            : qtyBaru !== detail.jumlah
              ? "disesuaikan"
              : "disetujui");

        const stokAktif = stokMap.get(detail.id_obat) ?? 0;
        if (statusItem !== "ditolak" && qtyBaru > stokAktif) {
          throw new Error(
            `VALIDATION:Jumlah item melebihi stok aktif tersedia (${stokAktif} satuan).`
          );
        }

        const lineSubtotal =
          statusItem === "ditolak" ? 0 : Number(detail.harga_satuan) * qtyBaru;

        if (statusItem !== "ditolak" && qtyBaru > 0) {
          adaItemAktif = true;
          subtotalBaru += lineSubtotal;
        }

        await tx.detailPesananOnline.update({
          where: { id_detail_pesanan: detail.id_detail_pesanan },
          data: {
            jumlah: qtyBaru,
            subtotal: lineSubtotal,
            status_item: statusItem,
          },
        });
      }

      if (!adaItemAktif) {
        await tx.pesananOnline.update({
          where: { id_pesanan: pesanan.id_pesanan },
          data: { status_pesanan: "ditolak", total_bayar: 0 },
        });
        await tx.resep.update({
          where: { id_resep: idResep },
          data: { status_verifikasi: "ditolak" },
        });
        return { error: null, status: 200 as const };
      }

      const totalBaru = subtotalBaru + Number(pesanan.biaya_pengantaran);
      await tx.pesananOnline.update({
        where: { id_pesanan: pesanan.id_pesanan },
        data: {
          total_bayar: totalBaru,
          status_pesanan: "menunggu_bayar",
        },
      });
      return { error: null, status: 200 as const };
    });

    if (outcome.error) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("VALIDATION:")) {
      return NextResponse.json({ error: err.message.slice("VALIDATION:".length) }, { status: 400 });
    }
    console.error("POST /api/apoteker/resep/[id]/verifikasi error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan hasil verifikasi resep." },
      { status: 500 }
    );
  }
}
