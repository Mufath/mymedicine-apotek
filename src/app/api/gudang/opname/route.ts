import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function GET() {
  const { error } = await requireApiRole(["admin_gudang", "pemilik"]);
  if (error) return error;

  const [batches, riwayat] = await Promise.all([
    prisma.batchObat.findMany({
      where: { obat: { status_aktif: 1 } },
      include: {
        obat: {
          select: { id_obat: true, kode_obat: true, nama_obat: true, satuan: true, golongan: true },
        },
      },
      orderBy: [{ obat: { nama_obat: "asc" } }, { tgl_kedaluwarsa: "asc" }],
    }),
    prisma.stokOpname.findMany({
      include: {
        pengguna: { select: { nama_pengguna: true } },
        detail: {
          include: {
            batch: {
              include: { obat: { select: { nama_obat: true, satuan: true } } },
            },
          },
        },
      },
      orderBy: [{ tgl_opname: "desc" }, { id_opname: "desc" }],
      take: 20,
    }),
  ]);

  return NextResponse.json({
    batches: batches.map((b) => ({
      ...b,
      harga_beli: Number(b.harga_beli),
    })),
    riwayat,
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireApiRole(["admin_gudang"]);
  if (error) return error;

  if (!user.id_pengguna) {
    return NextResponse.json({ error: "Akun admin gudang belum terhubung." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const keterangan = String(body.keterangan ?? "").trim() || "Stok opname berkala";
    const items: Array<{ id_batch: number; stok_fisik: number; alasan?: string }> =
      Array.isArray(body.items) ? body.items : [];

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal satu batch yang akan dicatat hasil hitung fisiknya." },
        { status: 400 }
      );
    }

    const now = new Date();
    const refNo = `OPN-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
      now.getDate()
    ).padStart(2, "0")}-${Math.floor(100 + Math.random() * 900)}`;

    const sortedItems = [...items]
      .filter((i) => Number.isFinite(Number(i.id_batch)))
      .sort((a, b) => Number(a.id_batch) - Number(b.id_batch));

    for (const item of sortedItems) {
      const val = Number(item.stok_fisik);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json(
          { error: "Nilai stok fisik tidak valid atau bernilai negatif." },
          { status: 400 }
        );
      }
    }

    const opname = await prisma.$transaction(async (tx) => {
      const header = await tx.stokOpname.create({
        data: {
          id_pengguna: user.id_pengguna!,
          tgl_opname: now,
          keterangan,
        },
      });

      for (const item of sortedItems) {
        const idBatch = Number(item.id_batch);
        const lockedRows = await tx.$queryRaw<
          Array<{ id_batch: number; stok_batch: number }>
        >`
          SELECT id_batch, stok_batch
          FROM batch_obat
          WHERE id_batch = ${idBatch}
          FOR UPDATE
        `;
        const batch = lockedRows[0];
        if (!batch) continue;

        const stokFisik = Math.max(0, Math.floor(Number(item.stok_fisik)));
        const selisih = stokFisik - batch.stok_batch;

        await tx.detailStokOpname.create({
          data: {
            id_opname: header.id_opname,
            id_batch: batch.id_batch,
            stok_sistem: batch.stok_batch,
            stok_fisik: stokFisik,
            selisih,
            alasan: item.alasan ? String(item.alasan).trim() : null,
          },
        });

        if (selisih !== 0) {
          await tx.batchObat.update({
            where: { id_batch: batch.id_batch },
            data: { stok_batch: stokFisik },
          });

          await tx.mutasiStok.create({
            data: {
              id_batch: batch.id_batch,
              tgl_mutasi: now,
              jenis_mutasi: "opname",
              jumlah_masuk: selisih > 0 ? selisih : 0,
              jumlah_keluar: selisih < 0 ? Math.abs(selisih) : 0,
              saldo_batch: stokFisik,
              no_referensi: refNo,
            },
          });
        }
      }

      return header;
    });

    return NextResponse.json({ opname }, { status: 201 });
  } catch (err) {
    console.error("POST /api/gudang/opname error:", err);
    return NextResponse.json({ error: "Gagal menyimpan stok opname." }, { status: 500 });
  }
}
