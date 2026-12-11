import { Prisma } from "@prisma/client";
import { getWibTodayDate } from "@/lib/timezone";
import type { FefoAllocationItem } from "@/types/apotek";

/**
 * Mengalokasikan dan mengurangi stok batch obat berdasarkan metode FEFO
 * (First Expired First Out) di dalam transaksi database yang atomik.
 *
 * Aturan (Bab 4.2.4 & DFD 5.3 / 4.5):
 * - Hanya mengambil batch dengan stok_batch > 0 dan tgl_kedaluwarsa > hari ini.
 * - Diurutkan dari tgl_kedaluwarsa paling dekat (ASC).
 * - Jika 1 batch tidak mencukupi, pengambilan berlanjut ke batch berikutnya.
 * - Setiap pengurangan batch langsung dicatat ke mutasi_stok.
 */
export async function allocateStockFefo(
  tx: Prisma.TransactionClient,
  params: {
    id_obat: number;
    jumlah_diminta: number;
    jenis_mutasi: "penjualan" | "pesanan_online";
    no_referensi: string;
    waktu_mutasi?: Date;
  }
): Promise<FefoAllocationItem[]> {
  const { id_obat, jumlah_diminta, jenis_mutasi, no_referensi } = params;
  const waktu = params.waktu_mutasi ?? new Date();

  if (jumlah_diminta <= 0) {
    throw new Error("Jumlah permintaan stok harus lebih dari 0.");
  }

  // Mulai batas awal hari ini WIB (batch yang sudah kedaluwarsa tidak boleh dijual)
  const today = getWibTodayDate(waktu);

  // Kunci baris batch yang memenuhi syarat dengan FOR UPDATE (mencegah race condition)
  const batches = await tx.$queryRaw<
    Array<{
      id_batch: number;
      no_batch: string;
      tgl_kedaluwarsa: Date;
      harga_beli: Prisma.Decimal;
      stok_batch: number;
    }>
  >`
    SELECT id_batch, no_batch, tgl_kedaluwarsa, harga_beli, stok_batch
    FROM batch_obat
    WHERE id_obat = ${id_obat}
      AND stok_batch > 0
      AND tgl_kedaluwarsa > ${today}
    ORDER BY tgl_kedaluwarsa ASC, id_batch ASC
    FOR UPDATE
  `;

  let sisaKebutuhan = jumlah_diminta;
  const allocations: FefoAllocationItem[] = [];

  for (const batch of batches) {
    if (sisaKebutuhan <= 0) break;

    const ambil = Math.min(batch.stok_batch, sisaKebutuhan);
    const saldoSetelah = batch.stok_batch - ambil;

    await tx.batchObat.update({
      where: { id_batch: batch.id_batch },
      data: { stok_batch: saldoSetelah },
    });

    await tx.mutasiStok.create({
      data: {
        id_batch: batch.id_batch,
        tgl_mutasi: waktu,
        jenis_mutasi,
        jumlah_masuk: 0,
        jumlah_keluar: ambil,
        saldo_batch: saldoSetelah,
        no_referensi,
      },
    });

    allocations.push({
      id_batch: batch.id_batch,
      no_batch: batch.no_batch,
      tgl_kedaluwarsa: batch.tgl_kedaluwarsa,
      harga_beli: Number(batch.harga_beli),
      jumlah_diambil: ambil,
      saldo_setelah: saldoSetelah,
    });

    sisaKebutuhan -= ambil;
  }

  if (sisaKebutuhan > 0) {
    const obat = await tx.obat.findUnique({
      where: { id_obat },
      select: { nama_obat: true },
    });
    const nama = obat?.nama_obat ?? `ID ${id_obat}`;
    throw new Error(
      `Stok aktif (belum kedaluwarsa) untuk "${nama}" tidak mencukupi. Kurang ${sisaKebutuhan} satuan.`
    );
  }

  return allocations;
}
