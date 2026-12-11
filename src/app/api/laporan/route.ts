import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { getWibDateRange, getWibDateString, getWibTodayDate } from "@/lib/timezone";

export async function GET(req: NextRequest) {
  const { error } = await requireApiRole(["pemilik", "admin_gudang"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const startParam = searchParams.get("start");
  const endParam = searchParams.get("end");

  const { start, end } = getWibDateRange(startParam, endParam);
  const today = getWibTodayDate();

  const [posSales, onlineOrders, penerimaan, returList, obatAll, expiredBatches] = await Promise.all([
    prisma.penjualan.findMany({
      where: { tgl_penjualan: { gte: start, lte: end } },
      include: {
        kasir: { select: { nama_pengguna: true } },
        detail: {
          include: {
            obat: { select: { id_obat: true, kode_obat: true, nama_obat: true, satuan: true, golongan: true } },
            batch: { select: { no_batch: true, harga_beli: true } },
          },
        },
      },
      orderBy: { tgl_penjualan: "asc" },
    }),
    prisma.pesananOnline.findMany({
      where: {
        tgl_pesanan: { gte: start, lte: end },
        status_bayar: "lunas",
        status_pesanan: { notIn: ["batal", "ditolak"] },
      },
      include: {
        pelanggan: { select: { nama_pelanggan: true } },
        detail: {
          where: { status_item: { not: "ditolak" } },
          include: {
            obat: { select: { id_obat: true, kode_obat: true, nama_obat: true, satuan: true, golongan: true, harga_beli: true } },
            batch: { select: { no_batch: true, harga_beli: true } },
          },
        },
      },
      orderBy: { tgl_pesanan: "asc" },
    }),
    prisma.penerimaanBarang.findMany({
      where: { tgl_terima: { gte: start, lte: end } },
      include: {
        pesanan_pembelian: { include: { supplier: true } },
        detail: {
          include: {
            batch: { include: { obat: { select: { nama_obat: true, satuan: true } } } },
          },
        },
      },
      orderBy: { tgl_terima: "desc" },
    }),
    prisma.returPembelian.findMany({
      where: { tgl_retur: { gte: start, lte: end } },
      include: {
        penerimaan: {
          include: { pesanan_pembelian: { include: { supplier: true } } },
        },
        detail: {
          include: {
            batch: { select: { harga_beli: true } },
          },
        },
      },
    }),
    prisma.obat.findMany({
      where: { status_aktif: 1 },
      include: {
        kategori: true,
        batch_obat: {
          where: { stok_batch: { gt: 0 }, tgl_kedaluwarsa: { gt: today } },
        },
      },
      orderBy: { nama_obat: "asc" },
    }),
    prisma.batchObat.findMany({
      where: { stok_batch: { gt: 0 }, tgl_kedaluwarsa: { lte: today } },
      select: { stok_batch: true, harga_beli: true },
    }),
  ]);

  let totalOmzetPos = 0;
  let totalOmzetOnline = 0;
  let totalOngkir = 0;
  let totalHpp = 0;

  const metodeMap = new Map<string, { metode: string; total: number; transaksi: number }>();
  const addMetode = (metode: string, amount: number) => {
    const cur = metodeMap.get(metode) ?? { metode, total: 0, transaksi: 0 };
    cur.total += amount;
    cur.transaksi += 1;
    metodeMap.set(metode, cur);
  };

  const dailyMap = new Map<string, { tanggal: string; pos: number; online: number; total: number; hpp: number; transaksi: number }>();
  const terlarisMap = new Map<number, { id_obat: number; kode_obat: string; nama_obat: string; satuan: string; golongan: string; qty_terjual: number; omzet: number; hpp: number }>();

  const transaksiRows: Array<{
    tanggal: string;
    no_ref: string;
    kanal: "Kasir" | "Online";
    metode: string;
    omzet: number;
    hpp: number;
    laba: number;
  }> = [];

  for (const s of posSales) {
    const omzet = Number(s.total_bayar);
    let hpp = 0;
    for (const d of s.detail) {
      const lineHpp = Number(d.batch.harga_beli) * d.jumlah;
      hpp += lineHpp;
      const cur = terlarisMap.get(d.id_obat) ?? {
        id_obat: d.id_obat,
        kode_obat: d.obat.kode_obat,
        nama_obat: d.obat.nama_obat,
        satuan: d.obat.satuan,
        golongan: d.obat.golongan,
        qty_terjual: 0,
        omzet: 0,
        hpp: 0,
      };
      cur.qty_terjual += d.jumlah;
      cur.omzet += Number(d.subtotal);
      cur.hpp += lineHpp;
      terlarisMap.set(d.id_obat, cur);
    }

    totalOmzetPos += omzet;
    totalHpp += hpp;
    addMetode(s.metode_bayar, omzet);

    const dateKey = getWibDateString(s.tgl_penjualan);
    const day = dailyMap.get(dateKey) ?? { tanggal: dateKey, pos: 0, online: 0, total: 0, hpp: 0, transaksi: 0 };
    day.pos += omzet;
    day.total += omzet;
    day.hpp += hpp;
    day.transaksi += 1;
    dailyMap.set(dateKey, day);

    transaksiRows.push({
      tanggal: s.tgl_penjualan.toISOString(),
      no_ref: s.no_struk,
      kanal: "Kasir",
      metode: s.metode_bayar,
      omzet,
      hpp,
      laba: omzet - hpp,
    });
  }

  for (const o of onlineOrders) {
    const omzetProduk = o.detail.reduce((acc, d) => acc + Number(d.subtotal), 0);
    let hpp = 0;
    for (const d of o.detail) {
      const unitCost = d.batch ? Number(d.batch.harga_beli) : Number(d.obat.harga_beli);
      const lineHpp = unitCost * d.jumlah;
      hpp += lineHpp;
      const cur = terlarisMap.get(d.id_obat) ?? {
        id_obat: d.id_obat,
        kode_obat: d.obat.kode_obat,
        nama_obat: d.obat.nama_obat,
        satuan: d.obat.satuan,
        golongan: d.obat.golongan,
        qty_terjual: 0,
        omzet: 0,
        hpp: 0,
      };
      cur.qty_terjual += d.jumlah;
      cur.omzet += Number(d.subtotal);
      cur.hpp += lineHpp;
      terlarisMap.set(d.id_obat, cur);
    }

    const ongkir = Number(o.biaya_pengantaran);
    totalOmzetOnline += omzetProduk;
    totalOngkir += ongkir;
    totalHpp += hpp;
    addMetode(o.metode_pembayaran ?? "transfer", omzetProduk + ongkir);

    const dateKey = getWibDateString(o.tgl_pesanan);
    const day = dailyMap.get(dateKey) ?? { tanggal: dateKey, pos: 0, online: 0, total: 0, hpp: 0, transaksi: 0 };
    day.online += omzetProduk;
    day.total += omzetProduk;
    day.hpp += hpp;
    day.transaksi += 1;
    dailyMap.set(dateKey, day);

    transaksiRows.push({
      tanggal: o.tgl_pesanan.toISOString(),
      no_ref: o.no_pesanan,
      kanal: "Online",
      metode: o.metode_pembayaran ?? "transfer",
      omzet: omzetProduk,
      hpp,
      laba: omzetProduk - hpp,
    });
  }

  const totalOmzet = totalOmzetPos + totalOmzetOnline;
  const totalLabaKotor = totalOmzet - totalHpp;
  const marginPersen = totalOmzet > 0 ? Math.round((totalLabaKotor / totalOmzet) * 1000) / 10 : 0;

  // Pembelian per supplier
  const supplierMap = new Map<number, { id_supplier: number; nama_supplier: string; jumlah_faktur: number; total_nilai: number; total_unit: number }>();
  const fakturRows = penerimaan.map((p) => {
    const nilai = p.detail.reduce((acc, d) => acc + Number(d.harga_beli) * d.jumlah_diterima, 0);
    const unit = p.detail.reduce((acc, d) => acc + d.jumlah_diterima, 0);
    const sup = p.pesanan_pembelian.supplier;
    const cur = supplierMap.get(sup.id_supplier) ?? {
      id_supplier: sup.id_supplier,
      nama_supplier: sup.nama_supplier,
      jumlah_faktur: 0,
      total_nilai: 0,
      total_unit: 0,
    };
    cur.jumlah_faktur += 1;
    cur.total_nilai += nilai;
    cur.total_unit += unit;
    supplierMap.set(sup.id_supplier, cur);
    return {
      id_penerimaan: p.id_penerimaan,
      no_faktur: p.no_faktur,
      no_po: p.pesanan_pembelian.no_po,
      nama_supplier: sup.nama_supplier,
      tgl_terima: p.tgl_terima.toISOString(),
      total_unit: unit,
      total_nilai: nilai,
    };
  });

  let totalReturPembelian = 0;
  for (const r of returList) {
    const nilaiRetur = r.detail.reduce(
      (acc, d) => acc + d.jumlah_retur * Number(d.batch.harga_beli),
      0
    );
    const unitRetur = r.detail.reduce((acc, d) => acc + d.jumlah_retur, 0);
    totalReturPembelian += nilaiRetur;
    const sup = r.penerimaan.pesanan_pembelian.supplier;
    const cur = supplierMap.get(sup.id_supplier);
    if (cur) {
      cur.total_nilai = Math.max(0, cur.total_nilai - nilaiRetur);
      cur.total_unit = Math.max(0, cur.total_unit - unitRetur);
    }
  }

  // Nilai aset persediaan aktif & karantina ED
  const nilaiKarantinaEd = expiredBatches.reduce(
    (acc, b) => acc + b.stok_batch * Number(b.harga_beli),
    0
  );
  const persediaanRows = obatAll.map((o) => {
    const stokAktif = o.batch_obat.reduce((acc, b) => acc + b.stok_batch, 0);
    const nilaiAset = o.batch_obat.reduce((acc, b) => acc + b.stok_batch * Number(b.harga_beli), 0);
    const potensiJual = stokAktif * Number(o.harga_jual);
    return {
      id_obat: o.id_obat,
      kode_obat: o.kode_obat,
      nama_obat: o.nama_obat,
      kategori: o.kategori.nama_kategori,
      satuan: o.satuan,
      stok_aktif: stokAktif,
      harga_jual: Number(o.harga_jual),
      nilai_aset: nilaiAset,
      potensi_jual: potensiJual,
      estimasi_laba: potensiJual - nilaiAset,
    };
  });

  const totalNilaiAset = persediaanRows.reduce((acc, r) => acc + r.nilai_aset, 0);

  return NextResponse.json({
    periode: { start: getWibDateString(start), end: getWibDateString(end) },
    ringkasan: {
      total_omzet: totalOmzet,
      omzet_pos: totalOmzetPos,
      omzet_online: totalOmzetOnline,
      total_ongkir: totalOngkir,
      total_hpp: totalHpp,
      laba_kotor: totalLabaKotor,
      margin_persen: marginPersen,
      jumlah_transaksi: transaksiRows.length,
      nilai_aset_persediaan: totalNilaiAset,
      nilai_karantina_ed: nilaiKarantinaEd,
      total_retur_pembelian: totalReturPembelian,
    },
    rekap_metode_bayar: Array.from(metodeMap.values()).sort((a, b) => b.total - a.total),
    harian: Array.from(dailyMap.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    transaksi: transaksiRows.sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    terlaris: Array.from(terlarisMap.values())
      .map((t) => ({ ...t, laba: t.omzet - t.hpp }))
      .sort((a, b) => b.qty_terjual - a.qty_terjual),
    pembelian: {
      per_supplier: Array.from(supplierMap.values()).sort((a, b) => b.total_nilai - a.total_nilai),
      faktur: fakturRows,
    },
    persediaan: persediaanRows,
  });
}
