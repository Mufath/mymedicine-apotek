"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  Minus,
  ShoppingBag,
  LayoutGrid,
  Info,
  X,
  CheckCircle2,
  ShieldCheck,
  Thermometer,
  Wind,
  HeartPulse,
  Sun,
  Stethoscope,
  Calendar,
  ClipboardList,
  RefreshCw,
} from "lucide-react";
import { BpomBadge } from "@/components/BpomBadge";
import { SlidingTabs } from "@/components/SlidingTabs";
import { useCart } from "@/components/CartProvider";
import { formatRupiah, formatTanggal, KELUHAN_META } from "@/lib/format";
import { getWibParts } from "@/lib/timezone";

interface KatalogObat {
  id_obat: number;
  kode_obat: string;
  nama_obat: string;
  golongan: string;
  satuan: string;
  harga_jual: number;
  stok_minimum: number;
  stok_aktif: number;
  keluhan: string;
  gambar_url: string;
  kegunaan: string;
  dosis_ringkas: string;
  kategori: string;
  ed_terdekat: string | null;
}

const SYMPTOM_CHIPS = [
  { id: "semua", label: "Semua Keluhan", icon: LayoutGrid },
  { id: "demam", label: "Demam & Nyeri", icon: Thermometer },
  { id: "batuk", label: "Batuk & Flu", icon: Wind },
  { id: "maag", label: "Maag & Perut", icon: HeartPulse },
  { id: "vitamin", label: "Vitamin Harian", icon: Sun },
  { id: "infeksi", label: "Infeksi (Resep)", icon: Stethoscope },
];

function formatPlainDescription(obat: KatalogObat): string {
  const base = obat.kegunaan || obat.kategori;
  return base
    .replace(/\bGERD\b/g, "asam lambung naik")
    .replace(/\bDOEN\b/g, "standar BPOM")
    .replace(/\bOBH\b/g, "obat batuk hitam");
}

const SEARCH_SYNONYMS: Record<string, string[]> = {
  parasetamol: ["paracetamol"],
  amoksisilin: ["amoxicillin"],
  setirizin: ["cetirizine"],
  omeprazol: ["omeprazole"],
  pusing: ["sakit kepala", "demam", "nyeri", "paracetamol", "ibuprofen"],
  panas: ["demam", "paracetamol", "ibuprofen"],
  meriang: ["demam", "paracetamol", "nyeri"],
  pilek: ["hidung meler", "alergi", "cetirizine", "batuk"],
  flu: ["batuk", "hidung meler", "cetirizine", "obh"],
  radang: ["infeksi", "tenggorokan", "amoxicillin", "ibuprofen"],
  lambung: ["maag", "asam lambung", "antasida", "omeprazole"],
  perih: ["maag", "asam lambung", "ulu hati"],
  mual: ["maag", "antasida", "lambung"],
  pegal: ["nyeri", "ibuprofen", "paracetamol"],
  gatal: ["alergi", "cetirizine"],
  bersin: ["alergi", "cetirizine"],
  dahak: ["batuk", "obh"],
  vitamin: ["daya tahan", "vitamin c"],
  imun: ["daya tahan", "vitamin"],
};

