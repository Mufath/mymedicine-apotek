"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  FileSpreadsheet,
  Package,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { BpomBadge } from "@/components/BpomBadge";
import { SlidingTabs } from "@/components/SlidingTabs";
import {
  formatJenisMutasi,
  formatRupiah,
  formatTanggal,
  formatTanggalWaktu,
} from "@/lib/format";

interface OverviewData {
  summary: {
    total_obat: number;
    stok_aman: number;
    stok_menipis: number;
    hampir_ed: number;
    kedaluwarsa: number;
    nilai_aset_aktif: number;
  };
  medicines: Array<{
    id_obat: number;
    kode_obat: string;
    nama_obat: string;
    golongan: string;
    satuan: string;
    kategori: string;
    stok_aktif: number;
    stok_minimum: number;
    harga_beli: number;
    harga_jual: number;
    ed_terdekat: string | null;
    status_stok: "aman" | "menipis" | "habis";
    batch_aktif_count: number;
    batch_ed_count: number;
  }>;
  expiringBatches: Array<{
    id_batch: number;
    no_batch: string;
    nama_obat: string;
    satuan: string;
    tgl_kedaluwarsa: string;
    stok_batch: number;
    sisa_hari: number;
  }>;
  expiredBatches: Array<{
    id_batch: number;
    no_batch: string;
    nama_obat: string;
    satuan: string;
    tgl_kedaluwarsa: string;
    stok_batch: number;
  }>;
}

interface KartuStokData {
  obat: {
    nama_obat: string;
    kode_obat: string;
    satuan: string;
    batch_obat: Array<{
      id_batch: number;
      no_batch: string;
      tgl_kedaluwarsa: string;
      stok_batch: number;
      harga_beli: number;
    }>;
  };
  mutasi: Array<{
    id_mutasi: number;
    tgl_mutasi: string;
    jenis_mutasi: string;
    jumlah_masuk: number;
    jumlah_keluar: number;
    saldo_batch: number;
    no_referensi: string;
    batch: { no_batch: string };
  }>;
}

