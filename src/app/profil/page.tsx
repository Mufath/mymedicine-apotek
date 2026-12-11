"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Save, User, AlertCircle } from "lucide-react";
import { useSession } from "@/lib/auth-client";
import { formatTanggal } from "@/lib/format";

export default function ProfilPelangganPage() {
  const { data: session, isPending } = useSession();
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [telepon, setTelepon] = useState("");
  const [alamat, setAlamat] = useState("");
  const [tglDaftar, setTglDaftar] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!session?.user) {
      if (!isPending) setLoadingProfile(false);
      return;
    }
    fetch("/api/profil")
      .then((r) => r.json())
      .then((d) => {
        if (d.profil) {
          setNama(d.profil.nama_pelanggan ?? "");
          setEmail(d.profil.email ?? "");
          setTelepon(d.profil.telepon === "-" ? "" : (d.profil.telepon ?? ""));
          setAlamat(d.profil.alamat === "-" ? "" : (d.profil.alamat ?? ""));
          setTglDaftar(d.profil.tgl_daftar ?? null);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingProfile(false));
  }, [session, isPending]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/profil", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama_pelanggan: nama, telepon, alamat }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setFeedback({
          type: "ok",
          text: "Perubahan profil dan alamat utama Anda sudah tersimpan.",
        });
      } else {
        setFeedback({
          type: "err",
          text: data.error || "Gagal menyimpan profil. Periksa kembali isian Anda.",
        });
      }
    } catch {
      setFeedback({ type: "err", text: "Koneksi terganggu. Coba simpan ulang." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-28">
      <main id="konten-utama" className="mx-auto max-w-2xl px-4 pt-6 sm:px-6">
        <h1 className="text-2xl font-extrabold text-[#212121] sm:text-3xl">Profil Saya</h1>
        <p className="mt-1 text-sm text-[#525C6A]">
          Simpan nomor HP dan alamat utama agar proses checkout di MyMedicine lebih cepat.
        </p>

        {!isPending && !session?.user ? (
          <div className="animate-panel-in mt-6 rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center">
            <h2 className="text-lg font-extrabold text-[#212121]">Masuk untuk mengelola profil</h2>
            <Link href="/login" className="btn-primary mt-5 inline-flex rounded-xl px-6 py-3 text-sm">
              Masuk Sekarang
            </Link>
          </div>
        ) : loadingProfile ? (
          <div className="mt-6 h-80 animate-pulse rounded-3xl border border-[#E5E7EB] bg-white" />
        ) : (
          <form
            onSubmit={handleSave}
            className="animate-panel-in mt-6 space-y-5 rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xs sm:p-8"
          >
            <div className="flex items-center gap-4 border-b border-[#F1F5F9] pb-5">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EBFBF3] text-[#00874B]">
                <User className="h-7 w-7" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-extrabold text-[#212121]">{nama || "Pelanggan"}</p>
                <p className="truncate text-xs text-[#525C6A]">
                  {email} {tglDaftar ? `| Bergabung sejak ${formatTanggal(tglDaftar)}` : ""}
                </p>
              </div>
            </div>

            {feedback && (
              <div
                role={feedback.type === "err" ? "alert" : "status"}
                className={`animate-panel-in flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
                  feedback.type === "ok"
                    ? "border-[#A7F3D0] bg-[#EBFBF3] text-[#006B3B]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                {feedback.type === "ok" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <div>
              <label htmlFor="profil-nama" className="mb-1.5 block text-xs font-bold text-[#212121]">
                Nama lengkap
              </label>
              <input
                id="profil-nama"
                type="text"
                autoComplete="name"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="profil-hp" className="mb-1.5 block text-xs font-bold text-[#212121]">
                Nomor HP aktif
              </label>
              <input
                id="profil-hp"
                type="tel"
                autoComplete="tel"
                value={telepon}
                onChange={(e) => setTelepon(e.target.value)}
                placeholder="081234567890"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="profil-alamat" className="mb-1.5 block text-xs font-bold text-[#212121]">
                Alamat pengantaran utama
              </label>
              <textarea
                id="profil-alamat"
                rows={3}
                autoComplete="street-address"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                placeholder="Masukkan alamat lengkap Anda"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-base font-medium text-[#212121] outline-none transition-colors focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20 sm:text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary gap-2 rounded-xl px-6 py-3 text-sm"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Menyimpan..." : "Simpan Profil"}</span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
