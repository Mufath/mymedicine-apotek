"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  ShieldAlert,
  Send,
  RefreshCw,
  X,
  Banknote,
  CreditCard,
  QrCode,
} from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { BpomBadge } from "@/components/BpomBadge";
import { formatMetodeBayar, formatRupiah, formatTanggalWaktu } from "@/lib/format";

interface PosObat {
  id_obat: number;
  kode_obat: string;
  nama_obat: string;
  golongan: string;
  satuan: string;
  harga_jual: number;
  stok_aktif: number;
  gambar_url: string;
  no_batch_terdekat: string | null;
  ed_terdekat: string | null;
}

interface PosCartItem extends PosObat {
  jumlah: number;
}

interface ResepFisik {
  id_resep: number;
  nama_pasien: string;
  nama_dokter: string;
  status_verifikasi: string;
  catatan_apoteker: string | null;
}

interface ReceiptData {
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

export function KasirPosClient({ userName }: { userName: string }) {
  const searchRef = useRef<HTMLInputElement>(null);
  const [catalog, setCatalog] = useState<PosObat[]>([]);
  const [pelangganList, setPelangganList] = useState<
    Array<{ id_pelanggan: number; nama_pelanggan: string; telepon: string }>
  >([]);
  const [resepList, setResepList] = useState<ResepFisik[]>([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [selectedPelanggan, setSelectedPelanggan] = useState<string>("");
  const [selectedResepId, setSelectedResepId] = useState<string>("");
  const [metodeBayar, setMetodeBayar] = useState<"tunai" | "debit" | "qris">("tunai");
  const [jumlahBayar, setJumlahBayar] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [printMode, setPrintMode] = useState<"struk" | "etiket">("struk");

  // Modal kirim resep fisik ke Apoteker
  const [rxModalOpen, setRxModalOpen] = useState(false);
  const [rxPasien, setRxPasien] = useState("");
  const [rxDokter, setRxDokter] = useState("");
  const [rxCatatan, setRxCatatan] = useState("");
  const [sendingRx, setSendingRx] = useState(false);
  const [rxError, setRxError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [katRes, pelRes, rxRes] = await Promise.all([
      fetch("/api/katalog"),
      fetch("/api/kasir/penjualan?limit=1&pelanggan=1"),
      fetch("/api/kasir/resep-fisik"),
    ]);
    if (katRes.ok) {
      const d = await katRes.json();
      setCatalog(Array.isArray(d.items) ? d.items : []);
    }
    if (pelRes.ok) {
      const d = await pelRes.json();
      setPelangganList(Array.isArray(d.pelanggan) ? d.pelanggan : []);
    }
    if (rxRes.ok) {
      const d = await rxRes.json();
      setResepList(Array.isArray(d.items) ? d.items : []);
    }
  }, []);

  useEffect(() => {
    loadData();
    searchRef.current?.focus();
  }, [loadData]);

  useEffect(() => {
    if (!receipt && !rxModalOpen) {
      searchRef.current?.focus();
    }
  }, [receipt, rxModalOpen]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (o) =>
        o.nama_obat.toLowerCase().includes(q) || o.kode_obat.toLowerCase().includes(q)
    );
  }, [catalog, search]);

  const totalBayar = useMemo(
    () => cart.reduce((acc, i) => acc + i.harga_jual * i.jumlah, 0),
    [cart]
  );

  const hasObatKeras = useMemo(
    () => cart.some((i) => i.golongan === "keras"),
    [cart]
  );

  const approvedResep = useMemo(
    () => resepList.filter((r) => ["disetujui", "disesuaikan"].includes(r.status_verifikasi)),
    [resepList]
  );

  const uangDiterima = metodeBayar === "tunai" ? Number(jumlahBayar || 0) : totalBayar;
  const kembalian = Math.max(0, uangDiterima - totalBayar);

  const addToCart = useCallback((obat: PosObat) => {
    if (obat.stok_aktif <= 0) return;
    setError(null);
    setCart((prev) => {
      const existing = prev.find((p) => p.id_obat === obat.id_obat);
      if (existing) {
        return prev.map((p) =>
          p.id_obat === obat.id_obat
            ? { ...p, jumlah: Math.min(obat.stok_aktif, p.jumlah + 1) }
            : p
        );
      }
      return [...prev, { ...obat, jumlah: 1 }];
    });
  }, []);

