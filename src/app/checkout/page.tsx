"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Store,
  Truck,
  Upload,
  CheckCircle2,
  Circle,
  ShieldAlert,
  FileImage,
  ArrowRight,
  Plus,
  Minus,
  Trash2,
  AlertCircle,
} from "lucide-react";
import { BpomBadge } from "@/components/BpomBadge";
import { useCart } from "@/components/CartProvider";
import { useSession } from "@/lib/auth-client";
import { formatRupiah } from "@/lib/format";

const BIAYA_ANTAR = 10000;

interface FieldErrors {
  telepon?: string;
  alamat?: string;
  namaPasien?: string;
  namaDokter?: string;
  fotoResep?: string;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const { items, subtotal, hasObatKeras, updateQty, removeItem, clearCart, showToast } = useCart();

  const [metode, setMetode] = useState<"ambil" | "antar">("ambil");
  const [telepon, setTelepon] = useState("");
  const [alamat, setAlamat] = useState("");
  const profileLoadedRef = useRef(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const [namaPasien, setNamaPasien] = useState("");
  const [namaDokter, setNamaDokter] = useState("");
  const [tglResep, setTglResep] = useState(todayStr);
  const [fotoResepUrl, setFotoResepUrl] = useState("");
  const [uploadingRx, setUploadingRx] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const hpRef = useRef<HTMLInputElement>(null);
  const alamatRef = useRef<HTMLTextAreaElement>(null);
  const pasienRef = useRef<HTMLInputElement>(null);
  const dokterRef = useRef<HTMLInputElement>(null);
  const uploadBoxRef = useRef<HTMLLabelElement>(null);

  const user = session?.user as { name?: string; peran?: string } | undefined;

  useEffect(() => {
    if (!user || user.peran !== "pelanggan" || profileLoadedRef.current) return;
    profileLoadedRef.current = true;
    fetch("/api/profil")
      .then((r) => r.json())
      .then((d) => {
        if (d.profil) {
          setTelepon(d.profil.telepon === "-" ? "" : (d.profil.telepon ?? ""));
          setAlamat(d.profil.alamat === "-" ? "" : (d.profil.alamat ?? ""));
          setNamaPasien(d.profil.nama_pelanggan ?? "");
        }
      })
      .catch(() => {});
  }, [user]);

  async function handleUploadResep(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFieldErrors((prev) => ({ ...prev, fotoResep: undefined }));

    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (file.type && !allowed.includes(file.type.toLowerCase())) {
      const msg = "Foto resep harus berformat JPG, PNG, atau WebP agar terbaca jelas oleh Apoteker.";
      setFieldErrors((prev) => ({ ...prev, fotoResep: msg }));
      setError(msg);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      const msg = "Ukuran foto resep maksimal 5 MB. Coba kompres atau ambil foto ulang.";
      setFieldErrors((prev) => ({ ...prev, fotoResep: msg }));
      setError(msg);
      return;
    }

    setUploadingRx(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "resep");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Gagal mengunggah foto resep.";
        setFieldErrors((prev) => ({ ...prev, fotoResep: msg }));
        setError(msg);
      } else {
        setFotoResepUrl(data.url);
        showToast("Foto resep terunggah! Klik 'Kirim Pesanan ke Apoteker' untuk melanjutkan.");
      }
    } catch {
      const msg = "Koneksi terputus saat mengunggah foto resep.";
      setFieldErrors((prev) => ({ ...prev, fotoResep: msg }));
      setError(msg);
    } finally {
      setUploadingRx(false);
    }
  }

  const biayaPengantaran = metode === "antar" ? BIAYA_ANTAR : 0;
  const totalBayar = subtotal + biayaPengantaran;

  const cleanDigits = telepon.replace(/\D/g, "");
  const phoneComplete = cleanDigits.length >= 8;
  const addressComplete = metode === "ambil" || alamat.trim().length >= 8;
  const pasienComplete = !hasObatKeras || namaPasien.trim().length >= 2;
  const dokterComplete = !hasObatKeras || namaDokter.trim().length >= 2;
  const fotoComplete = !hasObatKeras || Boolean(fotoResepUrl);

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || uploadingRx) return;
    setError(null);

    const nextErrors: FieldErrors = {};
    if (!phoneComplete) {
      nextErrors.telepon = "Nomor HP minimal 8 angka (contoh: 081234567890).";
    }
    if (!addressComplete) {
      nextErrors.alamat = "Isi alamat pengantaran lengkap (minimal 8 karakter).";
    }
    if (!pasienComplete) {
      nextErrors.namaPasien = "Isi nama pasien yang tertera di resep.";
    }
    if (!dokterComplete) {
      nextErrors.namaDokter = "Isi nama dokter penulis resep.";
    }
    if (!fotoComplete) {
      nextErrors.fotoResep = "Unggah foto resep dokter terlebih dahulu.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError("Masih ada data yang perlu dilengkapi sebelum pesanan dikirim. Cek kolom yang ditandai merah.");
      if (nextErrors.telepon) {
        hpRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        hpRef.current?.focus();
      } else if (nextErrors.alamat) {
        alamatRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        alamatRef.current?.focus();
      } else if (nextErrors.namaPasien) {
        pasienRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        pasienRef.current?.focus();
      } else if (nextErrors.namaDokter) {
        dokterRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        dokterRef.current?.focus();
      } else if (nextErrors.fotoResep) {
        uploadBoxRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/pesanan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({ id_obat: i.id_obat, jumlah: i.jumlah })),
          metode_pengambilan: metode,
          alamat_pengantaran: metode === "antar" ? alamat.trim() : null,
          telepon: telepon.trim(),
          ...(hasObatKeras
            ? {
                resep: {
                  nama_pasien: namaPasien.trim(),
                  nama_dokter: namaDokter.trim(),
                  tgl_resep: tglResep,
                  foto_resep: fotoResepUrl,
                },
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Pesanan belum berhasil dibuat.");
        setSubmitting(false);
        return;
      }

      const noPesanan = data.pesanan?.no_pesanan ?? "";
      clearCart();
      showToast(
        hasObatKeras
          ? `Pesanan ${noPesanan} berhasil dikirim ke Apoteker!`
          : `Pesanan ${noPesanan} berhasil dibuat!`
      );
      const query = new URLSearchParams();
      if (noPesanan) query.set("baru", noPesanan);
      if (hasObatKeras) query.set("resep", "1");
      router.push(`/pesanan?${query.toString()}`);
    } catch {
      setError("Gagal menghubungi server. Coba beberapa saat lagi.");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-28">
      <main id="konten-utama" className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <Link
          href="/katalog"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#525C6A] transition-colors hover:text-[#00874B]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke katalog obat</span>
        </Link>

        <h1 className="mt-3 text-2xl font-extrabold text-[#212121] sm:text-3xl">
          Checkout Pesanan
        </h1>
        <p className="mt-1 text-sm text-[#525C6A]">
          Lengkapi data di bawah lalu kirim pesanan. Pembayaran dilakukan di halaman Pesanan Saya.
        </p>

        {/* Clear 3-Step Flow Guide for Prescription Orders */}
        {hasObatKeras && items.length > 0 && user && (
          <div className="animate-panel-in mt-5 grid gap-2.5 rounded-2xl border border-[#A7F3D0] bg-[#EBFBF3] p-4 sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00874B] text-xs font-extrabold text-white">
                1
              </span>
              <div className="text-xs">
                <p className="font-extrabold text-[#006B3B]">Kirim Data &amp; Foto Resep</p>
                <p className="text-[#525C6A]">Lengkapi formulir ini lalu klik tombol kirim di kanan.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#00874B] ring-1 ring-[#A7F3D0]">
                2
              </span>
              <div className="text-xs">
                <p className="font-extrabold text-[#212121]">Apoteker Periksa Resep</p>
                <p className="text-[#525C6A]">Belum perlu bayar dulu sampai Apoteker menyetujui.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#00874B] ring-1 ring-[#A7F3D0]">
                3
              </span>
              <div className="text-xs">
                <p className="font-extrabold text-[#212121]">Bayar &amp; Ambil / Antar</p>
                <p className="text-[#525C6A]">Menu Transfer, QRIS, atau Tunai otomatis terbuka.</p>
              </div>
            </div>
          </div>
        )}

        {!isPending && !user ? (
          <div className="animate-panel-in mt-6 rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center">
            <h2 className="text-lg font-extrabold text-[#212121]">
              Masuk dulu agar pesanan Anda tercatat rapi
            </h2>
            <p className="mt-1.5 text-sm text-[#525C6A]">
              Keranjang belanja Anda tetap tersimpan aman. Masuk untuk melanjutkan checkout di MyMedicine.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link href="/login?next=/checkout" className="btn-primary rounded-xl px-6 py-3 text-sm">
                Masuk sebagai Pelanggan
              </Link>
              <Link href="/daftar?next=/checkout" className="btn-secondary rounded-xl px-6 py-3 text-sm">
                Daftar Akun Baru
              </Link>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="animate-panel-in mt-6 rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center">
            <h2 className="text-lg font-extrabold text-[#212121]">Keranjang masih kosong</h2>
            <p className="mt-1.5 text-sm text-[#525C6A]">
              Pilih obat dari katalog terlebih dahulu sebelum melakukan checkout.
            </p>
            <Link href="/katalog" className="btn-primary mt-5 inline-flex rounded-xl px-6 py-3 text-sm">
              Pilih Obat di Katalog
            </Link>
          </div>
        ) : (
          <form onSubmit={handleCreateOrder} noValidate className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Left Column: Delivery & Rx Upload */}
            <div className="space-y-5 lg:col-span-7">
              {error && (
                <div
                  role="alert"
                  className="animate-panel-in flex items-start gap-2.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Metode Pengambilan */}
              <section className="rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
                <h2 className="text-base font-extrabold text-[#212121]">
                  1. Pilih cara penerimaan obat
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setMetode("ambil")}
                    className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all duration-150 active:scale-[0.99] ${
                      metode === "ambil"
                        ? "border-[#00874B] bg-[#EBFBF3]"
                        : "border-[#E5E7EB] bg-white hover:border-[#A7F3D0]"
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#00874B] shadow-2xs">
                      <Store className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-[#212121]">Ambil di Apotek</p>
                      <p className="mt-0.5 text-xs text-[#525C6A]">
                        Gratis biaya antar. Bisa transfer, QRIS, atau bayar di apotek saat ambil.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMetode("antar")}
                    className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all duration-150 active:scale-[0.99] ${
                      metode === "antar"
                        ? "border-[#00874B] bg-[#EBFBF3]"
                        : "border-[#E5E7EB] bg-white hover:border-[#A7F3D0]"
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#00874B] shadow-2xs">
                      <Truck className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-[#212121]">
                        Antar ke Rumah ({formatRupiah(BIAYA_ANTAR)})
                      </p>
                      <p className="mt-0.5 text-xs text-[#525C6A]">
                        Kurir lokal MyMedicine mengantar langsung setelah pembayaran dikonfirmasi.
                      </p>
                    </div>
                  </button>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="checkout-hp"
                      className="mb-1.5 block text-xs font-bold text-[#212121]"
                    >
                      Nomor HP aktif (minimal 8 angka)
                    </label>
                    <input
                      ref={hpRef}
                      id="checkout-hp"
                      type="tel"
                      autoComplete="tel"
                      required
                      value={telepon}
                      onChange={(e) => {
                        setTelepon(e.target.value);
                        if (fieldErrors.telepon) {
                          setFieldErrors((prev) => ({ ...prev, telepon: undefined }));
                        }
                      }}
                      placeholder="Contoh: 081234567890"
                      className={`w-full rounded-xl border bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:ring-2 sm:text-sm ${
                        fieldErrors.telepon
                          ? "border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20"
                          : "border-[#D1D5DB] focus:border-[#00874B] focus:ring-[#00874B]/20"
                      }`}
                    />
                    {fieldErrors.telepon ? (
                      <p className="mt-1.5 text-xs font-semibold text-[#B91C1C]">
                        {fieldErrors.telepon}
                      </p>
                    ) : (
                      !phoneComplete &&
                      telepon.length > 0 && (
                        <p className="mt-1 text-xs font-medium text-[#92400E]">
                          Masukkan minimal 8 angka nomor HP aktif ({cleanDigits.length}/8 angka).
                        </p>
                      )
                    )}
                  </div>

                  {metode === "antar" && (
                    <div className="animate-panel-in sm:col-span-2">
                      <label
                        htmlFor="checkout-alamat"
                        className="mb-1.5 block text-xs font-bold text-[#212121]"
                      >
                        Alamat lengkap pengantaran
                      </label>
                      <textarea
                        ref={alamatRef}
                        id="checkout-alamat"
                        rows={2}
                        autoComplete="street-address"
                        required
                        value={alamat}
                        onChange={(e) => {
                          setAlamat(e.target.value);
                          if (fieldErrors.alamat) {
                            setFieldErrors((prev) => ({ ...prev, alamat: undefined }));
                          }
                        }}
                        placeholder="Nama jalan, nomor rumah, RT/RW, dan patokan sekitar"
                        className={`w-full rounded-xl border bg-white px-4 py-2.5 text-base font-medium text-[#212121] outline-none transition-colors focus:ring-2 sm:text-sm ${
                          fieldErrors.alamat
                            ? "border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20"
                            : "border-[#D1D5DB] focus:border-[#00874B] focus:ring-[#00874B]/20"
                        }`}
                      />
                      {fieldErrors.alamat && (
                        <p className="mt-1.5 text-xs font-semibold text-[#B91C1C]">
                          {fieldErrors.alamat}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Resep Dokter Upload (Hanya jika ada Obat Keras) */}
              {hasObatKeras && (
                <section className="animate-panel-in rounded-3xl border-2 border-[#FECACA] bg-white p-6 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
                      <ShieldAlert className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-extrabold text-[#212121]">
                        2. Unggah foto resep dokter (wajib untuk Obat Resep)
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#525C6A]">
                        Anda belum perlu membayar sekarang. Apoteker MyMedicine akan memeriksa resep Anda dulu agar dosis dan obat benar-benar aman.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="resep-pasien"
                        className="mb-1.5 block text-xs font-bold text-[#212121]"
                      >
                        Nama pasien di resep
                      </label>
                      <input
                        ref={pasienRef}
                        id="resep-pasien"
                        type="text"
                        required
                        value={namaPasien}
                        onChange={(e) => {
                          setNamaPasien(e.target.value);
                          if (fieldErrors.namaPasien) {
                            setFieldErrors((prev) => ({ ...prev, namaPasien: undefined }));
                          }
                        }}
                        placeholder="Nama pasien"
                        className={`w-full rounded-xl border bg-white px-4 py-2.5 text-base font-medium text-[#212121] outline-none focus:ring-2 sm:text-sm ${
                          fieldErrors.namaPasien
                            ? "border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20"
                            : "border-[#D1D5DB] focus:border-[#00874B] focus:ring-[#00874B]/20"
                        }`}
                      />
                      {fieldErrors.namaPasien && (
                        <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                          {fieldErrors.namaPasien}
                        </p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="resep-dokter"
                        className="mb-1.5 block text-xs font-bold text-[#212121]"
                      >
                        Nama dokter penulis resep
                      </label>
                      <input
                        ref={dokterRef}
                        id="resep-dokter"
                        type="text"
                        required
                        value={namaDokter}
                        onChange={(e) => {
                          setNamaDokter(e.target.value);
                          if (fieldErrors.namaDokter) {
                            setFieldErrors((prev) => ({ ...prev, namaDokter: undefined }));
                          }
                        }}
                        placeholder="Contoh: dr. Siti Rahma"
                        className={`w-full rounded-xl border bg-white px-4 py-2.5 text-base font-medium text-[#212121] outline-none focus:ring-2 sm:text-sm ${
                          fieldErrors.namaDokter
                            ? "border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20"
                            : "border-[#D1D5DB] focus:border-[#00874B] focus:ring-[#00874B]/20"
                        }`}
                      />
                      {fieldErrors.namaDokter && (
                        <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                          {fieldErrors.namaDokter}
                        </p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="resep-tgl"
                        className="mb-1.5 block text-xs font-bold text-[#212121]"
                      >
                        Tanggal terbit resep
                      </label>
                      <input
                        id="resep-tgl"
                        type="date"
                        max={todayStr}
                        required
                        value={tglResep}
                        onChange={(e) => setTglResep(e.target.value)}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-base font-medium text-[#212121] outline-none focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <span className="mb-1.5 block text-xs font-bold text-[#212121]">
                      Foto resep dokter (JPG, PNG, atau WebP, maksimal 5 MB)
                    </span>
                    <label
                      ref={uploadBoxRef}
                      htmlFor="upload-foto-resep"
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition-colors focus-within:ring-2 focus-within:ring-[#006B3B] focus-within:ring-offset-2 ${
                        fieldErrors.fotoResep
                          ? "border-[#DC2626] bg-[#FEF2F2]"
                          : fotoResepUrl
                            ? "border-[#00874B] bg-[#EBFBF3]/40"
                            : "border-[#94A3B8] bg-[#F4F6F9] hover:border-[#00874B] hover:bg-[#EBFBF3]/40"
                      }`}
                    >
                      <input
                        id="upload-foto-resep"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleUploadResep}
                        className="sr-only"
                      />
                      {fotoResepUrl ? (
                        <div className="flex flex-col items-center gap-2">
                          <img
                            src={fotoResepUrl}
                            alt="Pratinjau resep yang diunggah"
                            className="h-32 w-auto rounded-xl border border-[#E5E7EB] object-contain"
                          />
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Foto resep terunggah (klik untuk ganti)
                          </span>
                          <span className="text-xs font-medium text-[#006B3B]">
                            Langkah berikutnya: tekan tombol <strong>Kirim Pesanan ke Apoteker</strong>.
                          </span>
                        </div>
                      ) : (
                        <>
                          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBFBF3] text-[#00874B]">
                            {uploadingRx ? (
                              <FileImage className="h-5 w-5 animate-pulse" />
                            ) : (
                              <Upload className="h-5 w-5" />
                            )}
                          </span>
                          <span className="mt-2.5 text-sm font-extrabold text-[#212121]">
                            {uploadingRx ? "Sedang mengunggah foto resep..." : "Pilih foto resep dari perangkat"}
                          </span>
                          <span className="mt-0.5 text-xs text-[#525C6A]">
                            Pastikan tulisan dokter dan nama pasien terlihat jelas
                          </span>
                        </>
                      )}
                    </label>
                    {fieldErrors.fotoResep && (
                      <p className="mt-1.5 text-xs font-semibold text-[#B91C1C]">
                        {fieldErrors.fotoResep}
                      </p>
                    )}
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Order Summary + Live Checklist + Active Submit Button */}
            <aside className="lg:col-span-5">
              <div className="sticky top-24 rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
                <h2 className="text-base font-extrabold text-[#212121]">Ringkasan Pesanan</h2>

                <div className="mt-4 space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.id_obat}
                      className="flex items-center gap-3 rounded-2xl border border-[#F1F5F9] bg-[#F4F6F9] p-3"
                    >
                      <img
                        src={item.gambar_url}
                        alt={item.nama_obat}
                        width={48}
                        height={48}
                        className="h-12 w-12 shrink-0 rounded-xl bg-white object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-sm font-bold text-[#212121]">
                            {item.nama_obat}
                          </p>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id_obat)}
                            aria-label={`Hapus ${item.nama_obat}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#525C6A] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <BpomBadge golongan={item.golongan} compact />
                          <span className="tabular-nums text-xs font-bold text-[#00874B]">
                            {formatRupiah(item.harga_jual * item.jumlah)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              item.jumlah <= 1
                                ? removeItem(item.id_obat)
                                : updateQty(item.id_obat, item.jumlah - 1)
                            }
                            aria-label={`Kurangi ${item.nama_obat}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#212121] transition-transform active:scale-90"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="tabular-nums min-w-[24px] text-center text-xs font-extrabold text-[#212121]">
                            {item.jumlah}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.id_obat, item.jumlah + 1)}
                            disabled={item.jumlah >= item.stok_aktif}
                            aria-label={`Tambah ${item.nama_obat}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00874B] text-white transition-transform active:scale-90 disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 space-y-2 border-t border-[#E5E7EB] pt-4 text-sm">
                  <div className="flex justify-between text-[#525C6A]">
                    <span>Total harga obat</span>
                    <span className="tabular-nums font-bold text-[#212121]">
                      {formatRupiah(subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#525C6A]">
                    <span>Biaya pengantaran</span>
                    <span className="tabular-nums font-bold text-[#212121]">
                      {biayaPengantaran === 0 ? "Gratis" : formatRupiah(biayaPengantaran)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#E5E7EB] pt-3 text-base font-extrabold text-[#212121]">
                    <span>Perkiraan total</span>
                    <span className="tabular-nums text-xl text-[#00874B]">
                      {formatRupiah(totalBayar)}
                    </span>
                  </div>
                </div>

                {/* Live Readiness Checklist */}
                <div className="mt-4 space-y-1.5 rounded-2xl bg-[#F4F6F9] p-3.5 text-xs">
                  <p className="font-bold text-[#212121]">Kelengkapan sebelum kirim:</p>
                  <div className={`flex items-center gap-2 ${phoneComplete ? "text-[#00874B]" : "text-[#525C6A]"}`}>
                    {phoneComplete ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
                    <span>Nomor HP aktif (min. 8 angka)</span>
                  </div>
                  {metode === "antar" && (
                    <div className={`flex items-center gap-2 ${addressComplete ? "text-[#00874B]" : "text-[#525C6A]"}`}>
                      {addressComplete ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
                      <span>Alamat lengkap pengantaran</span>
                    </div>
                  )}
                  {hasObatKeras && (
                    <>
                      <div className={`flex items-center gap-2 ${pasienComplete && dokterComplete ? "text-[#00874B]" : "text-[#525C6A]"}`}>
                        {pasienComplete && dokterComplete ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
                        <span>Nama pasien &amp; nama dokter</span>
                      </div>
                      <div className={`flex items-center gap-2 ${fotoComplete ? "text-[#00874B]" : "text-[#525C6A]"}`}>
                        {fotoComplete ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
                        <span>Foto resep dokter terunggah</span>
                      </div>
                    </>
                  )}
                </div>

                {/* Always-clickable submit button with clear inline validation on click */}
                <button
                  type="submit"
                  disabled={submitting || uploadingRx}
                  className="btn-primary mt-4 flex w-full gap-2 rounded-xl py-3.5 text-sm"
                >
                  {uploadingRx ? (
                    <span>Mengunggah foto resep...</span>
                  ) : submitting ? (
                    <span>Mengirim pesanan...</span>
                  ) : hasObatKeras ? (
                    <>
                      <span>Kirim Pesanan ke Apoteker</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      <span>Buat Pesanan &amp; Lanjut Bayar</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <p className="mt-3 text-center text-xs leading-relaxed text-[#525C6A]">
                  {hasObatKeras
                    ? "Setelah Anda klik kirim, resep langsung masuk ke antrean Apoteker. Pembayaran terbuka otomatis begitu resep disetujui."
                    : "Di halaman Pesanan Saya Anda bisa memilih transfer BCA, Mandiri, BRI, QRIS, atau bayar di apotek."}
                </p>
              </div>
            </aside>
          </form>
        )}
      </main>
    </div>
  );
}
