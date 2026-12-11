"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  Printer,
  TrendingUp,
  Wallet,
  Package,
  BarChart3,
  Award,
} from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { SlidingTabs } from "@/components/SlidingTabs";
import {
  formatMetodeBayar,
  formatRupiah,
  formatTanggal,
  formatTanggalWaktu,
} from "@/lib/format";
import { getWibDateString } from "@/lib/timezone";

interface LaporanPayload {
  periode: { start: string; end: string };
  ringkasan: {
    total_omzet: number;
    omzet_pos: number;
    omzet_online: number;
    total_ongkir: number;
    total_hpp: number;
    laba_kotor: number;
    margin_persen: number;
    jumlah_transaksi: number;
    nilai_aset_persediaan: number;
    nilai_karantina_ed: number;
    total_retur_pembelian: number;
  };
  rekap_metode_bayar: Array<{ metode: string; total: number; transaksi: number }>;
  harian: Array<{
    tanggal: string;
    pos: number;
    online: number;
    total: number;
    hpp: number;
    transaksi: number;
  }>;
  transaksi: Array<{
    tanggal: string;
    no_ref: string;
    kanal: "Kasir" | "Online";
    metode: string;
    omzet: number;
    hpp: number;
    laba: number;
  }>;
  terlaris: Array<{
    id_obat: number;
    kode_obat: string;
    nama_obat: string;
    satuan: string;
    qty_terjual: number;
    omzet: number;
    hpp: number;
    laba: number;
  }>;
  pembelian: {
    per_supplier: Array<{
      id_supplier: number;
      nama_supplier: string;
      jumlah_faktur: number;
      total_nilai: number;
      total_unit: number;
    }>;
    faktur: Array<{
      id_penerimaan: number;
      no_faktur: string;
      no_po: string;
      nama_supplier: string;
      tgl_terima: string;
      total_unit: number;
      total_nilai: number;
    }>;
  };
  persediaan: Array<{
    id_obat: number;
    kode_obat: string;
    nama_obat: string;
    kategori: string;
    satuan: string;
    stok_aktif: number;
    harga_jual: number;
    nilai_aset: number;
    potensi_jual: number;
    estimasi_laba: number;
  }>;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function LaporanClient({
  userName,
  role,
}: {
  userName: string;
  role: "pemilik" | "admin_gudang";
}) {
  const [data, setData] = useState<LaporanPayload | null>(null);
  const [tab, setTab] = useState<"penjualan" | "pembelian" | "terlaris" | "persediaan">(
    "penjualan"
  );
  const [start, setStart] = useState(() => {
    const d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    return getWibDateString(d);
  });
  const [end, setEnd] = useState(() => getWibDateString());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  function applyPresetDays(days: number | "month") {
    const todayStr = getWibDateString();
    setEnd(todayStr);
    if (days === "month") {
      setStart(`${todayStr.slice(0, 8)}01`);
      return;
    }
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    setStart(getWibDateString(startDate));
  }

  const loadReport = useCallback(async () => {
    const res = await fetch(`/api/laporan?start=${start}&end=${end}`);
    if (res.ok) setData(await res.json());
  }, [start, end]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  function downloadCsv() {
    if (!data) return;
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (tab === "penjualan") {
      headers = ["Tanggal", "No Referensi", "Kanal", "Metode", "Omzet", "Harga Modal", "Laba Kotor"];
      rows = data.transaksi.map((t) => [
        formatTanggalWaktu(t.tanggal),
        t.no_ref,
        t.kanal,
        formatMetodeBayar(t.metode),
        t.omzet,
        t.hpp,
        t.laba,
      ]);
    } else if (tab === "pembelian") {
      headers = ["No Faktur", "No Surat Pesanan", "Pemasok", "Tanggal Terima", "Total Unit", "Total Nilai"];
      rows = data.pembelian.faktur.map((f) => [
        f.no_faktur,
        f.no_po,
        f.nama_supplier,
        formatTanggal(f.tgl_terima),
        f.total_unit,
        f.total_nilai,
      ]);
    } else if (tab === "terlaris") {
      headers = ["Kode", "Nama Obat", "Terjual", "Satuan", "Omzet", "Laba Kotor"];
      rows = data.terlaris.map((i) => [
        i.kode_obat,
        i.nama_obat,
        i.qty_terjual,
        i.satuan,
        i.omzet,
        i.laba,
      ]);
    } else {
      headers = ["Nama Obat", "Kategori", "Stok Aktif", "Nilai Aset Modal", "Potensi Jual", "Estimasi Laba"];
      rows = data.persediaan.map((p) => [
        p.nama_obat,
        p.kategori,
        p.stok_aktif,
        p.nilai_aset,
        p.potensi_jual,
        p.estimasi_laba,
      ]);
    }

    const csv = "\uFEFF" + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-mymedicine-${tab}-${start}-sd-${end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const maxDaily = Math.max(1, ...(data?.harian.map((h) => h.total) ?? [1]));
  const maxQty = Math.max(1, ...(data?.terlaris.map((t) => t.qty_terjual) ?? [1]));
  const activeDayDetail = data?.harian.find((h) => h.tanggal === selectedDay) ?? null;

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Laporan Bisnis & Laba Kotor"
      subtitle="Ringkasan omzet kasir dan online MyMedicine, harga modal aktual, pembelian pemasok, serta nilai stok."
      headerRight={
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadCsv}
            className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5 text-[#00874B]" />
            <span>Unduh CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary gap-1.5 rounded-xl px-4 py-2 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak PDF</span>
          </button>
        </div>
      }
    >
      {/* Kop Cetak PDF (Hanya muncul saat print) */}
      <div className="mb-4 hidden border-b border-[#E5E7EB] pb-3 print:block">
        <p className="text-base font-extrabold text-[#212121]">
          LAPORAN MANAJERIAL APOTEK MYMEDICINE
        </p>
        <p className="text-xs text-[#525C6A]">
          Periode: {formatTanggal(start)} s.d. {formatTanggal(end)} | Dicetak oleh: {userName}
        </p>
      </div>

      {/* Periode Filter & Gliding Tabs */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
        <SlidingTabs
          ariaLabel="Jenis laporan"
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
          items={[
            { id: "penjualan", label: "Laporan Penjualan" },
            { id: "pembelian", label: "Pembelian Pemasok" },
            { id: "terlaris", label: "Obat Terlaris" },
            { id: "persediaan", label: "Persediaan & Laba" },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white p-1 text-xs">
            <button
              type="button"
              onClick={() => applyPresetDays(0)}
              className="rounded-lg px-2.5 py-1 font-bold text-[#525C6A] hover:bg-[#EBFBF3] hover:text-[#006B3B]"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => applyPresetDays(7)}
              className="rounded-lg px-2.5 py-1 font-bold text-[#525C6A] hover:bg-[#EBFBF3] hover:text-[#006B3B]"
            >
              7 Hari
            </button>
            <button
              type="button"
              onClick={() => applyPresetDays(30)}
              className="rounded-lg px-2.5 py-1 font-bold text-[#525C6A] hover:bg-[#EBFBF3] hover:text-[#006B3B]"
            >
              30 Hari
            </button>
            <button
              type="button"
              onClick={() => applyPresetDays("month")}
              className="rounded-lg px-2.5 py-1 font-bold text-[#525C6A] hover:bg-[#EBFBF3] hover:text-[#006B3B]"
            >
              Bulan Ini
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs">
            <input
              aria-label="Tanggal mulai"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="bg-transparent font-bold outline-none"
            />
            <span className="text-[#525C6A]">s.d.</span>
            <input
              aria-label="Tanggal akhir"
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="bg-transparent font-bold outline-none"
            />
          </div>
        </div>
      </div>

      {!data ? (
        <div className="h-64 animate-pulse rounded-3xl border border-[#E5E7EB] bg-white" />
      ) : (
        <div className="space-y-6">
          {/* 4 Clean White KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Total Omzet</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EBFBF3] text-[#00874B]">
                  <Wallet className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-extrabold text-[#212121]">
                {formatRupiah(data.ringkasan.total_omzet)}
              </p>
              <p className="mt-1 text-xs font-semibold text-[#00874B]">
                {data.ringkasan.jumlah_transaksi} transaksi lunas
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Laba Kotor Aktual</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
                  <TrendingUp className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-extrabold text-[#212121]">
                {formatRupiah(data.ringkasan.laba_kotor)}
              </p>
              <p className="mt-1 text-xs font-semibold text-[#92400E]">
                Margin {data.ringkasan.margin_persen}% (Modal {formatRupiah(data.ringkasan.total_hpp)})
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Kasir vs Online</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1E40AF]">
                  <BarChart3 className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-lg font-extrabold text-[#212121]">
                Kasir {formatRupiah(data.ringkasan.omzet_pos)}
              </p>
              <p className="tabular-nums mt-1 text-xs font-bold text-[#1E40AF]">
                Online {formatRupiah(data.ringkasan.omzet_online)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Nilai Aset Stok</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFEDD5] text-[#9A3412]">
                  <Package className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-extrabold text-[#212121]">
                {formatRupiah(data.ringkasan.nilai_aset_persediaan)}
              </p>
              <p className="mt-1 text-xs font-semibold text-[#9A3412]">
                Aktif | Karantina ED: {formatRupiah(data.ringkasan.nilai_karantina_ed)}
              </p>
            </div>
          </div>

          {/* Rekap Kas per Metode Bayar & Info Ongkir/Retur */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#212121]">
                Rekap Penerimaan per Metode Pembayaran
              </p>
              <div className="flex flex-wrap gap-3 text-xs text-[#525C6A]">
                <span>
                  Ongkir Online: <strong className="text-[#212121]">{formatRupiah(data.ringkasan.total_ongkir)}</strong>
                </span>
                <span>
                  Retur Pemasok: <strong className="text-[#B91C1C]">{formatRupiah(data.ringkasan.total_retur_pembelian)}</strong>
                </span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {data.rekap_metode_bayar.length === 0 ? (
                <span className="text-xs text-[#525C6A]">Belum ada transaksi pada periode ini.</span>
              ) : (
                data.rekap_metode_bayar.map((m) => (
                  <div
                    key={m.metode}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F4F6F9] px-3.5 py-2 text-xs"
                  >
                    <span className="font-bold text-[#525C6A]">{formatMetodeBayar(m.metode)}: </span>
                    <span className="tabular-nums font-extrabold text-[#006B3B]">
                      {formatRupiah(m.total)}
                    </span>
                    <span className="ml-1 text-[11px] text-[#525C6A]">({m.transaksi}×)</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div key={tab} className="animate-panel-in">
            {/* Tab 1: Penjualan + Touch-Friendly Bar Chart */}
            {tab === "penjualan" && (
              <div className="space-y-6">
                <section className="rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-[#212121]">
                        Tren Omzet Harian (Kasir &amp; Online)
                      </h2>
                      <p className="text-xs text-[#525C6A]">
                        Klik atau arahkan kursor pada batang untuk melihat rincian tanggal dan jumlah transaksi.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#EBFBF3] px-3 py-1 text-xs font-bold text-[#006B3B]">
                      Sorotan Laba: {formatRupiah(data.ringkasan.laba_kotor)} ({data.ringkasan.margin_persen}%)
                    </span>
                  </div>

                  {activeDayDetail && (
                    <div className="animate-panel-in mt-3 inline-flex flex-wrap items-center gap-3 rounded-xl bg-[#F4F6F9] px-3.5 py-2 text-xs font-bold text-[#212121]">
                      <span>{formatTanggal(activeDayDetail.tanggal)}</span>
                      <span className="text-[#00874B]">{formatRupiah(activeDayDetail.total)}</span>
                      <span className="text-[#525C6A]">{activeDayDetail.transaksi} transaksi</span>
                    </div>
                  )}

                  {data.harian.length === 0 ? (
                    <p className="mt-6 text-center text-xs text-[#525C6A]">
                      Belum ada transaksi pada rentang tanggal yang dipilih.
                    </p>
                  ) : (
                    <div className="mt-6 flex h-56 items-end gap-3 overflow-x-auto pb-2 pt-8">
                      {data.harian.map((h) => {
                        const heightPct = Math.max(12, Math.round((h.total / maxDaily) * 100));
                        const active = selectedDay === h.tanggal;
                        return (
                          <button
                            key={h.tanggal}
                            type="button"
                            onMouseEnter={() => setSelectedDay(h.tanggal)}
                            onClick={() => setSelectedDay(active ? null : h.tanggal)}
                            aria-label={`${formatTanggal(h.tanggal)}: ${formatRupiah(h.total)}, ${h.transaksi} transaksi`}
                            className="relative flex h-full min-w-[54px] flex-1 flex-col items-center justify-end rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006B3B]"
                          >
                            {active && (
                              <div className="absolute -top-8 z-10 whitespace-nowrap rounded-xl bg-[#212121] px-2.5 py-1 text-[11px] font-bold text-white shadow-lg">
                                {formatRupiah(h.total)}
                              </div>
                            )}
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`w-10 rounded-t-xl transition-all duration-200 ${
                                active ? "bg-[#065F46] scale-105" : "bg-[#00874B] hover:bg-[#00723F]"
                              }`}
                            />
                            <span className="mt-2 text-[11px] font-bold text-[#525C6A]">
                              {formatTanggal(h.tanggal, true).slice(0, 6)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E5E7EB] bg-[#F4F6F9] text-[#525C6A]">
                        <tr>
                          <th className="px-5 py-3.5 font-extrabold">Waktu &amp; Referensi</th>
                          <th className="px-4 py-3.5 font-extrabold">Kanal</th>
                          <th className="px-4 py-3.5 font-extrabold">Omzet</th>
                          <th className="px-4 py-3.5 font-extrabold">Harga Modal</th>
                          <th className="px-5 py-3.5 text-right font-extrabold">Laba Kotor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {data.transaksi.map((t) => (
                          <tr key={t.no_ref}>
                            <td className="px-5 py-3">
                              <p className="tabular-nums font-extrabold text-[#212121]">{t.no_ref}</p>
                              <p className="text-xs text-[#525C6A]">
                                {formatTanggalWaktu(t.tanggal)}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                  t.kanal === "Kasir"
                                    ? "bg-[#FEF3C7] text-[#92400E]"
                                    : "bg-[#DBEAFE] text-[#1E40AF]"
                                }`}
                              >
                                {t.kanal} ({formatMetodeBayar(t.metode)})
                              </span>
                            </td>
                            <td className="tabular-nums px-4 py-3 font-bold">
                              {formatRupiah(t.omzet)}
                            </td>
                            <td className="tabular-nums px-4 py-3 text-[#525C6A]">
                              {formatRupiah(t.hpp)}
                            </td>
                            <td className="tabular-nums px-5 py-3 text-right font-extrabold text-[#00874B]">
                              {formatRupiah(t.laba)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* Tab 2: Pembelian Pemasok (Ringkasan + Tabel Faktur!) */}
            {tab === "pembelian" && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  {data.pembelian.per_supplier.map((s) => (
                    <div
                      key={s.id_supplier}
                      className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs"
                    >
                      <p className="text-sm font-extrabold text-[#212121]">{s.nama_supplier}</p>
                      <p className="mt-1 text-xs text-[#525C6A]">
                        {s.jumlah_faktur} faktur diterima | {s.total_unit} satuan obat
                      </p>
                      <p className="tabular-nums mt-3 text-xl font-extrabold text-[#00874B]">
                        {formatRupiah(s.total_nilai)}
                      </p>
                    </div>
                  ))}
                </div>

                {data.pembelian.faktur.length === 0 ? (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#525C6A]">
                    Belum ada faktur penerimaan barang pada periode ini.
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
                    <div className="border-b border-[#E5E7EB] px-5 py-3.5">
                      <h2 className="text-sm font-extrabold text-[#212121]">
                        Daftar Faktur Penerimaan Barang
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E5E7EB] bg-[#F4F6F9] text-[#525C6A]">
                          <tr>
                            <th className="px-5 py-3 font-extrabold">No. Faktur &amp; Pesanan</th>
                            <th className="px-4 py-3 font-extrabold">Pemasok</th>
                            <th className="px-4 py-3 font-extrabold">Tanggal Terima</th>
                            <th className="px-4 py-3 text-right font-extrabold">Total Unit</th>
                            <th className="px-5 py-3 text-right font-extrabold">Nilai Pembelian</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9]">
                          {data.pembelian.faktur.map((f) => (
                            <tr key={f.id_penerimaan}>
                              <td className="px-5 py-3">
                                <p className="tabular-nums font-extrabold text-[#212121]">
                                  {f.no_faktur}
                                </p>
                                <p className="text-xs text-[#525C6A]">{f.no_po}</p>
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#212121]">
                                {f.nama_supplier}
                              </td>
                              <td className="px-4 py-3 text-[#525C6A]">
                                {formatTanggal(f.tgl_terima)}
                              </td>
                              <td className="tabular-nums px-4 py-3 text-right font-bold">
                                {f.total_unit}
                              </td>
                              <td className="tabular-nums px-5 py-3 text-right font-extrabold text-[#00874B]">
                                {formatRupiah(f.total_nilai)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Obat Terlaris */}
            {tab === "terlaris" && (
              <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-[#F59E0B]" />
                  <h2 className="text-base font-extrabold text-[#212121]">
                    Peringkat Obat Terlaris Periode Ini
                  </h2>
                </div>
                <div className="mt-5 space-y-4">
                  {data.terlaris.map((item, idx) => {
                    const pct = Math.max(8, Math.round((item.qty_terjual / maxQty) * 100));
                    return (
                      <div key={item.id_obat} className="rounded-2xl bg-[#F4F6F9] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-extrabold text-[#212121]">
                            #{idx + 1} {item.nama_obat}
                          </span>
                          <span className="tabular-nums font-extrabold text-[#00874B]">
                            {item.qty_terjual} {item.satuan.toLowerCase()} | Omzet{" "}
                            {formatRupiah(item.omzet)} | Laba {formatRupiah(item.laba)}
                          </span>
                        </div>
                        <div className="mt-2 h-3 overflow-hidden rounded-full bg-white">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#00874B] transition-all duration-300"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tab 4: Persediaan dan Laba */}
            {tab === "persediaan" && (
              <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] bg-[#F4F6F9] text-[#525C6A]">
                      <tr>
                        <th className="px-5 py-3.5 font-extrabold">Nama Obat</th>
                        <th className="px-4 py-3.5 font-extrabold">Stok Aktif</th>
                        <th className="px-4 py-3.5 font-extrabold">Nilai Aset (Modal)</th>
                        <th className="px-4 py-3.5 font-extrabold">Potensi Jual</th>
                        <th className="px-5 py-3.5 text-right font-extrabold">Estimasi Laba</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {data.persediaan.map((p) => (
                        <tr key={p.id_obat}>
                          <td className="px-5 py-3">
                            <p className="font-extrabold text-[#212121]">{p.nama_obat}</p>
                            <p className="text-xs text-[#525C6A]">{p.kategori}</p>
                          </td>
                          <td className="tabular-nums px-4 py-3 font-bold">
                            {p.stok_aktif} {p.satuan.toLowerCase()}
                          </td>
                          <td className="tabular-nums px-4 py-3">{formatRupiah(p.nilai_aset)}</td>
                          <td className="tabular-nums px-4 py-3">{formatRupiah(p.potensi_jual)}</td>
                          <td className="tabular-nums px-5 py-3 text-right font-extrabold text-[#00874B]">
                            {formatRupiah(p.estimasi_laba)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </StaffShell>
  );
}