export function PersediaanClient({
  userName,
  role,
}: {
  userName: string;
  role: "admin_gudang" | "apoteker" | "pemilik";
}) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [filter, setFilter] = useState<"semua" | "menipis" | "ed" | "karantina">("semua");
  const [search, setSearch] = useState("");
  const [kartuStok, setKartuStok] = useState<KartuStokData | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/gudang/persediaan");
    if (res.ok) {
      setData(await res.json());
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!kartuStok) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setKartuStok(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [kartuStok]);

  async function openKartuStok(idObat: number) {
    const res = await fetch(`/api/gudang/kartu-stok/${idObat}`);
    if (res.ok) {
      setKartuStok(await res.json());
    }
  }

  const summary = data?.summary;
  const totalCount = Math.max(1, summary?.total_obat ?? 1);
  const amanPct = Math.round(((summary?.stok_aman ?? 0) / totalCount) * 100);
  const menipisPct = Math.max(0, 100 - amanPct);

  const q = search.trim().toLowerCase();
  const visibleMedicines = (data?.medicines ?? []).filter((m) => {
    if (filter === "menipis" && m.status_stok === "aman") return false;
    if (q && !m.nama_obat.toLowerCase().includes(q) && !m.kode_obat.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Persediaan & Pemantauan Kedaluwarsa"
      subtitle="Stok aktif selalu mengecualikan obat kedaluwarsa agar produk yang dijual di MyMedicine tetap aman."
      headerRight={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#00874B]" />
            <span>Segarkan</span>
          </button>
          {role === "admin_gudang" && (
            <Link
              href="/gudang/po"
              className="btn-primary gap-1.5 rounded-xl px-4 py-2 text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Surat Pesanan</span>
            </Link>
          )}
        </div>
      }
    >
      {!data ? (
        <div className="h-64 animate-pulse rounded-3xl border border-[#E5E7EB] bg-white" />
      ) : (
        <div className="space-y-6">
          {/* Clean White E-Commerce KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Nilai Aset Stok Aktif</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EBFBF3] text-[#00874B]">
                  <Package className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-extrabold text-[#212121]">
                {formatRupiah(summary?.nilai_aset_aktif ?? 0)}
              </p>
              <p className="mt-1 text-xs font-semibold text-[#00874B]">
                {summary?.total_obat ?? 0} produk aktif tercatat
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Stok Menipis</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
                  <AlertTriangle className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-extrabold text-[#212121]">
                {summary?.stok_menipis ?? 0} obat
              </p>
              <p className="mt-1 text-xs font-semibold text-[#92400E]">Di bawah batas minimum</p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Hampir Kedaluwarsa (&lt; 90 hari)</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFEDD5] text-[#9A3412]">
                  <Clock className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-extrabold text-[#212121]">
                {summary?.hampir_ed ?? 0} batch
              </p>
              <p className="mt-1 text-xs font-semibold text-[#9A3412]">Diprioritaskan terjual duluan</p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Karantina Kedaluwarsa</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#B91C1C]">
                  <AlertTriangle className="h-5 w-5" />
                </span>
              </div>
              <p className="tabular-nums mt-2 text-2xl font-extrabold text-[#212121]">
                {summary?.kedaluwarsa ?? 0} batch
              </p>
              <p className="mt-1 text-xs font-semibold text-[#B91C1C]">Otomatis diblokir dari penjualan</p>
            </div>
          </div>

          {/* 1-Strip Stock Health Bar */}
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-[#212121]">Komposisi Kesehatan Stok</p>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#00874B]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#00874B]" />
                  Aman ({summary?.stok_aman ?? 0})
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#92400E]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                  Perlu Restok ({summary?.stok_menipis ?? 0})
                </span>
              </div>
            </div>
            <div className="mt-3 flex h-3.5 overflow-hidden rounded-full bg-[#F4F6F9]">
              <div
                style={{ width: `${amanPct}%` }}
                className="bg-[#00874B] transition-all duration-500"
              />
              <div
                style={{ width: `${menipisPct}%` }}
                className="bg-[#F59E0B] transition-all duration-500"
              />
            </div>
          </section>

          {/* Filter Tabs + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SlidingTabs
              ariaLabel="Filter status persediaan"
              value={filter}
              onChange={(v) => setFilter(v as typeof filter)}
              items={[
                { id: "semua", label: `Semua Obat (${data.medicines.length})` },
                {
                  id: "menipis",
                  label: `Perlu Restok (${data.medicines.filter((m) => m.status_stok !== "aman").length})`,
                },
                { id: "ed", label: `Hampir Kedaluwarsa (${data.expiringBatches.length})` },
                { id: "karantina", label: `Karantina (${data.expiredBatches.length})` },
              ]}
            />

            {filter !== "ed" && filter !== "karantina" && (
              <div className="relative w-full sm:w-64">
                <label htmlFor="cari-stok" className="sr-only">
                  Cari obat di persediaan
                </label>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525C6A]" />
                <input
                  id="cari-stok"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau kode obat..."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pl-10 pr-3 text-xs font-medium outline-none focus:border-[#00874B]"
                />
              </div>
            )}
          </div>

          {/* Content by Tab */}
          <div key={filter} className="animate-panel-in">
            {filter === "ed" ? (
              <div className="space-y-3">
                {data.expiringBatches.map((b) => (
                  <div
                    key={b.id_batch}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FDE68A] bg-white p-4 shadow-2xs"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-[#212121]">{b.nama_obat}</p>
                      <p className="text-xs text-[#525C6A]">
                        Batch <strong>{b.no_batch}</strong> | Kedaluwarsa{" "}
                        <strong>{formatTanggal(b.tgl_kedaluwarsa)}</strong>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="rounded-full bg-[#FFEDD5] px-3 py-1 text-xs font-bold text-[#9A3412]">
                        Sisa {b.sisa_hari} hari
                      </span>
                      <p className="tabular-nums mt-1 text-xs font-bold text-[#212121]">
                        Sisa {b.stok_batch} {b.satuan.toLowerCase()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : filter === "karantina" ? (
              <div className="space-y-3">
                {data.expiredBatches.map((b) => (
                  <div
                    key={b.id_batch}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECACA] bg-white p-4 shadow-2xs"
                  >
                    <div>
                      <p className="text-sm font-extrabold text-[#212121]">{b.nama_obat}</p>
                      <p className="text-xs text-[#991B1B]">
                        Batch <strong>{b.no_batch}</strong> | Kedaluwarsa{" "}
                        {formatTanggal(b.tgl_kedaluwarsa)} (tidak dapat dijual)
                      </p>
                    </div>
                    <span className="tabular-nums rounded-full bg-[#FEE2E2] px-3 py-1 text-xs font-bold text-[#B91C1C]">
                      {b.stok_batch} {b.satuan.toLowerCase()} dikarantina
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] bg-[#F4F6F9] text-[#525C6A]">
                      <tr>
                        <th className="px-5 py-3.5 font-extrabold">Obat &amp; Golongan</th>
                        <th className="px-4 py-3.5 font-extrabold">Stok Aktif</th>
                        <th className="px-4 py-3.5 font-extrabold">Kedaluwarsa Terdekat</th>
                        <th className="px-4 py-3.5 font-extrabold">Harga Jual</th>
                        <th className="px-5 py-3.5 text-right font-extrabold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {visibleMedicines.map((m) => {
                        const pct = Math.min(
                          100,
                          Math.round((m.stok_aktif / Math.max(1, m.stok_minimum * 2)) * 100)
                        );
                        return (
                          <tr
                            key={m.id_obat}
                            className={m.status_stok !== "aman" ? "bg-[#FFFBEB]/60" : ""}
                          >
                            <td className="px-5 py-3.5">
                              <p className="text-sm font-extrabold text-[#212121]">{m.nama_obat}</p>
                              <div className="mt-1 flex items-center gap-2">
                                <span className="text-xs font-semibold text-[#525C6A]">
                                  {m.kode_obat}
                                </span>
                                <BpomBadge golongan={m.golongan} compact />
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <span className="tabular-nums text-sm font-extrabold text-[#212121]">
                                  {m.stok_aktif}
                                </span>
                                <span className="text-xs text-[#525C6A]">
                                  / min {m.stok_minimum} {m.satuan.toLowerCase()}
                                </span>
                              </div>
                              <div className="mt-1.5 h-2 w-28 overflow-hidden rounded-full bg-[#E5E7EB]">
                                <div
                                  style={{ width: `${pct}%` }}
                                  className={`h-full rounded-full ${
                                    m.status_stok === "aman" ? "bg-[#00874B]" : "bg-[#F59E0B]"
                                  }`}
                                />
                              </div>
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-[#525C6A]">
                              {m.ed_terdekat ? formatTanggal(m.ed_terdekat, true) : "Tidak ada batch"}
                            </td>
                            <td className="tabular-nums px-4 py-3.5 font-extrabold text-[#00874B]">
                              {formatRupiah(m.harga_jual)}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => openKartuStok(m.id_obat)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#EBFBF3] px-3 py-1.5 text-xs font-bold text-[#006B3B] transition-colors hover:bg-[#D1FAE5]"
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5" />
                                <span>Kartu Stok</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Kartu Stok & Daftar Batch */}
      {kartuStok && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-kartu-stok"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-[2px]"
          onClick={() => setKartuStok(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#00874B]">{kartuStok.obat.kode_obat}</p>
                <h3 id="judul-kartu-stok" className="text-lg font-extrabold text-[#212121]">
                  Kartu Stok {kartuStok.obat.nama_obat}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setKartuStok(null)}
                aria-label="Tutup kartu stok"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {kartuStok.obat.batch_obat.map((b) => (
                <div key={b.id_batch} className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6F9] p-3 text-xs">
                  <div className="flex justify-between font-extrabold">
                    <span>Batch {b.no_batch}</span>
                    <span className="tabular-nums text-[#00874B]">
                      {b.stok_batch} {kartuStok.obat.satuan.toLowerCase()}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#525C6A]">
                    Kedaluwarsa: {formatTanggal(b.tgl_kedaluwarsa)} | Harga Beli: {formatRupiah(b.harga_beli)}
                  </p>
                </div>
              ))}
            </div>

            <h4 className="mt-5 text-xs font-extrabold uppercase tracking-wide text-[#525C6A]">
              Riwayat Keluar-Masuk Stok Terbaru
            </h4>
            <div className="mt-2 space-y-2">
              {kartuStok.mutasi.length === 0 ? (
                <p className="text-xs text-[#525C6A]">Belum ada riwayat perubahan stok.</p>
              ) : (
                kartuStok.mutasi.map((m) => (
                  <div
                    key={m.id_mutasi}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F1F5F9] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#212121]">
                        {formatJenisMutasi(m.jenis_mutasi)} ({m.no_referensi})
                      </p>
                      <p className="text-xs text-[#525C6A]">
                        {formatTanggalWaktu(m.tgl_mutasi)} | Batch {m.batch.no_batch}
                      </p>
                    </div>
                    <div className="tabular-nums text-right font-extrabold">
                      {m.jumlah_masuk > 0 && (
                        <span className="text-[#15803D]">+{m.jumlah_masuk}</span>
                      )}
                      {m.jumlah_keluar > 0 && (
                        <span className="text-[#B91C1C]">-{m.jumlah_keluar}</span>
                      )}
                      <span className="ml-2 text-[#525C6A]">Saldo {m.saldo_batch}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