  const handleCheckout = useCallback(async () => {
    if (cart.length === 0 || submitting) return;
    setError(null);

    if (hasObatKeras && !selectedResepId) {
      setError(
        "Keranjang berisi Obat Resep. Kirim lembar resep fisik ke Apoteker atau pilih resep yang sudah disetujui."
      );
      return;
    }

    if (metodeBayar === "tunai" && uangDiterima < totalBayar) {
      setError("Nominal uang tunai masih kurang dari total belanja.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/kasir/penjualan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((i) => ({ id_obat: i.id_obat, jumlah: i.jumlah })),
          metode_bayar: metodeBayar,
          jumlah_bayar: uangDiterima,
          id_pelanggan: selectedPelanggan ? Number(selectedPelanggan) : null,
          id_resep: selectedResepId ? Number(selectedResepId) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Transaksi belum dapat diproses.");
        setSubmitting(false);
        return;
      }

      setReceipt(data.penjualan);
      setPrintMode("struk");
      setCart([]);
      setJumlahBayar("");
      setSelectedResepId("");
      setSelectedPelanggan("");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }, [
    cart,
    submitting,
    hasObatKeras,
    selectedResepId,
    metodeBayar,
    uangDiterima,
    totalBayar,
    selectedPelanggan,
    loadData,
  ]);

  // Keyboard shortcuts: F2 cari obat, F8 selesaikan transaksi (hanya saat modal tertutup), Escape tutup modal
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setRxModalOpen(false);
        setReceipt(null);
      } else if (e.key === "F2" && !rxModalOpen && !receipt) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "F8" && !rxModalOpen && !receipt) {
        e.preventDefault();
        handleCheckout();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleCheckout, rxModalOpen, receipt]);

  async function handleSendWalkInRx(e: React.FormEvent) {
    e.preventDefault();
    setSendingRx(true);
    setRxError(null);
    try {
      const res = await fetch("/api/kasir/resep-fisik", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama_pasien: rxPasien,
          nama_dokter: rxDokter,
          catatan: rxCatatan,
          id_pelanggan: selectedPelanggan ? Number(selectedPelanggan) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRxModalOpen(false);
        setRxPasien("");
        setRxDokter("");
        setRxCatatan("");
        await loadData();
      } else {
        setRxError(data.error || "Gagal mengirim resep ke antrean Apoteker.");
      }
    } catch {
      setRxError("Koneksi terganggu. Coba kirim ulang.");
    } finally {
      setSendingRx(false);
    }
  }

  return (
    <StaffShell
      role="kasir"
      userName={userName}
      title="Kasir Penjualan Langsung"
      subtitle="Stok kedaluwarsa terdekat dipotong otomatis. Tekan F2 untuk cari obat dan F8 untuk selesaikan transaksi."
      headerRight={
        <button
          type="button"
          onClick={loadData}
          className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#00874B]" />
          <span>Segarkan Stok</span>
        </button>
      }
    >
      <div className="no-print grid gap-6 xl:grid-cols-12">
        {/* Left: Medicine Grid */}
        <div className="space-y-4 xl:col-span-7">
          <div className="relative">
            <label htmlFor="kasir-cari" className="sr-only">
              Cari nama atau kode obat
            </label>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#525C6A]" />
            <input
              id="kasir-cari"
              ref={searchRef}
              type="search"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const q = search.trim().toLowerCase();
                  if (!q) return;
                  const exact = filteredCatalog.find((o) => o.kode_obat.toLowerCase() === q);
                  const target = exact ?? (filteredCatalog.length === 1 ? filteredCatalog[0] : null);
                  if (target && target.stok_aktif > 0) {
                    addToCart(target);
                    setSearch("");
                  }
                }
              }}
              placeholder="Scan barcode atau cari nama/kode obat (F2, Enter)..."
              className="w-full rounded-2xl border border-[#D1D5DB] bg-white py-3 pl-12 pr-5 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filteredCatalog.map((obat) => {
              const habis = obat.stok_aktif <= 0;
              return (
                <button
                  key={obat.id_obat}
                  type="button"
                  disabled={habis}
                  onClick={() => addToCart(obat)}
                  className="card-interactive flex items-center gap-3.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-left active:scale-[0.98] disabled:opacity-50"
                >
                  <img
                    src={obat.gambar_url}
                    alt={obat.nama_obat}
                    width={64}
                    height={64}
                    className="h-16 w-16 shrink-0 rounded-xl bg-[#F4F6F9] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <BpomBadge golongan={obat.golongan} compact />
                      <span className="tabular-nums text-xs font-bold text-[#00874B]">
                        Stok {obat.stok_aktif}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-extrabold text-[#212121]">
                      {obat.nama_obat}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="tabular-nums text-sm font-extrabold text-[#00874B]">
                        {formatRupiah(obat.harga_jual)}
                      </span>
                      <span className="truncate text-[11px] font-medium text-[#525C6A]">
                        {obat.no_batch_terdekat ? `Batch ${obat.no_batch_terdekat}` : "Habis"}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Cart & Payment */}
        <div className="xl:col-span-5">
          <div className="sticky top-24 rounded-3xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#212121]">Keranjang Transaksi</h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="rounded-lg px-2 py-1 text-xs font-bold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {/* Optional Pelanggan */}
            <div className="mt-3">
              <label htmlFor="kasir-pelanggan" className="mb-1 block text-xs font-bold text-[#525C6A]">
                Pelanggan terdaftar (opsional)
              </label>
              <select
                id="kasir-pelanggan"
                value={selectedPelanggan}
                onChange={(e) => setSelectedPelanggan(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#212121] outline-none focus:border-[#00874B]"
              >
                <option value="">Pelanggan umum (langsung di tempat)</option>
                {pelangganList.map((p) => (
                  <option key={p.id_pelanggan} value={p.id_pelanggan}>
                    {p.nama_pelanggan} ({p.telepon})
                  </option>
                ))}
              </select>
            </div>

            {/* Cart Items */}
            <div className="mt-4 max-h-60 space-y-2.5 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="rounded-2xl bg-[#F4F6F9] p-6 text-center text-xs text-[#525C6A]">
                  Pilih obat dari daftar katalog untuk menambahkan ke transaksi.
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.id_obat}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#F4F6F9] p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-[#212121]">
                        {item.nama_obat}
                      </p>
                      <p className="tabular-nums text-xs text-[#525C6A]">
                        {formatRupiah(item.harga_jual)} × {item.jumlah} ={" "}
                        <strong className="text-[#00874B]">
                          {formatRupiah(item.harga_jual * item.jumlah)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Kurangi ${item.nama_obat}`}
                        onClick={() =>
                          setCart((prev) =>
                            item.jumlah <= 1
                              ? prev.filter((p) => p.id_obat !== item.id_obat)
                              : prev.map((p) =>
                                  p.id_obat === item.id_obat
                                    ? { ...p, jumlah: p.jumlah - 1 }
                                    : p
                                )
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#212121] shadow-2xs transition-transform active:scale-90"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        aria-label={`Jumlah ${item.nama_obat}`}
                        type="number"
                        min={1}
                        max={item.stok_aktif}
                        value={item.jumlah}
                        onChange={(e) => {
                          const n = Math.floor(Number(e.target.value));
                          if (!Number.isFinite(n) || n < 1) return;
                          setCart((prev) =>
                            prev.map((p) =>
                              p.id_obat === item.id_obat
                                ? { ...p, jumlah: Math.min(item.stok_aktif, n) }
                                : p
                            )
                          );
                        }}
                        className="tabular-nums w-12 rounded-lg border border-[#D1D5DB] bg-white py-1 text-center text-xs font-extrabold outline-none focus:border-[#00874B]"
                      />
                      <button
                        type="button"
                        aria-label={`Tambah ${item.nama_obat}`}
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((p) =>
                              p.id_obat === item.id_obat
                                ? { ...p, jumlah: Math.min(item.stok_aktif, p.jumlah + 1) }
                                : p
                            )
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00874B] text-white transition-transform active:scale-90"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${item.nama_obat}`}
                        onClick={() =>
                          setCart((prev) => prev.filter((p) => p.id_obat !== item.id_obat))
                        }
                        className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-[#525C6A] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Obat Keras Guard */}
            {hasObatKeras && (
              <div className="animate-panel-in mt-4 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs">
                <div className="flex items-start gap-2 font-extrabold text-[#991B1B]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Ada Obat Resep: butuh persetujuan Apoteker</span>
                </div>
                <div className="mt-2.5 space-y-2">
                  <select
                    aria-label="Pilih resep fisik yang sudah disetujui"
                    value={selectedResepId}
                    onChange={(e) => setSelectedResepId(e.target.value)}
                    className="w-full rounded-xl border border-[#FECACA] bg-white px-3 py-2 text-xs font-bold text-[#212121]"
                  >
                    <option value="">Pilih resep fisik yang sudah disetujui...</option>
                    {approvedResep.map((r) => (
                      <option key={r.id_resep} value={r.id_resep}>
                        #{r.id_resep} {r.nama_pasien} ({r.nama_dokter})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setRxError(null);
                      setRxModalOpen(true);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-xs font-extrabold text-[#B91C1C] shadow-xs transition-colors hover:bg-[#FEE2E2]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Kirim Lembar Resep Fisik ke Apoteker</span>
                  </button>
                </div>
              </div>
            )}

            {/* Payment Method */}
            <div className="mt-4 border-t border-[#E5E7EB] pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-bold text-[#525C6A]">Total tagihan</span>
                <span className="tabular-nums text-2xl font-extrabold text-[#00874B]">
                  {formatRupiah(totalBayar)}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { id: "tunai", label: "Tunai", icon: Banknote, logo: null },
                  { id: "debit", label: "Debit GPN", icon: CreditCard, logo: "/logos/gpn.png" },
                  { id: "qris", label: "QRIS", icon: QrCode, logo: "/logos/qris.png" },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = metodeBayar === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMetodeBayar(m.id as "tunai" | "debit" | "qris")}
                      className={`flex flex-col items-center justify-center rounded-2xl border-2 py-2.5 text-xs font-bold transition-all duration-150 active:scale-95 ${
                        active
                          ? "border-[#00874B] bg-[#EBFBF3] text-[#006B3B]"
                          : "border-[#E5E7EB] bg-white text-[#525C6A] hover:border-[#A7F3D0]"
                      }`}
                    >
                      {m.logo ? (
                        <img src={m.logo} alt={m.label} className="h-5 w-auto object-contain" />
                      ) : (
                        <Icon className="h-5 w-5" />
                      )}
                      <span className="mt-1">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {metodeBayar === "tunai" && (
                <div className="animate-panel-in mt-3 space-y-2">
                  <label htmlFor="kasir-tunai" className="sr-only">
                    Nominal uang tunai diterima
                  </label>
                  <input
                    id="kasir-tunai"
                    type="number"
                    min={0}
                    value={jumlahBayar}
                    onChange={(e) => setJumlahBayar(e.target.value)}
                    placeholder="Nominal uang tunai diterima"
                    className="tabular-nums w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-base font-extrabold text-[#212121] outline-none focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {(() => {
                      const roundUp = (step: number) =>
                        totalBayar > 0 ? Math.ceil(totalBayar / step) * step : step;
                      const candidates = Array.from(
                        new Set([
                          totalBayar,
                          Math.max(20000, roundUp(10000)),
                          Math.max(50000, roundUp(50000)),
                          Math.max(100000, roundUp(100000)),
                        ])
                      ).sort((a, b) => a - b);
                      return candidates.map((val) => ({
                        label: val === totalBayar ? "Uang Pas" : formatRupiah(val),
                        val,
                      }));
                    })().map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setJumlahBayar(String(chip.val))}
                        className="rounded-xl border border-[#E5E7EB] bg-[#F4F6F9] px-3 py-1.5 text-xs font-bold text-[#212121] transition-colors hover:border-[#00874B] hover:bg-[#EBFBF3] hover:text-[#006B3B]"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between rounded-xl bg-[#F4F6F9] px-3.5 py-2.5 text-xs font-bold">
                    <span className="text-[#525C6A]">Kembalian</span>
                    <span className="tabular-nums text-[#00874B]">{formatRupiah(kembalian)}</span>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
                >
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={handleCheckout}
                className="btn-primary mt-4 w-full rounded-xl py-3.5 text-sm"
              >
                {submitting ? "Memproses transaksi..." : "Selesaikan Transaksi (F8)"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Kirim Resep Fisik ke Apoteker */}
      {rxModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-kirim-resep"
          className="no-print animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setRxModalOpen(false)}
        >
          <form
            onSubmit={handleSendWalkInRx}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="judul-kirim-resep" className="text-lg font-extrabold text-[#212121]">
                Kirim Resep Fisik ke Apoteker
              </h3>
              <button
                type="button"
                onClick={() => setRxModalOpen(false)}
                aria-label="Tutup modal"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#525C6A]">
              Resep akan langsung muncul pada tab Resep Fisik Kasir di layar Apoteker.
            </p>
            {rxError && (
              <div className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#991B1B]">
                {rxError}
              </div>
            )}
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="rx-pasien" className="mb-1 block text-xs font-bold text-[#212121]">
                  Nama pasien
                </label>
                <input
                  id="rx-pasien"
                  required
                  value={rxPasien}
                  onChange={(e) => setRxPasien(e.target.value)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#00874B]"
                />
              </div>
              <div>
                <label htmlFor="rx-dokter" className="mb-1 block text-xs font-bold text-[#212121]">
                  Nama dokter
                </label>
                <input
                  id="rx-dokter"
                  required
                  value={rxDokter}
                  onChange={(e) => setRxDokter(e.target.value)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#00874B]"
                />
              </div>
              <div>
                <label htmlFor="rx-catatan" className="mb-1 block text-xs font-bold text-[#212121]">
                  Catatan singkat (opsional)
                </label>
                <textarea
                  id="rx-catatan"
                  rows={2}
                  value={rxCatatan}
                  onChange={(e) => setRxCatatan(e.target.value)}
                  placeholder="Contoh: Resep Amoxicillin 500 mg 10 kapsul"
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#00874B]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={sendingRx}
              className="btn-primary mt-5 w-full rounded-xl py-3 text-sm"
            >
              {sendingRx ? "Mengirim..." : "Kirim ke Antrean Apoteker"}
            </button>
          </form>
        </div>
      )}

      {/* Printable Struk Modal */}
      {receipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Struk transaksi"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 print:static print:block print:bg-white print:p-0"
          onClick={() => setReceipt(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="print-only-container animate-modal-pop max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="no-print mb-4 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Transaksi tersimpan &amp; stok diperbarui</span>
              </span>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                aria-label="Tutup struk"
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
                <p className="tabular-nums mt-1 font-bold text-[#212121]">{receipt.no_struk}</p>
                <p className="text-xs text-[#525C6A]">
                  {formatTanggalWaktu(receipt.tgl_penjualan)} | Kasir: {receipt.kasir.nama_pengguna}
                </p>
              </div>

              <div className="my-4 space-y-2 border-y border-dashed border-[#D1D5DB] py-3">
                {receipt.detail.map((d) => (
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
                  <span>Total ({formatMetodeBayar(receipt.metode_bayar)})</span>
                  <span className="tabular-nums">{formatRupiah(receipt.total_bayar)}</span>
                </div>
                <div className="flex justify-between text-[#525C6A]">
                  <span>Dibayar</span>
                  <span className="tabular-nums">{formatRupiah(receipt.jumlah_bayar)}</span>
                </div>
                <div className="flex justify-between font-bold text-[#00874B]">
                  <span>Kembalian</span>
                  <span className="tabular-nums">{formatRupiah(receipt.kembalian)}</span>
                </div>
              </div>
              <p className="mt-4 text-center text-xs text-[#525C6A]">
                Semoga lekas pulih. Terima kasih telah mempercayakan kesehatan Anda pada MyMedicine.
              </p>
            </div>
            ) : (
              <div className="space-y-3">
                {receipt.detail.map((d) => (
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
                      <span>No: {receipt.no_struk}</span>
                      <span>{formatTanggalWaktu(receipt.tgl_penjualan)}</span>
                    </div>
                    <p className="mt-1 font-bold text-[#0F172A]">
                      Pasien: {receipt.pelanggan?.nama_pelanggan ?? "Pelanggan Umum"}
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
                onClick={() => setReceipt(null)}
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
