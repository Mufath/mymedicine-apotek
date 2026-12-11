"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Printer, ReceiptText, Search, X } from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { formatMetodeBayar, formatRupiah, formatTanggalWaktu } from "@/lib/format";

interface SaleRow {
  id_penjualan: number;
  no_struk: string;
  tgl_penjualan: string;
  metode_bayar: string;
  total_bayar: number;
  jumlah_bayar: number;
  kembalian: number;
  kasir: { nama_pengguna: string };
  pelanggan: { nama_pelanggan: string } | null;
  detail: Array<{
    id_detail_penjualan: number;
    jumlah: number;
    harga_satuan: number;
    subtotal: number;
    obat: { nama_obat: string; satuan: string };
    batch: { no_batch: string };
  }>;
}

export function RiwayatKasirClient({
  userName,
  role,
}: {
  userName: string;
  role: "kasir" | "pemilik";
}) {
  const [rows, setRows] = useState<SaleRow[]>([]);
  const [q, setQ] = useState("");
  const [printSale, setPrintSale] = useState<SaleRow | null>(null);
  const [printMode, setPrintMode] = useState<"struk" | "etiket">("struk");

  useEffect(() => {
    fetch("/api/kasir/penjualan?limit=100")
      .then((r) => r.json())
      .then((d) => setRows(Array.isArray(d.items) ? d.items : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!printSale) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPrintSale(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [printSale]);

  const filtered = rows.filter(
    (r) =>
      r.no_struk.toLowerCase().includes(q.toLowerCase()) ||
      (r.pelanggan?.nama_pelanggan ?? "Umum").toLowerCase().includes(q.toLowerCase())
  );

  const rekapMetode = useMemo(() => {
    const totals = { tunai: 0, debit: 0, qris: 0, grand: 0 };
    for (const r of filtered) {
      if (r.metode_bayar === "tunai") totals.tunai += r.total_bayar;
      else if (r.metode_bayar === "debit") totals.debit += r.total_bayar;
      else if (r.metode_bayar === "qris") totals.qris += r.total_bayar;
      totals.grand += r.total_bayar;
    }
    return totals;
  }, [filtered]);

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Riwayat Struk Kasir"
      subtitle="Daftar seluruh transaksi penjualan langsung di apotek beserta rincian nomor batch obat."
    >
      <div className="no-print">
        <div className="mb-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
            <p className="text-xs font-bold text-[#525C6A]">Total Kasir ({filtered.length} struk)</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-[#212121]">
              {formatRupiah(rekapMetode.grand)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
            <p className="text-xs font-bold text-[#525C6A]">Tunai</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-[#006B3B]">
              {formatRupiah(rekapMetode.tunai)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
            <p className="text-xs font-bold text-[#525C6A]">Kartu Debit</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-[#1E40AF]">
              {formatRupiah(rekapMetode.debit)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
            <p className="text-xs font-bold text-[#525C6A]">QRIS</p>
            <p className="tabular-nums mt-1 text-lg font-extrabold text-[#92400E]">
              {formatRupiah(rekapMetode.qris)}
            </p>
          </div>
        </div>

        <div className="relative mb-5 max-w-md">
          <label htmlFor="cari-struk" className="sr-only">
            Cari nomor struk atau nama pelanggan
          </label>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525C6A]" />
          <input
            id="cari-struk"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nomor struk atau nama pelanggan..."
            className="w-full rounded-xl border border-[#D1D5DB] bg-white py-2.5 pl-11 pr-4 text-sm font-medium outline-none focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20"
          />
        </div>

        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-3xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#525C6A]">
              Belum ada riwayat transaksi yang sesuai.
            </div>
          ) : (
            filtered.map((s) => (
              <div
                key={s.id_penjualan}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBFBF3] text-[#006B3B]">
                      <ReceiptText className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="tabular-nums text-sm font-extrabold text-[#212121]">{s.no_struk}</p>
                      <p className="text-xs text-[#525C6A]">
                        {formatTanggalWaktu(s.tgl_penjualan)} |{" "}
                        {s.pelanggan?.nama_pelanggan ?? "Pelanggan umum"} | Kasir:{" "}
                        {s.kasir.nama_pengguna}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-right">
                      <span className="rounded-full bg-[#EBFBF3] px-2.5 py-0.5 text-xs font-bold text-[#006B3B]">
                        {formatMetodeBayar(s.metode_bayar)}
                      </span>
                      <p className="tabular-nums mt-1 text-base font-extrabold text-[#006B3B]">
                        {formatRupiah(s.total_bayar)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPrintMode("struk");
                        setPrintSale(s);
                      }}
                      className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Cetak Ulang Struk</span>
                    </button>
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-[#F4F6F9] p-3 text-xs">
                  {s.detail.map((d) => (
                    <div key={d.id_detail_penjualan} className="flex justify-between gap-2 py-0.5">
                      <span>
                        {d.obat.nama_obat} ({d.jumlah} {d.obat.satuan.toLowerCase()} | Batch{" "}
                        {d.batch.no_batch})
                      </span>
                      <span className="tabular-nums font-bold">{formatRupiah(d.subtotal)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Cetak Ulang Struk Thermal */}
      {printSale && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cetak ulang struk transaksi"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 print:static print:block print:bg-white print:p-0"
          onClick={() => setPrintSale(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="print-only-container animate-modal-pop max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="no-print mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#212121]">Pratinjau Cetak Ulang Struk</h3>
              <button
                type="button"
                onClick={() => setPrintSale(null)}
                aria-label="Tutup pratinjau struk"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="no-print mb-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintMode("struk")}
                className={`flex-1 rounded-xl py-2 text-xs font-bold transition-colors ${
                  printMode === "struk"
                    ? "bg-[#0F766E] text-white"
                    : "border border-[#E2E8F0] bg-[#F6F8F7] text-[#475569]"
                }`}
              >
                Struk Pembayaran
              </button>
              <button
                type="button"
                onClick={() => setPrintMode("etiket")}
                className={`flex-1 rounded-xl py-2 text-xs font-bold transition-colors ${
                  printMode === "etiket"
                    ? "bg-[#0F766E] text-white"
                    : "border border-[#E2E8F0] bg-[#F6F8F7] text-[#475569]"
                }`}
              >
                Etiket Obat (PMK 73/2016)
              </button>
            </div>

            {printMode === "struk" ? (
            <div className="print-receipt rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F4F6F9] p-5 text-xs print:border-0 print:bg-white">
              <div className="text-center">
                <p className="text-base font-extrabold text-[#212121]">MYMEDICINE SURABAYA</p>
                <p className="text-xs text-[#525C6A]">Jl. Mulyorejo No. 10, Surabaya</p>
                <p className="tabular-nums mt-1 font-bold text-[#212121]">{printSale.no_struk}</p>
                <p className="text-xs text-[#525C6A]">
                  {formatTanggalWaktu(printSale.tgl_penjualan)} | Kasir: {printSale.kasir.nama_pengguna}
                </p>
              </div>
              <div className="my-4 space-y-2 border-y border-dashed border-[#D1D5DB] py-3">
                {printSale.detail.map((d) => (
                  <div key={d.id_detail_penjualan} className="flex justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#212121]">{d.obat.nama_obat}</p>
                      <p className="tabular-nums text-[11px] text-[#525C6A]">
                        {d.jumlah} {d.obat.satuan.toLowerCase()} × {formatRupiah(d.harga_satuan)} (Batch{" "}
                        {d.batch.no_batch})
                      </p>
                    </div>
                    <span className="tabular-nums font-bold">{formatRupiah(d.subtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-extrabold text-[#212121]">
                  <span>Total ({formatMetodeBayar(printSale.metode_bayar)})</span>
                  <span className="tabular-nums">{formatRupiah(printSale.total_bayar)}</span>
                </div>
                <div className="flex justify-between text-[#525C6A]">
                  <span>Dibayar</span>
                  <span className="tabular-nums">{formatRupiah(printSale.jumlah_bayar)}</span>
                </div>
                <div className="flex justify-between font-bold text-[#006B3B]">
                  <span>Kembalian</span>
                  <span className="tabular-nums">{formatRupiah(printSale.kembalian)}</span>
                </div>
              </div>
            </div>
            ) : (
              <div className="space-y-3">
                {printSale.detail.map((d) => (
                  <div
                    key={d.id_detail_penjualan}
                    className="print-receipt rounded-2xl border-2 border-[#0F766E] bg-white p-4 text-xs"
                  >
                    <div className="border-b border-[#CBD5E1] pb-2 text-center">
                      <p className="text-xs font-extrabold text-[#0F766E]">APOTEK MYMEDICINE SURABAYA</p>
                      <p className="text-[11px] text-[#475569]">
                        Jl. Mulyorejo No. 10, Surabaya | APJ: apt. Javier Fabian Yowita, S.Farm
                      </p>
                    </div>
                    <div className="mt-2 flex justify-between text-[11px] text-[#475569]">
                      <span>No: {printSale.no_struk}</span>
                      <span>{formatTanggalWaktu(printSale.tgl_penjualan)}</span>
                    </div>
                    <p className="mt-1 font-bold text-[#0F172A]">
                      Pasien: {printSale.pelanggan?.nama_pelanggan ?? "Pelanggan Umum"}
                    </p>
                    <div className="my-2.5 rounded-xl bg-[#F6F8F7] p-2.5 text-center">
                      <p className="text-sm font-extrabold text-[#0F172A]">{d.obat.nama_obat}</p>
                      <p className="mt-0.5 text-[11px] text-[#475569]">
                        Jumlah: {d.jumlah} {d.obat.satuan.toLowerCase()} | Batch {d.batch.no_batch}
                      </p>
                      <p className="mt-1.5 font-extrabold text-[#0B554C]">
                        Aturan Pakai: 3 × 1 sehari sesudah makan / sesuai petunjuk Apoteker
                      </p>
                    </div>
                    <p className="text-center text-[11px] font-semibold text-[#475569]">
                      Semoga Lekas Sembuh — Simpan di tempat sejuk &amp; kering
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="no-print mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-primary flex-1 gap-2 rounded-xl py-3 text-sm"
              >
                <Printer className="h-4 w-4" />
                <span>{printMode === "etiket" ? "Cetak Etiket Obat" : "Cetak Struk"}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintSale(null)}
                className="btn-secondary rounded-xl px-5 py-3 text-sm"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