function matchesPlainSearch(obat: KatalogObat, rawQuery: string): boolean {
  const cleaned = rawQuery
    .trim()
    .toLowerCase()
    .replace(/\bobat\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return true;

  const haystack = [
    obat.nama_obat,
    obat.kode_obat,
    obat.kegunaan,
    obat.dosis_ringkas,
    obat.kategori,
    formatPlainDescription(obat),
  ]
    .join(" ")
    .toLowerCase();

  const tokens = cleaned.split(" ").filter(Boolean);
  return tokens.every((token) => {
    if (haystack.includes(token)) return true;
    const alts = SEARCH_SYNONYMS[token];
    if (alts && alts.some((alt) => haystack.includes(alt))) return true;
    return false;
  });
}

export default function KatalogPage() {
  const { items: cartItems, totalItems, subtotal, addItem, updateQty, removeItem, openDrawer } =
    useCart();
  const [obatList, setObatList] = useState<KatalogObat[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [keluhan, setKeluhan] = useState("semua");
  const [golongan, setGolongan] = useState("semua");
  const [detailObat, setDetailObat] = useState<KatalogObat | null>(null);
  const [isOpenNow, setIsOpenNow] = useState(true);

  useEffect(() => {
    const { hour } = getWibParts(new Date());
    const h = Number(hour);
    setIsOpenNow(h >= 7 && h < 22);
  }, []);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch("/api/katalog");
      if (!res.ok) throw new Error("Gagal memuat");
      const d = await res.json();
      setObatList(Array.isArray(d.items) ? d.items : []);
    } catch {
      setLoadError(true);
      setObatList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    if (!detailObat) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDetailObat(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailObat]);

  const filtered = useMemo(() => {
    return obatList.filter((o) => {
      if (keluhan !== "semua" && o.keluhan !== keluhan) return false;
      if (golongan === "bebas" && o.golongan === "keras") return false;
      if (golongan === "keras" && o.golongan !== "keras") return false;
      if (search.trim() && !matchesPlainSearch(o, search)) {
        return false;
      }
      return true;
    });
  }, [obatList, search, keluhan, golongan]);

  function getCartQty(idObat: number) {
    return cartItems.find((c) => c.id_obat === idObat)?.jumlah ?? 0;
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-28">
      <main id="konten-utama" className="mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pt-6">
        {/* Solid E-Commerce Hero Banner (Zero Gradients) */}
        <section className="overflow-hidden rounded-3xl bg-[#065F46] p-6 text-white shadow-sm sm:p-8">
          <div className="grid items-center gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white">
                <ShieldCheck className="h-4 w-4 text-[#A7F3D0]" />
                <span>Obat asli &amp; masa berlaku panjang, dicek apoteker tiap hari</span>
              </div>

              <h1 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                Sedang merasakan apa hari ini?
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#E2F6EE] sm:text-base">
                Cari obat bebas dan vitamin harian dengan panduan dosis jelas, atau unggah resep dokter untuk diperiksa Apoteker MyMedicine sebelum Anda membayar.
              </p>

              {/* Integrated Search Bar */}
              <div className="mt-5">
                <label htmlFor="cari-obat" className="sr-only">
                  Cari nama obat atau keluhan
                </label>
                <div className="relative flex items-center">
                  <Search className="pointer-events-none absolute left-4 h-5 w-5 text-[#525C6A]" />
                  <input
                    id="cari-obat"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari obat atau keluhan (demam, maag, batuk, vitamin)..."
                    className="w-full rounded-2xl border-2 border-transparent bg-white py-3.5 pl-12 pr-11 text-base font-medium text-[#212121] shadow-sm outline-none transition-all focus:border-[#A7F3D0] sm:text-sm"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Hapus kata pencarian"
                      className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-xl text-[#525C6A] transition-colors hover:bg-[#F4F6F9] hover:text-[#212121]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#E2F6EE]">
                  <span>Sudah memesan?</span>
                  <Link
                    href="/pesanan"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-bold text-white transition-colors hover:bg-white/25"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    <span>Lacak status pesanan</span>
                  </Link>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative overflow-hidden rounded-2xl border-4 border-white/15 bg-[#044735]">
                <img
                  src="/images/hero-apoteker.jpg"
                  alt="Apoteker MyMedicine melayani konsultasi dan verifikasi resep"
                  width={600}
                  height={400}
                  className="h-52 w-full object-cover object-center sm:h-60"
                />
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 rounded-xl bg-white/95 px-3.5 py-2.5 text-[#212121] shadow-md">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold">apt. Javier Fabian Yowita, S.Farm</p>
                    <p className="truncate text-xs font-medium text-[#525C6A]">
                      {isOpenNow ? "Layanan apotek 07.00 – 22.00 WIB" : "Di luar jam layanan (buka 07.00 WIB)"}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                      isOpenNow
                        ? "bg-[#DCFCE7] text-[#15803D]"
                        : "bg-[#F1F5F9] text-[#525C6A]"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isOpenNow ? "bg-[#16A34A]" : "bg-[#64748B]"
                      }`}
                    />
                    {isOpenNow ? "Siaga" : "Tutup"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clean E-Commerce Filter Bar */}
        <section aria-labelledby="judul-filter-katalog" className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="judul-filter-katalog" className="text-lg font-extrabold text-[#212121]">
                Pilihan Obat &amp; Vitamin
              </h2>
              <p className="text-xs text-[#525C6A]">
                Menampilkan {filtered.length} produk tersedia di MyMedicine
              </p>
            </div>

            {/* Golongan Segmented Filter with Gliding Pill */}
            <SlidingTabs
              ariaLabel="Filter jenis resep"
              value={golongan}
              onChange={setGolongan}
              items={[
                { id: "semua", label: "Semua" },
                { id: "bebas", label: "Tanpa Resep" },
                { id: "keras", label: "Perlu Resep" },
              ]}
            />
          </div>

          {/* Symptom Filter Chips with Gliding Pill */}
          <div className="mt-3.5">
            <SlidingTabs
              ariaLabel="Filter keluhan"
              variant="surface"
              value={keluhan}
              onChange={setKeluhan}
              className="bg-[#E9EEF4]"
              items={SYMPTOM_CHIPS.map((chip) => {
                const Icon = chip.icon;
                return {
                  id: chip.id,
                  label: chip.label,
                  icon: <Icon className="h-4 w-4" />,
                };
              })}
            />
          </div>
        </section>

        {/* Crisp White Tokopedia-Style Product Grid */}
        <section className="mt-5" aria-live="polite">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-96 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white p-4"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="animate-panel-in rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
              <p className="text-base font-extrabold text-[#212121]">
                Daftar obat belum bisa dimuat
              </p>
              <p className="mt-1 text-sm text-[#525C6A]">
                Periksa koneksi internet Anda lalu coba muat ulang.
              </p>
              <button
                type="button"
                onClick={fetchCatalog}
                className="btn-primary mt-5 gap-2 rounded-xl px-5 py-2.5 text-sm"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Muat Ulang Katalog</span>
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="animate-panel-in rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
              <p className="text-base font-extrabold text-[#212121]">
                Obat yang Anda cari belum ditemukan
              </p>
              <p className="mt-1 text-sm text-[#525C6A]">
                Coba hapus kata kunci atau pilih kategori keluhan lain di atas.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setKeluhan("semua");
                  setGolongan("semua");
                }}
                className="btn-primary mt-5 rounded-xl px-5 py-2.5 text-sm"
              >
                Tampilkan Semua Obat
              </button>
            </div>
          ) : (
            <div
              key={`${keluhan}-${golongan}`}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              {filtered.map((obat, idx) => {
                const palette = KELUHAN_META[obat.keluhan] ?? KELUHAN_META.demam;
                const qtyInCart = getCartQty(obat.id_obat);
                const habis = obat.stok_aktif <= 0;

                return (
                  <article
                    key={obat.id_obat}
                    style={{ animationDelay: `${Math.min(idx * 35, 220)}ms` }}
                    className="animate-card-in card-interactive group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-3.5"
                  >
                    <div>
                      {/* Clickable Product Image Stage */}
                      <div className="relative overflow-hidden rounded-xl bg-[#F4F6F9]">
                        <button
                          type="button"
                          onClick={() => setDetailObat(obat)}
                          className="relative block w-full text-left"
                        >
                          <img
                            src={obat.gambar_url}
                            alt={obat.nama_obat}
                            width={320}
                            height={220}
                            className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-[#212121] shadow-xs">
                            <Info className="h-3.5 w-3.5 text-[#00874B]" />
                            <span>Info Dosis</span>
                          </span>
                          {habis && (
                            <span className="absolute inset-0 flex items-center justify-center bg-[#212121]/60 text-xs font-extrabold text-white">
                              Stok sedang habis
                            </span>
                          )}
                        </button>
                        <div className="pointer-events-none absolute left-2.5 top-2.5">
                          <BpomBadge golongan={obat.golongan} compact />
                        </div>
                      </div>

                      {/* Product Info */}
                      <div className="mt-3 px-0.5">
                        <span
                          style={{ backgroundColor: palette.badgeBg, color: palette.textColor }}
                          className="inline-block rounded-full px-2.5 py-0.5 text-xs font-bold"
                        >
                          {palette.label}
                        </span>
                        <h3 className="mt-2 text-base font-extrabold leading-snug text-[#212121]">
                          <button
                            type="button"
                            onClick={() => setDetailObat(obat)}
                            className="text-left transition-colors hover:text-[#006B3B] hover:underline"
                          >
                            {obat.nama_obat}
                          </button>
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#525C6A]">
                          {formatPlainDescription(obat)}
                        </p>
                      </div>
                    </div>

                    {/* Price + Rounded Action */}
                    <div className="mt-4 border-t border-[#F1F5F9] pt-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className="tabular-nums text-lg font-extrabold text-[#212121]">
                            {formatRupiah(obat.harga_jual)}
                          </span>
                          <span className="text-xs font-medium text-[#525C6A]">
                            /{obat.satuan.toLowerCase()}
                          </span>
                        </div>
                        <span className="tabular-nums text-xs font-bold text-[#00874B]">
                          Stok {obat.stok_aktif}
                        </span>
                      </div>

                      <div className="mt-3">
                        {qtyInCart > 0 ? (
                          <div className="flex items-center justify-between rounded-xl border-2 border-[#00874B] bg-[#EBFBF3] p-1">
                            <button
                              type="button"
                              onClick={() =>
                                qtyInCart <= 1
                                  ? removeItem(obat.id_obat)
                                  : updateQty(obat.id_obat, qtyInCart - 1)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#00874B] shadow-xs transition-transform active:scale-90"
                              aria-label={`Kurangi ${obat.nama_obat}`}
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="tabular-nums text-sm font-extrabold text-[#006B3B]">
                              {qtyInCart} di keranjang
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(obat.id_obat, qtyInCart + 1)}
                              disabled={qtyInCart >= obat.stok_aktif}
                              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#00874B] text-white transition-transform active:scale-90 disabled:opacity-40"
                              aria-label={`Tambah ${obat.nama_obat}`}
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={habis}
                            onClick={() =>
                              addItem({
                                id_obat: obat.id_obat,
                                kode_obat: obat.kode_obat,
                                nama_obat: obat.nama_obat,
                                golongan: obat.golongan,
                                satuan: obat.satuan,
                                harga_jual: obat.harga_jual,
                                stok_aktif: obat.stok_aktif,
                                gambar_url: obat.gambar_url,
                              })
                            }
                            className="btn-primary flex w-full gap-1.5 rounded-xl py-2.5 text-sm"
                          >
                            <Plus className="h-4 w-4" />
                            <span>{habis ? "Stok Habis" : "Tambah ke Keranjang"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Floating Bottom Cart Capsule (Fully Rounded Pill) */}
      {totalItems > 0 && (
        <div className="animate-float-up fixed bottom-20 right-4 z-30 lg:bottom-6 lg:right-6">
          <button
            type="button"
            onClick={openDrawer}
            className="btn-primary flex items-center gap-3 rounded-full px-5 py-3 shadow-lg"
          >
            <ShoppingBag className="h-5 w-5 text-[#A7F3D0]" />
            <div className="text-left leading-tight">
              <span className="block text-xs font-medium text-[#E2F6EE]">
                {totalItems} item di keranjang
              </span>
              <span className="tabular-nums block text-sm font-extrabold text-white">
                {formatRupiah(subtotal)}
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Detail & Dosis Modal */}
      {detailObat && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-detail-obat"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setDetailObat(null)}
        >
          <div
            className="animate-modal-pop max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-56 bg-[#F4F6F9] p-4">
              <img
                src={detailObat.gambar_url}
                alt={detailObat.nama_obat}
                width={480}
                height={240}
                className="h-full w-full rounded-2xl object-cover"
              />
              <button
                type="button"
                onClick={() => setDetailObat(null)}
                className="absolute right-6 top-6 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#212121] shadow-md transition-transform hover:scale-105"
                aria-label="Tutup detail obat"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6">
              <div className="flex flex-wrap items-center gap-2">
                <BpomBadge golongan={detailObat.golongan} />
                <span className="rounded-full bg-[#F4F6F9] px-3 py-1 text-xs font-bold text-[#525C6A]">
                  {detailObat.kategori}
                </span>
              </div>

              <h2 id="judul-detail-obat" className="mt-3 text-xl font-extrabold text-[#212121]">
                {detailObat.nama_obat}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#525C6A]">
                {formatPlainDescription(detailObat)}
              </p>

              <div className="mt-4 space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F4F6F9] p-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00874B]" />
                  <div>
                    <p className="font-extrabold text-[#212121]">Anjuran pakai ringkas</p>
                    <p className="mt-0.5 leading-relaxed text-[#525C6A]">
                      {detailObat.dosis_ringkas || "Ikuti petunjuk pada kemasan atau saran Apoteker."}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#00874B]" />
                  <div>
                    <p className="font-extrabold text-[#212121]">Ketersediaan &amp; masa berlaku obat</p>
                    <p className="mt-0.5 leading-relaxed text-[#525C6A]">
                      Tersedia {detailObat.stok_aktif} {detailObat.satuan.toLowerCase()}
                      {detailObat.ed_terdekat
                        ? `, masa kedaluwarsa terdekat ${formatTanggal(detailObat.ed_terdekat)}.`
                        : "."}
                    </p>
                  </div>
                </div>
              </div>

              {detailObat.golongan === "keras" && (
                <p className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#991B1B]">
                  Obat ini membutuhkan foto resep dokter saat checkout. Apoteker MyMedicine akan memeriksanya dulu sebelum pembayaran dibuka.
                </p>
              )}

              <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#F1F5F9] pt-4">
                <div>
                  <span className="block text-xs font-semibold text-[#525C6A]">Harga satuan</span>
                  <span className="tabular-nums text-2xl font-extrabold text-[#00874B]">
                    {formatRupiah(detailObat.harga_jual)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={detailObat.stok_aktif <= 0}
                  onClick={() => {
                    addItem({
                      id_obat: detailObat.id_obat,
                      kode_obat: detailObat.kode_obat,
                      nama_obat: detailObat.nama_obat,
                      golongan: detailObat.golongan,
                      satuan: detailObat.satuan,
                      harga_jual: detailObat.harga_jual,
                      stok_aktif: detailObat.stok_aktif,
                      gambar_url: detailObat.gambar_url,
                    });
                    setDetailObat(null);
                  }}
                  className="btn-primary rounded-xl px-6 py-3 text-sm"
                >
                  Tambah ke Keranjang
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
