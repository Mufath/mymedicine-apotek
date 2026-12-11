import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { getWibDateString, getWibTodayDate } from "@/lib/timezone";

interface ReceiveLineInput {
  id_detail_po: number;
  no_batch: string;
  tgl_kedaluwarsa: string;
  jumlah_diterima: number;
  harga_beli: number;
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireApiRole(["admin_gudang"]);
  if (error) return error;

  if (!user.id_pengguna) {
    return NextResponse.json({ error: "Akun admin gudang belum terhubung." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const idPo = Number(body.id_po);
    const noFaktur = String(body.no_faktur ?? "").trim();
    const tglFaktur = body.tgl_faktur ? new Date(body.tgl_faktur) : new Date();
    const items: ReceiveLineInput[] = Array.isArray(body.items) ? body.items : [];

    if (!Number.isFinite(idPo) || !noFaktur || items.length === 0 || Number.isNaN(tglFaktur.getTime())) {
      return NextResponse.json(
        { error: "Isi nomor faktur supplier dan minimal satu barang yang diterima." },
        { status: 400 }
      );
    }

    const today = getWibTodayDate();
    const validLines = items.filter((i) => Number(i.jumlah_diterima) > 0);
    if (validLines.length === 0) {
      return NextResponse.json(
        { error: "Masukkan jumlah barang diterima lebih dari 0." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const lockedPo = await tx.$queryRaw<Array<{ id_po: number; status_po: string }>>`
        SELECT id_po, status_po
        FROM pesanan_pembelian
        WHERE id_po = ${idPo}
        FOR UPDATE
      `;

      const poHeader = lockedPo[0];
      if (!poHeader || !["dikirim", "diterima_sebagian"].includes(poHeader.status_po)) {
        throw new Error(
          "PO ini tidak dalam status dikirim/diterima sebagian sehingga belum dapat menerima barang."
        );
      }

      const poDetails = await tx.detailPesananPembelian.findMany({
        where: { id_po: idPo },
        include: { detail_penerimaan: true },
      });
      const detailMap = new Map(poDetails.map((d) => [d.id_detail_po, d]));
      const sudahDiterimaMap = new Map<number, number>(
        poDetails.map((d) => [
          d.id_detail_po,
          d.detail_penerimaan.reduce((acc, p) => acc + p.jumlah_diterima, 0),
        ])
      );

      const now = new Date();
      const penerimaan = await tx.penerimaanBarang.create({
        data: {
          id_po: poHeader.id_po,
          id_pengguna: user.id_pengguna!,
          no_faktur: noFaktur,
          tgl_faktur: tglFaktur,
          tgl_terima: now,
        },
      });

      for (const line of validLines) {
        const idDetailPo = Number(line.id_detail_po);
        const detailPo = detailMap.get(idDetailPo);
        if (!detailPo) {
          throw new Error("Baris item PO tidak valid.");
        }
        const noBatch = String(line.no_batch ?? "").trim().toUpperCase();
        const ed = new Date(line.tgl_kedaluwarsa);
        const qty = Math.floor(Number(line.jumlah_diterima));
        const hargaBeli = Number(line.harga_beli);

        if (!noBatch) {
          throw new Error("Nomor batch wajib diisi untuk setiap obat yang diterima.");
        }
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error("Jumlah diterima harus bilangan bulat lebih dari 0.");
        }
        if (!Number.isFinite(hargaBeli) || hargaBeli <= 0) {
          throw new Error(`Harga beli batch ${noBatch} harus lebih dari 0.`);
        }
        if (Number.isNaN(ed.getTime()) || ed <= today) {
          throw new Error(
            `Tanggal kedaluwarsa batch ${noBatch} harus lebih dari hari ini.`
          );
        }

        const totalSudah = sudahDiterimaMap.get(idDetailPo) ?? 0;
        if (totalSudah + qty > detailPo.jumlah_pesan) {
          throw new Error(
            `Jumlah diterima (${totalSudah + qty}) melebihi sisa pesanan PO (${detailPo.jumlah_pesan}) untuk item terkait.`
          );
        }
        sudahDiterimaMap.set(idDetailPo, totalSudah + qty);

        const existingRows = await tx.$queryRaw<
          Array<{
            id_batch: number;
            tgl_kedaluwarsa: Date;
            harga_beli: Prisma.Decimal;
            stok_batch: number;
          }>
        >`
          SELECT id_batch, tgl_kedaluwarsa, harga_beli, stok_batch
          FROM batch_obat
          WHERE id_obat = ${detailPo.id_obat} AND no_batch = ${noBatch}
          FOR UPDATE
        `;
        const existingBatch = existingRows[0];

        let batchId: number;
        let saldoBaru: number;

        if (existingBatch) {
          const existingEdStr = getWibDateString(new Date(existingBatch.tgl_kedaluwarsa));
          const inputEdStr = getWibDateString(ed);
          if (existingEdStr !== inputEdStr || Number(existingBatch.harga_beli) !== hargaBeli) {
            throw new Error(
              `Batch ${noBatch} sudah terdaftar dengan ED/harga beli berbeda. Gunakan nomor batch faktur baru agar HPP historis dan tanggal kedaluwarsa tidak tertimpa.`
            );
          }

          saldoBaru = existingBatch.stok_batch + qty;
          await tx.batchObat.update({
            where: { id_batch: existingBatch.id_batch },
            data: { stok_batch: saldoBaru },
          });
          batchId = existingBatch.id_batch;
        } else {
          saldoBaru = qty;
          const createdBatch = await tx.batchObat.create({
            data: {
              id_obat: detailPo.id_obat,
              no_batch: noBatch,
              tgl_kedaluwarsa: ed,
              harga_beli: hargaBeli,
              stok_batch: qty,
            },
          });
          batchId = createdBatch.id_batch;
        }

        await tx.detailPenerimaan.create({
          data: {
            id_penerimaan: penerimaan.id_penerimaan,
            id_detail_po: detailPo.id_detail_po,
            id_batch: batchId,
            jumlah_diterima: qty,
            harga_beli: hargaBeli,
          },
        });

        await tx.mutasiStok.create({
          data: {
            id_batch: batchId,
            tgl_mutasi: now,
            jenis_mutasi: "pembelian",
            jumlah_masuk: qty,
            jumlah_keluar: 0,
            saldo_batch: saldoBaru,
            no_referensi: noFaktur,
          },
        });
      }

      // Evaluasi status PO: selesai atau diterima_sebagian
      const updatedDetails = await tx.detailPesananPembelian.findMany({
        where: { id_po: poHeader.id_po },
        include: { detail_penerimaan: true },
      });

      const allComplete = updatedDetails.every((d) => {
        const totalDiterima = d.detail_penerimaan.reduce((acc, p) => acc + p.jumlah_diterima, 0);
        return totalDiterima >= d.jumlah_pesan;
      });

      await tx.pesananPembelian.update({
        where: { id_po: poHeader.id_po },
        data: { status_po: allComplete ? "selesai" : "diterima_sebagian" },
      });

      return penerimaan;
    });

    return NextResponse.json({ penerimaan: result }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mencatat penerimaan barang.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
