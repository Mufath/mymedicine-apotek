"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { signIn } from "@/lib/auth-client";
import { GoogleIcon } from "@/components/GoogleIcon";
import { getDefaultRouteByRole } from "@/lib/rbac-client";

export default function PelangganLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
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

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await signIn.email({
        email: email.trim(),
        password,
      });
      if (res.error) {
        setError("Email atau kata sandi belum sesuai. Periksa kembali lalu coba lagi.");
        setLoading(false);
        return;
      }
      const peran = (res.data?.user as { peran?: string } | undefined)?.peran;
      router.push(peran && peran !== "pelanggan" ? getDefaultRouteByRole(peran) : nextUrl);
      router.refresh();
    } catch {
      setError("Koneksi sedang terganggu. Coba beberapa saat lagi.");
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signIn.social({
        provider: "google",
        callbackURL: nextUrl,
      });
    } catch {
      setError("Gagal memulai masuk dengan Google. Coba lagi atau gunakan email.");
      setLoading(false);
    }
  }

  const showDemoLogin =
    process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

  function fillDemoCustomer() {
    setEmail("pelanggan@apotek-apsi.local");
    setPassword("apotek123");
    setError(null);
    setInfo("Akun demo Muhammad Fathurrabbany Muhasiby sudah diisi. Klik tombol Masuk untuk melanjutkan.");
  }

  return (
    <main className="min-h-screen bg-[#F4F6F9] px-4 py-6 sm:px-6 sm:py-10 lg:flex lg:items-center lg:justify-center">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white shadow-sm lg:grid-cols-12">
        {/* Form Panel — First on Mobile for Instant Access, Right on Desktop */}
        <div className="order-1 flex flex-col justify-center p-6 sm:p-10 lg:order-2 lg:col-span-6">
          <div className="mb-5 flex items-center justify-between lg:hidden">
            <Link href="/katalog" className="inline-flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00874B] text-white">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z" fill="#FFFFFF" />
                </svg>
              </span>
              <span className="text-base font-extrabold tracking-tight text-[#212121]">
                MyMedicine
              </span>
            </Link>
            <Link href="/katalog" className="text-xs font-bold text-[#00874B] hover:underline">
              Lihat Katalog
            </Link>
          </div>

          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#00874B]">
              Akun Pelanggan
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#212121]">
              Masuk ke MyMedicine
            </h1>
            <p className="mt-1 text-sm text-[#525C6A]">
              Lacak status pesanan, unggah resep dokter, dan lihat riwayat belanja Anda.
            </p>
          </div>

          {googleEnabled && (
            <>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="btn-secondary mt-6 flex w-full gap-3 rounded-xl py-3 text-sm"
              >
                <GoogleIcon size={20} />
                <span>Lanjutkan dengan Google</span>
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#E5E7EB]" />
                <span className="text-xs font-semibold text-[#525C6A]">
                  atau masuk dengan email
                </span>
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

          {info && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-[#A7F3D0] bg-[#EBFBF3] px-4 py-3 text-xs font-semibold text-[#006B3B]"
            >
              {info}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-bold text-[#212121]"
              >
                Alamat email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-bold text-[#212121]"
              >
                Kata sandi
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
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
              <span>{loading ? "Sedang masuk..." : "Masuk"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Demo Helper (aktif di dev / demo mode) */}
          {showDemoLogin && (
            <div className="mt-5 rounded-2xl border border-[#E5E7EB] bg-[#F4F6F9] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#525C6A]">
                  <span className="font-bold text-[#212121]">Ingin langsung mencoba?</span>{" "}
                  Pakai akun demo pelanggan.
                </div>
                <button
                  type="button"
                  onClick={fillDemoCustomer}
                  className="rounded-xl border border-[#A7F3D0] bg-[#EBFBF3] px-3.5 py-2 text-xs font-extrabold text-[#006B3B] transition-colors hover:bg-[#D1FAE5]"
                >
                  Isi Akun Demo
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5 border-t border-[#E5E7EB] pt-5 text-center text-sm text-[#525C6A]">
            <p>
              Belum punya akun?{" "}
              <Link
                href={nextUrl !== "/katalog" ? `/daftar?next=${encodeURIComponent(nextUrl)}` : "/daftar"}
                className="font-extrabold text-[#006B3B] hover:underline"
              >
                Daftar gratis di sini
              </Link>
            </p>
            <p className="text-xs text-[#525C6A]">
              Anda petugas MyMedicine?{" "}
              <Link href="/pegawai/masuk" className="font-bold text-[#212121] underline hover:text-[#00874B]">
                Masuk melalui portal pegawai
              </Link>
            </p>
          </div>
        </div>

        {/* Brand Reassurance Panel — Solid Deep Emerald (Zero Gradients) */}
        <div className="order-2 flex flex-col justify-between bg-[#065F46] p-7 text-white sm:p-10 lg:order-1 lg:col-span-6">
          <div>
            <Link href="/katalog" className="hidden items-center gap-2.5 lg:inline-flex">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#00874B]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z" fill="currentColor" />
                </svg>
              </span>
              <span className="text-lg font-extrabold tracking-tight text-white">MyMedicine</span>
            </Link>

            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#044735] px-3.5 py-1.5 text-xs font-bold text-white lg:mt-8">
              <ShieldCheck className="h-3.5 w-3.5 text-[#99F6E4]" />
              <span>Resep dicek Apoteker dulu sebelum Anda bayar</span>
            </div>

            <h2 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
              Tebus obat lebih tenang, tanpa antre panjang.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#E2F6EE]">
              Pilih obat sesuai keluhan harian Anda, unggah foto resep bila perlu, lalu ambil di apotek atau tunggu diantar langsung ke rumah.
            </p>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border-4 border-white/15 bg-[#044735]">
            <img
              src="/images/hero-apoteker.jpg"
              alt="Apoteker MyMedicine melayani pelanggan dengan ramah"
              width={600}
              height={360}
              className="h-52 w-full object-cover object-center"
            />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs font-semibold text-white">
            <div className="flex items-center gap-2 rounded-xl bg-[#044735] px-3.5 py-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#A7F3D0]" />
              <span>Masa berlaku obat terjamin</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-[#044735] px-3.5 py-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#A7F3D0]" />
              <span>Apoteker berlisensi (SIPA)</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
