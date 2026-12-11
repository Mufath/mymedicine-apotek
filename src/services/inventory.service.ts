import { prisma } from "@/lib/prisma";
import { getWibMonthsFromToday, getWibTodayDate } from "@/lib/timezone";

/**
 * Mengambil daftar obat aktif yang total stok aktif (belum kedaluwarsa) berada di bawah stok_minimum.
 * Perbaikan audit Bab 4.2.4: batch kedaluwarsa (tgl_kedaluwarsa <= CURDATE()) tidak boleh dihitung stok aktif!
 */
export async function getLowStockMedicines() {
  const today = getWibTodayDate();

  const medicines = await prisma.obat.findMany({
    where: { status_aktif: 1 },
    include: {
      kategori: { select: { nama_kategori: true } },
      batch_obat: {
        where: { stok_batch: { gt: 0 }, tgl_kedaluwarsa: { gt: today } },
        orderBy: { tgl_kedaluwarsa: "asc" },
      },
    },
    orderBy: { nama_obat: "asc" },
  });

  return medicines
    .map((o) => {
      const stok_aktif = o.batch_obat.reduce((sum, b) => sum + b.stok_batch, 0);
      return {
        id_obat: o.id_obat,
        kode_obat: o.kode_obat,
        nama_obat: o.nama_obat,
        satuan: o.satuan,
        harga_beli: Number(o.harga_beli),
        harga_jual: Number(o.harga_jual),
        stok_minimum: o.stok_minimum,
        stok_aktif,
        kekurangan: Math.max(0, o.stok_minimum - stok_aktif),
      };
    })
    .filter((o) => o.stok_aktif < o.stok_minimum)
    .sort((a, b) => b.kekurangan - a.kekurangan);
}

/**
 * Ringkasan lengkap persediaan, stok minimum, hampir kedaluwarsa (<= 3 bulan),
 * dan batch kedaluwarsa wajib karantina untuk halaman Persediaan & Kedaluwarsa.
 */
export async function getInventoryOverview() {
  const today = getWibTodayDate();
  const threeMonths = getWibMonthsFromToday(3);

  const medicines = await prisma.obat.findMany({
    where: { status_aktif: 1 },
    include: {
      kategori: { select: { id_kategori: true, nama_kategori: true } },
      batch_obat: { orderBy: { tgl_kedaluwarsa: "asc" } },
    },
    orderBy: { kode_obat: "asc" },
  });

  let totalNilaiAktif = 0;
  let totalUnitAktif = 0;
  let jumlahStokMin = 0;
  let jumlahHampirExp = 0;
  let jumlahKarantina = 0;
  let jumlahAman = 0;

  const items = medicines.map((o) => {
    const activeBatches = o.batch_obat.filter(
      (b) => b.stok_batch > 0 && new Date(b.tgl_kedaluwarsa) > today
    );
    const expiredBatches = o.batch_obat.filter(
      (b) => b.stok_batch > 0 && new Date(b.tgl_kedaluwarsa) <= today
    );
    const expiringSoon = activeBatches.filter(
      (b) => new Date(b.tgl_kedaluwarsa) <= threeMonths
    );

    const stokAktif = activeBatches.reduce((s, b) => s + b.stok_batch, 0);
    const stokKarantina = expiredBatches.reduce((s, b) => s + b.stok_batch, 0);
    const nilaiAktif = activeBatches.reduce(
      (s, b) => s + b.stok_batch * Number(b.harga_beli),
      0
    );

    totalNilaiAktif += nilaiAktif;
    totalUnitAktif += stokAktif;

    const isLow = stokAktif < o.stok_minimum;
    const isExpSoon = expiringSoon.length > 0;
    const hasExpired = expiredBatches.length > 0;

    if (isLow) jumlahStokMin++;
    if (isExpSoon) jumlahHampirExp += expiringSoon.length;
    if (hasExpired) jumlahKarantina += expiredBatches.length;
    if (!isLow && !isExpSoon && !hasExpired) jumlahAman++;

    const nearestBatch = activeBatches[0] ?? expiredBatches[0] ?? o.batch_obat[0] ?? null;

    let status: "kedaluwarsa" | "di_bawah_min" | "hampir_exp" | "aman" = "aman";
    if (stokAktif === 0 && hasExpired) status = "kedaluwarsa";
    else if (isLow) status = "di_bawah_min";
    else if (isExpSoon) status = "hampir_exp";

    return {
      id_obat: o.id_obat,
      kode_obat: o.kode_obat,
      nama_obat: o.nama_obat,
      kategori: o.kategori.nama_kategori,
      golongan: o.golongan,
      satuan: o.satuan,
      harga_beli: Number(o.harga_beli),
      harga_jual: Number(o.harga_jual),
      stok_minimum: o.stok_minimum,
      stok_aktif: stokAktif,
      stok_karantina: stokKarantina,
      nilai_aktif: nilaiAktif,
      batch_terdekat: nearestBatch
        ? {
            id_batch: nearestBatch.id_batch,
            no_batch: nearestBatch.no_batch,
            tgl_kedaluwarsa: nearestBatch.tgl_kedaluwarsa,
            stok_batch: nearestBatch.stok_batch,
          }
        : null,
      jumlah_batch_aktif: activeBatches.length,
      has_expired: hasExpired,
      is_exp_soon: isExpSoon,
      is_low: isLow,
      status,
      batches: o.batch_obat.map((b) => ({
        id_batch: b.id_batch,
        no_batch: b.no_batch,
        tgl_kedaluwarsa: b.tgl_kedaluwarsa,
        harga_beli: Number(b.harga_beli),
        stok_batch: b.stok_batch,
        is_expired: new Date(b.tgl_kedaluwarsa) <= today,
        is_exp_soon:
          new Date(b.tgl_kedaluwarsa) > today &&
          new Date(b.tgl_kedaluwarsa) <= threeMonths,
      })),
    };
  });

  const totalSku = items.length;
  const persenSehat = totalSku > 0 ? Math.round((jumlahAman / totalSku) * 100) : 100;

  return {
    ringkasan: {
      total_nilai_aktif: totalNilaiAktif,
      total_unit_aktif: totalUnitAktif,
      total_sku: totalSku,
      jumlah_aman: jumlahAman,
      jumlah_stok_min: jumlahStokMin,
      jumlah_hampir_exp: jumlahHampirExp,
      jumlah_karantina: jumlahKarantina,
      persen_sehat: persenSehat,
    },
    items,
  };
}
