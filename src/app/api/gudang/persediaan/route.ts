import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/rbac";
import { getInventoryOverview } from "@/services/inventory.service";

export async function GET() {
  const { error } = await requireApiRole(["admin_gudang", "apoteker", "pemilik"]);
  if (error) return error;

  try {
    const overview = await getInventoryOverview();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const medicines = overview.items.map((m) => ({
      id_obat: m.id_obat,
      kode_obat: m.kode_obat,
      nama_obat: m.nama_obat,
      golongan: m.golongan,
      satuan: m.satuan,
      kategori: m.kategori,
      stok_aktif: m.stok_aktif,
      stok_minimum: m.stok_minimum,
      harga_beli: m.harga_beli,
      harga_jual: m.harga_jual,
      ed_terdekat: m.batch_terdekat ? new Date(m.batch_terdekat.tgl_kedaluwarsa).toISOString() : null,
      status_stok: (m.stok_aktif <= 0
        ? "habis"
        : m.is_low
          ? "menipis"
          : "aman") as "aman" | "menipis" | "habis",
      batch_aktif_count: m.jumlah_batch_aktif,
      batch_ed_count: m.batches.filter((b) => b.is_expired && b.stok_batch > 0).length,
    }));

    const expiringBatches = overview.items.flatMap((m) =>
      m.batches
        .filter((b) => b.is_exp_soon && b.stok_batch > 0)
        .map((b) => {
          const ed = new Date(b.tgl_kedaluwarsa);
          const sisaHari = Math.max(
            0,
            Math.ceil((ed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
          );
          return {
            id_batch: b.id_batch,
            no_batch: b.no_batch,
            nama_obat: m.nama_obat,
            satuan: m.satuan,
            tgl_kedaluwarsa: ed.toISOString(),
            stok_batch: b.stok_batch,
            sisa_hari: sisaHari,
          };
        })
    );

    const expiredBatches = overview.items.flatMap((m) =>
      m.batches
        .filter((b) => b.is_expired && b.stok_batch > 0)
        .map((b) => ({
          id_batch: b.id_batch,
          no_batch: b.no_batch,
          nama_obat: m.nama_obat,
          satuan: m.satuan,
          tgl_kedaluwarsa: new Date(b.tgl_kedaluwarsa).toISOString(),
          stok_batch: b.stok_batch,
        }))
    );

    const summary = {
      total_obat: overview.ringkasan.total_sku,
      stok_aman: overview.ringkasan.jumlah_aman,
      stok_menipis: overview.ringkasan.jumlah_stok_min,
      hampir_ed: overview.ringkasan.jumlah_hampir_exp,
      kedaluwarsa: overview.ringkasan.jumlah_karantina,
      nilai_aset_aktif: overview.ringkasan.total_nilai_aktif,
    };

    return NextResponse.json({
      ...overview,
      summary,
      medicines,
      expiringBatches,
      expiredBatches,
    });
  } catch (err) {
    console.error("GET /api/gudang/persediaan error:", err);
    return NextResponse.json({ error: "Gagal memuat data persediaan." }, { status: 500 });
  }
}
