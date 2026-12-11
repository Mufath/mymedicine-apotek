"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { signIn, signUp } from "@/lib/auth-client";
import { GoogleIcon } from "@/components/GoogleIcon";

export default function DaftarPelangganPage() {
  const router = useRouter();
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [telepon, setTelepon] = useState("");
  const [alamat, setAlamat] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextUrl, setNextUrl] = useState("/katalog");

  useEffect(() => {
    const rawNext = new URLSearchParams(window.location.search).get("next") ?? "";
    if (rawNext.startsWith("/") && !rawNext.startsWith("//")) {
      setNextUrl(rawNext);
    }
    fetch("/api/auth-config")
      .then((r) => r.json())
      .then((d) => setGoogleEnabled(Boolean(d.googleEnabled)))
      .catch(() => setGoogleEnabled(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Kata sandi minimal 6 karakter agar akun Anda aman.");
      return;
    }

    setLoading(true);
    try {
      const res = await signUp.email({
        email: email.trim(),
        password,
        name: nama.trim(),
      });

      if (res.error) {
        setError(res.error.message || "Email ini mungkin sudah terdaftar. Coba masuk langsung.");
        setLoading(false);
        return;
      }

      // Lengkapi nomor telepon dan alamat pada tabel pelanggan
      const profRes = await fetch("/api/profil", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama_pelanggan: nama.trim(),
          telepon: telepon.trim(),
          alamat: alamat.trim(),
        }),
      });
      if (!profRes.ok) {
        // Tetap arahkan ke tujuan; pelanggan bisa melengkapi profil di checkout/profil
      }

      router.push(nextUrl);
      router.refresh();
    } catch {
      setError("Pendaftaran belum berhasil. Silakan periksa koneksi lalu coba lagi.");
      setLoading(false);
    }
  }

  async function handleGoogleSignup() {
    setError(null);
    setLoading(true);
    try {
      await signIn.social({
        provider: "google",
        callbackURL: nextUrl,
      });
    } catch {
      setError("Gagal mendaftar dengan Google. Coba lagi atau gunakan formulir email.");
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F4F6F9] px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center">
      <div className="mx-auto w-full max-w-xl rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-10">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg py-1 text-xs font-bold text-[#525C6A] transition-colors hover:text-[#00874B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke halaman masuk</span>
          </Link>
          <span className="text-sm font-extrabold text-[#00874B]">MyMedicine</span>
        </div>

        <h1 className="mt-4 text-2xl font-extrabold text-[#212121]">Buat Akun Pelanggan</h1>
        <p className="mt-1 text-sm text-[#525C6A]">
          Satu akun untuk memesan obat, mengunggah resep dokter, dan menyimpan alamat antar Anda.
        </p>

        {googleEnabled && (
          <>
            <button
              type="button"
              onClick={handleGoogleSignup}
              disabled={loading}
              className="btn-secondary mt-5 flex w-full gap-3 rounded-xl py-3 text-sm"
            >
              <GoogleIcon size={20} />
              <span>Daftar cepat dengan Google</span>
            </button>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E5E7EB]" />
              <span className="text-xs font-semibold text-[#525C6A]">atau isi data singkat</span>
              <div className="h-px flex-1 bg-[#E5E7EB]" />
            </div>
          </>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="daftar-nama" className="mb-1.5 block text-xs font-bold text-[#212121]">
                Nama lengkap
              </label>
              <input
                id="daftar-nama"
                type="text"
                autoComplete="name"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Budi Santoso"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
            </div>
            <div>
              <label htmlFor="daftar-hp" className="mb-1.5 block text-xs font-bold text-[#212121]">
                Nomor HP aktif
              </label>
              <input
                id="daftar-hp"
                type="tel"
                autoComplete="tel"
                required
                value={telepon}
                onChange={(e) => setTelepon(e.target.value)}
                placeholder="081234567890"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="daftar-email" className="mb-1.5 block text-xs font-bold text-[#212121]">
              Alamat email
            </label>
            <input
              id="daftar-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="budi@email.com"
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
            />
          </div>

          <div>
            <label htmlFor="daftar-alamat" className="mb-1.5 block text-xs font-bold text-[#212121]">
              Alamat pengantaran utama <span className="font-normal text-[#525C6A]">(opsional)</span>
            </label>
            <textarea
              id="daftar-alamat"
              rows={2}
              autoComplete="street-address"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              placeholder="Contoh: Jl. Dharmawangsa No. 12, Surabaya"
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
            />
          </div>

          <div>
            <label htmlFor="daftar-password" className="mb-1.5 block text-xs font-bold text-[#212121]">
              Kata sandi (minimal 6 karakter)
            </label>
            <div className="relative">
              <input
                id="daftar-password"
                type={showPass ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Buat kata sandi yang mudah diingat"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 pr-12 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#525C6A] transition-colors hover:bg-[#F4F6F9] hover:text-[#212121]"
                aria-label={showPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary flex w-full gap-2 rounded-xl py-3.5 text-sm"
          >
            <span>{loading ? "Membuat akun..." : "Buat Akun & Mulai Belanja"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </main>
  );
}
