"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  ArrowRight,
  Eye,
  EyeOff,
  ScanBarcode,
  FileCheck2,
  Package,
  BarChart3,
  ArrowLeft,
} from "lucide-react";
import { signIn } from "@/lib/auth-client";
import { getDefaultRouteByRole } from "@/lib/rbac-client";

const SHOW_DEMO_LOGIN =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

const DEMO_STAFF = [
  {
    username: "kasir",
    role: "Kasir",
    desc: "Penjualan langsung, pesanan online, & struk",
    activeCls: "border-[#00874B] bg-[#EBFBF3] text-[#006B3B]",
    icon: ScanBarcode,
  },
  {
    username: "apoteker",
    role: "Apoteker",
    desc: "Periksa & verifikasi resep dokter",
    activeCls: "border-[#00874B] bg-[#EBFBF3] text-[#006B3B]",
    icon: FileCheck2,
  },
  {
    username: "gudang",
    role: "Admin Gudang",
    desc: "Stok obat, surat pesanan, & data master",
    activeCls: "border-[#00874B] bg-[#EBFBF3] text-[#006B3B]",
    icon: Package,
  },
  {
    username: "pemilik",
    role: "Pemilik",
    desc: "Laporan omzet & laba apotek",
    activeCls: "border-[#00874B] bg-[#EBFBF3] text-[#006B3B]",
    icon: BarChart3,
  },
];

export default function PegawaiMasukPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await signIn.username({
        username: username.trim().toLowerCase(),
        password,
      });

      if (res.error) {
        setError(
          res.error.message?.includes("aktif")
            ? res.error.message
            : "Username atau kata sandi pegawai belum sesuai."
        );
        setLoading(false);
        return;
      }

      const peran = (res.data?.user as { peran?: string } | undefined)?.peran;
      router.push(getDefaultRouteByRole(peran));
      router.refresh();
    } catch {
      setError("Gagal menghubungi server. Coba lagi beberapa saat.");
      setLoading(false);
    }
  }

  function fillStaff(uname: string) {
    setUsername(uname);
    setPassword("apotek123");
    setError(null);
  }

  return (
    <main className="min-h-screen bg-[#F4F6F9] px-4 py-8 sm:px-6 lg:flex lg:items-center lg:justify-center">
      <div className="mx-auto w-full max-w-2xl rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#525C6A] transition-colors hover:text-[#00874B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke halaman pelanggan</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBFBF3] px-3 py-1 text-xs font-bold text-[#006B3B]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Akses Khusus Internal</span>
          </span>
        </div>

        <div className="mt-5">
          <h1 className="text-2xl font-extrabold text-[#212121] sm:text-3xl">
            Portal Pegawai MyMedicine
          </h1>
          <p className="mt-1.5 text-sm text-[#525C6A]">
            Demi keamanan data pasien dan pencatatan stok, pegawai masuk menggunakan username resmi dan kata sandi dari Admin Gudang.
          </p>
        </div>

        {/* 4 Demo Role Quick-Fill Cards (aktif di dev / demo mode) */}
        {SHOW_DEMO_LOGIN && (
          <div className="mt-6">
            <p className="mb-2.5 text-xs font-bold text-[#525C6A]">
              Pilih cepat peran untuk pengujian lokal (kata sandi: apotek123)
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {DEMO_STAFF.map((item) => {
                const Icon = item.icon;
                const selected = username === item.username;
                return (
                  <button
                    key={item.username}
                    type="button"
                    onClick={() => fillStaff(item.username)}
                    className={`flex flex-col items-start rounded-2xl border-2 p-3 text-left transition-all duration-150 active:scale-95 ${
                      selected
                        ? `${item.activeCls} shadow-xs`
                        : "border-[#E5E7EB] bg-[#F4F6F9] text-[#525C6A] hover:border-[#00874B] hover:bg-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="mt-2 text-xs font-extrabold text-[#212121]">{item.role}</span>
                    <span className="mt-0.5 text-[11px] leading-snug text-[#525C6A]">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-username" className="mb-1.5 block text-xs font-bold text-[#212121]">
                Username pegawai
              </label>
              <input
                id="staff-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="kasir / apoteker / gudang / pemilik"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="staff-password" className="mb-1.5 block text-xs font-bold text-[#212121]">
                Kata sandi
              </label>
              <div className="relative">
                <input
                  id="staff-password"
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
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#525C6A] transition-colors hover:bg-[#F4F6F9]"
                  aria-label={showPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary flex w-full gap-2 rounded-xl py-3.5 text-sm"
          >
            <span>{loading ? "Memverifikasi akun..." : "Masuk ke Ruang Kerja"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </main>
  );
}
