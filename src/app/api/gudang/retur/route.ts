import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { generateRefNumber } from "@/lib/format";

export async function POST(req: NextRequest) {
  const { user, error } = await requireApiRole(["admin_gudang"]);
  if (error) return error;

  if (!user.id_pengguna) {
    return NextResponse.json({ error: "Akun admin gudang belum terhubung." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const idPenerimaan = Number(body.id_penerimaan);
    const alasan = String(body.alasan ?? "").trim();
    const items: Array<{ id_batch: number; jumlah_retur: number }> = Array.isArray(body.items)
      ? body.items
      : [];

    if (!Number.isFinite(idPenerimaan) || alasan.length < 4 || items.length === 0) {
      return NextResponse.json(
        { error: "Pilih penerimaan, isi alasan retur, dan tentukan jumlah batch yang diretur." },
        { status: 400 }
      );
    }

    const validItems = items.filter((i) => Number(i.jumlah_retur) > 0);
    if (validItems.length === 0) {
      return NextResponse.json({ error: "Jumlah retur harus lebih dari 0." }, { status: 400 });
    }

    const aggregated = new Map<number, number>();
    for (const item of validItems) {
      const idBatch = Number(item.id_batch);
      const qty = Math.floor(Number(item.jumlah_retur));
      if (!Number.isFinite(idBatch) || !Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json({ error: "Jumlah retur harus lebih dari 0." }, { status: 400 });
      }
      aggregated.set(idBatch, (aggregated.get(idBatch) ?? 0) + qty);
    }
    const sortedItems = Array.from(aggregated.entries())
      .map(([id_batch, jumlah_retur]) => ({ id_batch, jumlah_retur }))
      .sort((a, b) => a.id_batch - b.id_batch);

    const noRetur = generateRefNumber("RTR");
    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
      const penerimaan = await tx.penerimaanBarang.findUnique({
        where: { id_penerimaan: idPenerimaan },
        include: {
          detail: true,
          retur: { include: { detail: true } },
        },
      });
      if (!penerimaan) {
        throw new Error("Data penerimaan barang tidak ditemukan.");
      }

      const diterimaPerBatch = new Map<number, number>();
      for (const d of penerimaan.detail) {
        diterimaPerBatch.set(d.id_batch, (diterimaPerBatch.get(d.id_batch) ?? 0) + d.jumlah_diterima);
      }
      const direturPerBatch = new Map<number, number>();
      for (const r of penerimaan.retur) {
        for (const dr of r.detail) {
          direturPerBatch.set(dr.id_batch, (direturPerBatch.get(dr.id_batch) ?? 0) + dr.jumlah_retur);
        }
      }

      const retur = await tx.returPembelian.create({
        data: {
          id_penerimaan: idPenerimaan,
          id_pengguna: user.id_pengguna!,
          no_retur: noRetur,
          tgl_retur: now,
          alasan,
        },
      });

      for (const item of sortedItems) {
        const qtyDiterima = diterimaPerBatch.get(item.id_batch);
        if (qtyDiterima === undefined) {
          throw new Error(`Batch ID ${item.id_batch} bukan bagian dari penerimaan faktur ini.`);
        }
        const sudahDiretur = direturPerBatch.get(item.id_batch) ?? 0;
        if (item.jumlah_retur > qtyDiterima - sudahDiretur) {
          throw new Error(
            `Jumlah retur melebihi sisa jumlah yang diterima pada faktur ini (maks ${Math.max(0, qtyDiterima - sudahDiretur)}).`
          );
        }

        const lockedRows = await tx.$queryRaw<
          Array<{ id_batch: number; no_batch: string; stok_batch: number }>
        >`
          SELECT id_batch, no_batch, stok_batch
          FROM batch_obat
          WHERE id_batch = ${item.id_batch}
          FOR UPDATE
        `;
        const batch = lockedRows[0];
        if (!batch || batch.stok_batch < item.jumlah_retur) {
          throw new Error(
            `Stok batch ${batch?.no_batch ?? item.id_batch} tidak mencukupi untuk diretur.`
          );
        }

        const saldoBaru = batch.stok_batch - item.jumlah_retur;
        await tx.batchObat.update({
          where: { id_batch: batch.id_batch },
          data: { stok_batch: saldoBaru },
        });

        await tx.detailRetur.create({
          data: {
            id_retur: retur.id_retur,
            id_batch: batch.id_batch,
            jumlah_retur: item.jumlah_retur,
          },
        });

        await tx.mutasiStok.create({
          data: {
            id_batch: batch.id_batch,
            tgl_mutasi: now,
            jenis_mutasi: "retur_pembelian",
            jumlah_masuk: 0,
            jumlah_keluar: item.jumlah_retur,
            saldo_batch: saldoBaru,
            no_referensi: noRetur,
          },
        });
      }

      return tx.returPembelian.findUnique({
        where: { id_retur: retur.id_retur },
        include: {
          penerimaan: { include: { pesanan_pembelian: { include: { supplier: true } } } },
          detail: {
            include: {
              batch: { include: { obat: { select: { nama_obat: true, satuan: true } } } },
            },
          },
        },
      });
    });

    return NextResponse.json({ retur: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mencatat retur pembelian.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
