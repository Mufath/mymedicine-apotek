"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Upload,
  Store,
  Truck,
  XCircle,
  AlertCircle,
  RefreshCw,
  FileCheck2,
  CreditCard,
  QrCode,
  Banknote,
} from "lucide-react";
import { BpomBadge } from "@/components/BpomBadge";
import { SlidingTabs } from "@/components/SlidingTabs";
import { useSession } from "@/lib/auth-client";
import {
  BANK_ACCOUNTS,
  formatRupiah,
  formatStatusPesanan,
  formatTanggalWaktu,
} from "@/lib/format";

interface PesananItem {
  id_pesanan: number;
  no_pesanan: string;
  tgl_pesanan: string;
  metode_pengambilan: "ambil" | "antar";
  alamat_pengantaran: string | null;
  biaya_pengantaran: number;
  total_bayar: number;
  metode_pembayaran: string | null;
  bukti_bayar: string | null;
  status_bayar: string;
  status_pesanan: string;
  resep: {
    id_resep: number;
    nama_pasien: string;
    nama_dokter: string;
    status_verifikasi: string;
    catatan_apoteker: string | null;
    apoteker: { nama_pengguna: string } | null;
  } | null;
  detail: Array<{
    id_detail_pesanan: number;
    jumlah: number;
    harga_satuan: number;
    subtotal: number;
    status_item: string;
    obat: {
      nama_obat: string;
      golongan: string;
      satuan: string;
      gambar_url: string | null;
    };
  }>;
}

const STEPS = [
  { key: "diterima", label: "Diterima" },
  { key: "resep", label: "Cek Resep" },
  { key: "bayar", label: "Bayar" },
  { key: "diproses", label: "Disiapkan" },
  { key: "siap", label: "Siap / Antar" },
  { key: "selesai", label: "Selesai" },
];

function getStepIndex(order: PesananItem): number {
  switch (order.status_pesanan) {
    case "menunggu_resep":
      return 1;
    case "menunggu_bayar":
      return 2;
    case "diproses":
      return 3;
    case "siap":
    case "dikirim":
      return 4;
    case "selesai":
      return 5;
    default:
      return 0;
  }
}

export default function PesananSayaPage() {
  const { data: session, isPending } = useSession();
  const [orders, setOrders] = useState<PesananItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);

  const [payTab, setPayTab] = useState<"transfer" | "qris" | "tunai">("transfer");
  const [selectedBank, setSelectedBank] = useState<keyof typeof BANK_ACCOUNTS>("transfer_bca");
  const [copiedBank, setCopiedBank] = useState<string | null>(null);
  const [buktiUrl, setBuktiUrl] = useState("");
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const [submittingPay, setSubmittingPay] = useState(false);
  const [reuploadResepUrl, setReuploadResepUrl] = useState("");
  const [uploadingReupload, setUploadingReupload] = useState(false);
  const [submittingReupload, setSubmittingReupload] = useState(false);
  const [cancelModalOrder, setCancelModalOrder] = useState<PesananItem | null>(null);
  const [canceling, setCanceling] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [createdBanner, setCreatedBanner] = useState<{ no: string; isResep: boolean } | null>(null);

  const loadOrders = useCallback(async (preferNoPesanan?: string | null, preferId?: number | null) => {
    setLoading(true);
    try {
      const res = await fetch("/api/pesanan");
      if (!res.ok) {
        setOrders([]);
        return;
      }
      const data = await res.json();
      const list: PesananItem[] = Array.isArray(data.items) ? data.items : [];
      setOrders(list);
      setSelectedOrderId((prev) => {
        if (preferId) {
          const matchId = list.find((o) => o.id_pesanan === preferId);
          if (matchId) return matchId.id_pesanan;
        }
        if (preferNoPesanan) {
          const match = list.find((o) => o.no_pesanan === preferNoPesanan);
          if (match) return match.id_pesanan;
        }
        return prev && list.some((o) => o.id_pesanan === prev) ? prev : (list[0]?.id_pesanan ?? null);
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user) {
      const params = new URLSearchParams(window.location.search);
      const baru = params.get("baru");
      const idParam = Number(params.get("id"));
      const preferId = Number.isFinite(idParam) && idParam > 0 ? idParam : null;
      const isResep = params.get("resep") === "1";
      if (baru) {
        setCreatedBanner({ no: baru, isResep });
        window.history.replaceState({}, "", "/pesanan");
      }
      loadOrders(baru, preferId);
    } else if (!isPending) {
      setLoading(false);
    }
  }, [session, isPending, loadOrders]);

  const activeOrder = orders.find((o) => o.id_pesanan === selectedOrderId) ?? orders[0] ?? null;

  // Reset hanya ketika berpindah ke pesanan berbeda (bukan saat pindah tab bayar!)
  useEffect(() => {
    setBuktiUrl("");
    setReuploadResepUrl("");
    setMessage(null);
  }, [activeOrder?.id_pesanan]);

  // Auto-polling tiap 15 detik saat menunggu verifikasi apoteker atau konfirmasi kasir
  useEffect(() => {
    if (!activeOrder) return;
    const shouldPoll =
      activeOrder.status_pesanan === "menunggu_resep" ||
      activeOrder.status_bayar === "menunggu_konfirmasi";
    if (!shouldPoll) return;
    const timer = setInterval(() => {
      loadOrders(null, activeOrder.id_pesanan);
    }, 15000);
    return () => clearInterval(timer);
  }, [activeOrder, loadOrders]);

  useEffect(() => {
    if (activeOrder?.metode_pengambilan === "antar" && payTab === "tunai") {
      setPayTab("transfer");
    }
  }, [activeOrder?.metode_pengambilan, payTab]);

  useEffect(() => {
    if (!cancelModalOrder) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setCancelModalOrder(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cancelModalOrder]);

  async function handleCopyRek(rekening: string, id: string) {
    try {
      await navigator.clipboard.writeText(rekening.replace(/\s+/g, ""));
      setCopiedBank(id);
      setTimeout(() => setCopiedBank(null), 2000);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  }

  async function handleUploadBukti(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    setUploadingBukti(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "bukti_bayar");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Gagal mengunggah bukti pembayaran." });
      } else {
        setBuktiUrl(data.url);
      }
    } catch {
      setMessage({ type: "err", text: "Koneksi terganggu saat mengunggah bukti." });
    } finally {
      setUploadingBukti(false);
    }
  }

  async function handleReuploadResepFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    setUploadingReupload(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "resep");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Gagal mengunggah foto resep." });
      } else {
        setReuploadResepUrl(data.url);
      }
    } catch {
      setMessage({ type: "err", text: "Koneksi terganggu saat mengunggah foto resep." });
    } finally {
      setUploadingReupload(false);
    }
  }

  async function handleSubmitReuploadResep() {
    if (!activeOrder || !reuploadResepUrl) return;
    setMessage(null);
    setSubmittingReupload(true);
    try {
      const res = await fetch(`/api/pesanan/${activeOrder.id_pesanan}/resep`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ foto_resep: reuploadResepUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Gagal mengirim ulang foto resep." });
      } else {
        setReuploadResepUrl("");
        setMessage({
          type: "ok",
          text: "Foto resep baru sudah dikirim ke Apoteker. Status kembali menunggu pemeriksaan.",
        });
        await loadOrders(null, activeOrder.id_pesanan);
      }
    } catch {
      setMessage({ type: "err", text: "Gagal menghubungi server saat mengirim ulang resep." });
    } finally {
      setSubmittingReupload(false);
    }
  }

  async function handleSubmitPayment() {
    if (!activeOrder) return;
    setMessage(null);
    const metodePembayaran =
      payTab === "qris" ? "qris" : payTab === "tunai" ? "tunai_ambil" : selectedBank;

    if (payTab !== "tunai" && !buktiUrl) {
      setMessage({
        type: "err",
        text: "Unggah foto atau tangkapan layar bukti bayar terlebih dahulu.",
      });
      return;
    }

    setSubmittingPay(true);
    try {
      const res = await fetch(`/api/pesanan/${activeOrder.id_pesanan}/bayar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metode_pembayaran: metodePembayaran,
          bukti_bayar: payTab === "tunai" ? null : buktiUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Gagal mengirim konfirmasi pembayaran." });
      } else {
        setMessage({
          type: "ok",
          text:
            payTab === "tunai"
              ? "Pilihan bayar di apotek sudah dicatat. Tunjukkan nomor pesanan ini ke Kasir saat Anda datang mengambil obat."
              : "Bukti pembayaran sudah diterima. Kasir MyMedicine akan segera memeriksa dan menyiapkan obat Anda.",
        });
        await loadOrders();
      }
    } finally {
      setSubmittingPay(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelModalOrder) return;
    setCanceling(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/pesanan/${cancelModalOrder.id_pesanan}/batal`, {
        method: "PATCH",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCancelModalOrder(null);
        setMessage({ type: "ok", text: "Pesanan berhasil dibatalkan dengan aman." });
        await loadOrders();
      } else {
        setCancelModalOrder(null);
        setMessage({ type: "err", text: data.error || "Pesanan belum dapat dibatalkan." });
      }
    } catch {
      setMessage({ type: "err", text: "Koneksi terganggu saat membatalkan pesanan." });
    } finally {
      setCanceling(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-28">
      <main id="konten-utama" className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-[#212121] sm:text-3xl">Pesanan Saya</h1>
            <p className="mt-1 text-sm text-[#525C6A]">
              Pantau pemeriksaan resep, lakukan pembayaran, dan cek status penyiapan obat Anda.
            </p>
          </div>
          {session?.user && (
            <button
              type="button"
              onClick={() => loadOrders()}
              className="btn-secondary gap-2 rounded-xl px-4 py-2 text-xs"
            >
              <RefreshCw className="h-4 w-4 text-[#00874B]" />
              <span>Segarkan Status</span>
            </button>
          )}
        </div>

        {createdBanner && (
          <div
            role="status"
            className="animate-panel-in mt-5 flex flex-wrap items-start justify-between gap-3 rounded-2xl border-2 border-[#00874B] bg-[#EBFBF3] p-4"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#00874B]" />
              <div className="text-xs leading-relaxed">
                <p className="text-sm font-extrabold text-[#006B3B]">
                  {createdBanner.isResep
                    ? `Pesanan ${createdBanner.no} berhasil dikirim ke Apoteker!`
                    : `Pesanan ${createdBanner.no} berhasil dibuat!`}
                </p>
                <p className="mt-0.5 text-[#212121]">
                  {createdBanner.isResep
                    ? "Foto resep Anda sudah masuk ke antrean pemeriksaan Apoteker. Anda belum perlu membayar sekarang — pilihan Transfer Bank, QRIS, atau Bayar di Apotek akan terbuka otomatis di halaman ini setelah resep disetujui."
                    : "Silakan pilih metode pembayaran (Transfer Bank, QRIS, atau Bayar di Apotek) di bawah ini untuk menyelesaikan pesanan."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCreatedBanner(null)}
              className="rounded-lg px-2.5 py-1 text-xs font-bold text-[#006B3B] hover:bg-white/70"
            >
              Tutup
            </button>
          </div>
        )}

        {!isPending && !session?.user ? (
          <div className="animate-panel-in mt-6 rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center">
            <h2 className="text-lg font-extrabold text-[#212121]">
              Masuk untuk melihat pesanan Anda
            </h2>
            <p className="mt-1 text-sm text-[#525C6A]">
              Gunakan akun pelanggan MyMedicine untuk melacak resep dan melakukan pembayaran.
            </p>
            <Link href="/login" className="btn-primary mt-5 inline-flex rounded-xl px-6 py-3 text-sm">
              Masuk sebagai Pelanggan
            </Link>
          </div>
        ) : loading ? (
          <div className="mt-6 h-72 animate-pulse rounded-3xl border border-[#E5E7EB] bg-white" />
        ) : orders.length === 0 ? (
          <div className="animate-panel-in mt-6 rounded-3xl border border-[#E5E7EB] bg-white p-10 text-center">
            <h2 className="text-lg font-extrabold text-[#212121]">Belum ada pesanan online</h2>
            <p className="mt-1 text-sm text-[#525C6A]">
              Mulai pilih obat bebas atau obat resep dari katalog MyMedicine.
            </p>
            <Link href="/katalog" className="btn-primary mt-5 inline-flex rounded-xl px-6 py-3 text-sm">
              Buka Katalog Obat
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Order List Selector */}
            <div className="space-y-3 lg:col-span-4">
              {orders.map((order) => {
                const badge = formatStatusPesanan(order.status_pesanan);
                const selected = activeOrder?.id_pesanan === order.id_pesanan;
                return (
                  <button
                    key={order.id_pesanan}
                    type="button"
                    onClick={() => setSelectedOrderId(order.id_pesanan)}
                    className={`w-full rounded-2xl border-2 p-4 text-left transition-all duration-150 active:scale-[0.99] ${
                      selected
                        ? "border-[#00874B] bg-white shadow-sm"
                        : "border-[#E5E7EB] bg-white/80 hover:border-[#A7F3D0] hover:bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="tabular-nums text-xs font-extrabold text-[#212121]">
                        {order.no_pesanan}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[#525C6A]">
                      {formatTanggalWaktu(order.tgl_pesanan)}
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5">
                      <span className="text-xs font-semibold text-[#525C6A]">
                        {order.detail.length} jenis obat
                      </span>
                      <span className="tabular-nums text-sm font-extrabold text-[#00874B]">
                        {formatRupiah(order.total_bayar)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Order Detail */}
            {activeOrder && (
              <div
                key={activeOrder.id_pesanan}
                className="animate-panel-in space-y-5 lg:col-span-8"
              >
                {message && (
                  <div
                    role={message.type === "err" ? "alert" : "status"}
                    className={`animate-panel-in rounded-2xl border px-4 py-3 text-xs font-semibold ${
                      message.type === "ok"
                        ? "border-[#A7F3D0] bg-[#EBFBF3] text-[#006B3B]"
                        : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                    }`}
                  >
                    {message.text}
                  </div>
                )}

                {/* 6-Step Progress Tracker */}
                <section className="rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="tabular-nums text-xs font-extrabold text-[#00874B]">
                        {activeOrder.no_pesanan}
                      </span>
                      <h2 className="mt-0.5 text-xl font-extrabold text-[#212121]">
                        {formatStatusPesanan(activeOrder.status_pesanan).label}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#525C6A]">
                        {activeOrder.metode_pengambilan === "antar" ? (
                          <>
                            <Truck className="h-3.5 w-3.5" />
                            <span>Diantar ke {activeOrder.alamat_pengantaran}</span>
                          </>
                        ) : (
                          <>
                            <Store className="h-3.5 w-3.5" />
                            <span>Diambil langsung di Apotek MyMedicine</span>
                          </>
                        )}
                      </p>
                    </div>

                    {["menunggu_resep", "menunggu_bayar"].includes(activeOrder.status_pesanan) &&
                      activeOrder.status_bayar === "belum_bayar" && (
                        <button
                          type="button"
                          onClick={() => setCancelModalOrder(activeOrder)}
                          className="btn-danger rounded-xl px-3.5 py-2 text-xs"
                        >
                          Batalkan Pesanan
                        </button>
                      )}
                  </div>

                  {!["batal", "ditolak"].includes(activeOrder.status_pesanan) && (
                    <div className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {STEPS.map((step, idx) => {
                        const cur = getStepIndex(activeOrder);
                        const done = idx < cur || activeOrder.status_pesanan === "selesai";
                        const current = idx === cur && activeOrder.status_pesanan !== "selesai";
                        return (
                          <div
                            key={step.key}
                            className={`flex flex-col items-center rounded-xl p-2.5 text-center transition-all duration-200 ${
                              done
                                ? "bg-[#EBFBF3] text-[#006B3B]"
                                : current
                                  ? "bg-[#00874B] text-white shadow-xs"
                                  : "bg-[#F4F6F9] text-[#6D7588]"
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <Clock className="h-4 w-4" />
                            )}
                            <span className="mt-1.5 text-xs font-bold leading-tight">
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Pharmacist Verification Info */}
                  {activeOrder.resep && (
                    <div
                      className={`mt-5 rounded-2xl border p-4 ${
                        activeOrder.resep.status_verifikasi === "ditolak"
                          ? "border-[#FECACA] bg-[#FEF2F2]"
                          : activeOrder.resep.status_verifikasi === "menunggu"
                            ? "border-[#FDE68A] bg-[#FFFBEB]"
                            : "border-[#A7F3D0] bg-[#EBFBF3]"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {activeOrder.resep.status_verifikasi === "ditolak" ? (
                          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" />
                        ) : (
                          <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-[#006B3B]" />
                        )}
                        <div className="min-w-0 flex-1 text-xs leading-relaxed">
                          <p className="font-extrabold text-[#212121]">
                            {activeOrder.resep.status_verifikasi === "menunggu"
                              ? "Resep Anda sedang diperiksa oleh Apoteker"
                              : activeOrder.resep.status_verifikasi === "ditolak"
                                ? "Resep belum dapat dipenuhi"
                                : `Resep telah diverifikasi oleh ${activeOrder.resep.apoteker?.nama_pengguna ?? "Apoteker MyMedicine"}`}
                          </p>
                          <p className="mt-0.5 text-[#525C6A]">
                            Pasien: {activeOrder.resep.nama_pasien} | Dokter: {activeOrder.resep.nama_dokter}
                          </p>
                          {activeOrder.resep.catatan_apoteker && (
                            <p className="mt-1.5 rounded-xl bg-white px-3 py-2 font-semibold text-[#212121]">
                              Catatan Apoteker: {activeOrder.resep.catatan_apoteker}
                            </p>
                          )}
                          {activeOrder.status_pesanan === "menunggu_resep" && (
                            <p className="mt-1.5 font-bold text-[#92400E]">
                              Perkiraan pemeriksaan ± 5–15 menit (07.00–22.00 WIB). Halaman diperbarui otomatis setiap 15 detik.
                            </p>
                          )}
                          {activeOrder.status_pesanan === "ditolak" && (
                            <div className="mt-3 rounded-xl border border-[#FECACA] bg-white p-3">
                              <p className="font-extrabold text-[#212121]">
                                Unggah Ulang Foto Resep
                              </p>
                              <p className="mt-0.5 text-[#525C6A]">
                                Anda tidak perlu membuat pesanan dari awal. Unggah foto resep yang lebih jelas di sini untuk diperiksa kembali.
                              </p>
                              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                                <label
                                  htmlFor="reupload-foto-resep"
                                  className="btn-secondary cursor-pointer gap-1.5 rounded-xl px-3.5 py-2 text-xs focus-within:ring-2 focus-within:ring-[#006B3B] focus-within:ring-offset-2"
                                >
                                  <Upload className="h-3.5 w-3.5 text-[#006B3B]" />
                                  <span>
                                    {uploadingReupload
                                      ? "Mengunggah..."
                                      : reuploadResepUrl
                                        ? "Ganti Foto Resep"
                                        : "Pilih Foto Resep Baru"}
                                  </span>
                                  <input
                                    id="reupload-foto-resep"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleReuploadResepFile}
                                    className="sr-only"
                                  />
                                </label>
                                {reuploadResepUrl && (
                                  <button
                                    type="button"
                                    disabled={submittingReupload}
                                    onClick={handleSubmitReuploadResep}
                                    className="btn-primary rounded-xl px-4 py-2 text-xs"
                                  >
                                    {submittingReupload ? "Mengirim..." : "Kirim Ulang ke Apoteker"}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* Waiting for Pharmacist Approval Notice (Explains clearly why payment is locked) */}
                {activeOrder.status_pesanan === "menunggu_resep" && (
                  <section className="rounded-3xl border-2 border-[#FDE68A] bg-[#FFFBEB] p-6 shadow-2xs">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#92400E] shadow-2xs">
                          <Clock className="h-5 w-5" />
                        </span>
                        <div className="text-xs leading-relaxed">
                          <h3 className="text-base font-extrabold text-[#212121]">
                            Pembayaran menunggu pemeriksaan Apoteker
                          </h3>
                          <p className="mt-1 text-[#525C6A]">
                            Anda <strong>belum perlu membayar</strong> pada tahap ini. Apoteker MyMedicine sedang memeriksa foto resep dan ketersediaan stok agar Anda tidak salah bayar. Begitu disetujui, tombol Transfer Bank, QRIS, atau Bayar di Apotek akan muncul otomatis di sini.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => loadOrders()}
                        className="btn-secondary shrink-0 gap-1.5 rounded-xl px-4 py-2 text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[#00874B]" />
                        <span>Cek Status Sekarang</span>
                      </button>
                    </div>
                  </section>
                )}

                {/* Payment Switcher */}
                {activeOrder.status_pesanan === "menunggu_bayar" && (
                  <section className="rounded-3xl border-2 border-[#00874B] bg-white p-6 shadow-2xs">
                    {activeOrder.status_bayar === "menunggu_konfirmasi" ? (
                      <div className="flex items-start gap-3 rounded-2xl bg-[#EBFBF3] p-4">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#00874B]" />
                        <div>
                          <p className="text-sm font-extrabold text-[#212121]">
                            Konfirmasi pembayaran Anda sudah kami terima
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#525C6A]">
                            {activeOrder.metode_pembayaran === "tunai_ambil"
                              ? "Anda memilih bayar di apotek saat mengambil obat. Tunjukkan nomor pesanan ini ke Kasir MyMedicine."
                              : "Kasir sedang memeriksa bukti pembayaran Anda. Begitu dikonfirmasi lunas, obat segera disiapkan."}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div>
                          <h3 className="text-base font-extrabold text-[#212121]">
                            Pilih metode pembayaran
                          </h3>
                          <p className="text-xs text-[#525C6A]">
                            Total yang perlu dibayar:{" "}
                            <strong className="tabular-nums text-[#00874B]">
                              {formatRupiah(activeOrder.total_bayar)}
                            </strong>
                          </p>
                        </div>

                        {/* Gliding Payment Segmented Switcher */}
                        <SlidingTabs
                          ariaLabel="Pilih metode pembayaran"
                          variant="surface"
                          fullWidth
                          className="mt-4"
                          value={payTab}
                          onChange={(val) => setPayTab(val as "transfer" | "qris" | "tunai")}
                          items={[
                            {
                              id: "transfer",
                              label: "Transfer Bank",
                              icon: <CreditCard className="h-4 w-4" />,
                            },
                            {
                              id: "qris",
                              label: "QRIS",
                              icon: <QrCode className="h-4 w-4" />,
                            },
                            ...(activeOrder.metode_pengambilan === "ambil"
                              ? [
                                  {
                                    id: "tunai",
                                    label: "Bayar di Apotek",
                                    icon: <Banknote className="h-4 w-4" />,
                                  },
                                ]
                              : []),
                          ]}
                        />

                        {/* Animated Tab Content */}
                        <div key={payTab} className="animate-panel-in">
                          {payTab === "transfer" && (
                            <div className="mt-5 space-y-4">
                              <div className="grid grid-cols-3 gap-2.5">
                                {(Object.keys(BANK_ACCOUNTS) as Array<keyof typeof BANK_ACCOUNTS>).map(
                                  (bankKey) => {
                                    const bank = BANK_ACCOUNTS[bankKey];
                                    const active = selectedBank === bankKey;
                                    return (
                                      <button
                                        key={bank.id}
                                        type="button"
                                        onClick={() => setSelectedBank(bankKey)}
                                        className={`flex flex-col items-center justify-center rounded-2xl border-2 p-3 transition-all duration-150 active:scale-95 ${
                                          active
                                            ? "border-[#00874B] bg-[#EBFBF3]"
                                            : "border-[#E5E7EB] bg-white hover:border-[#A7F3D0]"
                                        }`}
                                      >
                                        <img
                                          src={bank.logo}
                                          alt={`Logo Bank ${bank.bank}`}
                                          className="h-7 w-auto object-contain"
                                        />
                                        <span className="mt-1.5 text-xs font-bold text-[#212121]">
                                          Bank {bank.bank}
                                        </span>
                                      </button>
                                    );
                                  }
                                )}
                              </div>

                              {(() => {
                                const bank = BANK_ACCOUNTS[selectedBank];
                                return (
                                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F4F6F9] p-4">
                                    <div>
                                      <p className="text-xs font-semibold text-[#525C6A]">
                                        Nomor rekening Bank {bank.bank}
                                      </p>
                                      <p className="tabular-nums mt-0.5 text-lg font-extrabold tracking-wide text-[#212121]">
                                        {bank.rekening}
                                      </p>
                                      <p className="text-xs font-medium text-[#525C6A]">
                                        a.n. {bank.atasNama}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyRek(bank.rekening, bank.id)}
                                      className="btn-secondary gap-1.5 rounded-xl px-4 py-2 text-xs"
                                    >
                                      {copiedBank === bank.id ? (
                                        <>
                                          <Check className="h-4 w-4 text-[#00874B]" />
                                          <span className="text-[#00874B]">Tersalin</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-4 w-4" />
                                          <span>Salin Rekening</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                );
                              })()}
                            </div>
                          )}

                          {payTab === "qris" && (
                            <div className="mt-5 flex flex-col items-center rounded-2xl border border-[#E5E7EB] bg-[#F4F6F9] p-5 text-center">
                              <img
                                src="/logos/qris.png"
                                alt="Logo resmi QRIS"
                                className="h-8 w-auto object-contain"
                              />
                              <p className="mt-1 text-xs font-semibold text-[#525C6A]">
                                Pindai memakai m-Banking atau dompet digital apa saja
                              </p>
                              <div className="mt-3 rounded-2xl bg-white p-4 shadow-xs">
                                <img
                                  src="/logos/qris-code.png"
                                  alt="Kode QRIS MyMedicine Surabaya"
                                  width={176}
                                  height={176}
                                  className="h-44 w-44 object-contain"
                                />
                              </div>
                              <p className="tabular-nums mt-3 text-base font-extrabold text-[#00874B]">
                                Nominal tepat: {formatRupiah(activeOrder.total_bayar)}
                              </p>
                            </div>
                          )}

                          {payTab === "tunai" && (
                            <div className="mt-5 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs leading-relaxed text-[#92400E]">
                              <p className="font-extrabold">Bayar langsung di meja Kasir MyMedicine</p>
                              <p className="mt-1">
                                Cocok bila Anda ingin datang langsung mengambil obat sambil membayar tunai, kartu debit, atau QRIS di kasir.
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Upload Bukti Bayar with Preview */}
                        {payTab !== "tunai" && (
                          <div className="mt-4">
                            <span className="mb-1.5 block text-xs font-bold text-[#212121]">
                              Unggah bukti pembayaran (JPG, PNG, atau PDF)
                            </span>
                            <label
                              htmlFor="upload-bukti-bayar"
                              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#94A3B8] bg-[#F4F6F9] p-4 text-center transition-colors focus-within:ring-2 focus-within:ring-[#006B3B] focus-within:ring-offset-2 hover:border-[#00874B] hover:bg-[#EBFBF3]/40"
                            >
                              <input
                                id="upload-bukti-bayar"
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                onChange={handleUploadBukti}
                                className="sr-only"
                              />
                              {buktiUrl ? (
                                <div className="flex flex-col items-center gap-2">
                                  {!buktiUrl.toLowerCase().endsWith(".pdf") && (
                                    <img
                                      src={buktiUrl}
                                      alt="Pratinjau bukti pembayaran"
                                      className="h-28 w-auto rounded-xl border border-[#E5E7EB] object-contain"
                                    />
                                  )}
                                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D]">
                                    <CheckCircle2 className="h-4 w-4" />
                                    Bukti pembayaran siap dikirim (klik untuk ganti)
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 text-xs font-bold text-[#212121]">
                                  <Upload className="h-4 w-4 text-[#00874B]" />
                                  <span>
                                    {uploadingBukti
                                      ? "Sedang mengunggah bukti..."
                                      : "Pilih tangkapan layar atau foto struk transfer"}
                                  </span>
                                </div>
                              )}
                            </label>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={handleSubmitPayment}
                          disabled={submittingPay || (payTab !== "tunai" && !buktiUrl)}
                          className="btn-primary mt-5 w-full rounded-xl py-3.5 text-sm"
                        >
                          {submittingPay
                            ? "Mengirim konfirmasi..."
                            : payTab === "tunai"
                              ? "Konfirmasi Bayar di Apotek"
                              : "Kirim Bukti Pembayaran"}
                        </button>
                      </>
                    )}
                  </section>
                )}

                {/* Detail Obat pada Pesanan */}
                <section className="rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
                  <h3 className="text-base font-extrabold text-[#212121]">Daftar Obat Pesanan</h3>
                  <div className="mt-4 space-y-3">
                    {activeOrder.detail.map((d) => (
                      <div
                        key={d.id_detail_pesanan}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F6F9] p-3.5"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[#212121]">{d.obat.nama_obat}</p>
                            <BpomBadge golongan={d.obat.golongan} compact />
                            {d.status_item === "disesuaikan" && (
                              <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                                Disesuaikan Apoteker
                              </span>
                            )}
                            {d.status_item === "ditolak" && (
                              <span className="rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                                Tidak Disetujui
                              </span>
                            )}
                          </div>
                          <p className="tabular-nums mt-1 text-xs text-[#525C6A]">
                            {d.jumlah} {d.obat.satuan.toLowerCase()} × {formatRupiah(d.harga_satuan)}
                          </p>
                        </div>
                        <span className="tabular-nums text-sm font-extrabold text-[#212121]">
                          {formatRupiah(d.subtotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 space-y-1.5 border-t border-[#E5E7EB] pt-4 text-sm">
                    <div className="flex justify-between text-[#525C6A]">
                      <span>Biaya pengantaran</span>
                      <span className="tabular-nums font-bold text-[#212121]">
                        {activeOrder.biaya_pengantaran === 0
                          ? "Gratis"
                          : formatRupiah(activeOrder.biaya_pengantaran)}
                      </span>
                    </div>
                    <div className="flex justify-between text-base font-extrabold text-[#212121]">
                      <span>Total pembayaran</span>
                      <span className="tabular-nums text-lg text-[#00874B]">
                        {formatRupiah(activeOrder.total_bayar)}
                      </span>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Cancel Confirmation Modal */}
      {cancelModalOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-batal-pesanan"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[2px]"
          onClick={() => setCancelModalOrder(null)}
        >
          <div
            className="animate-modal-pop w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#B91C1C]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h3 id="judul-batal-pesanan" className="mt-4 text-lg font-extrabold text-[#212121]">
              Batalkan pesanan {cancelModalOrder.no_pesanan}?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#525C6A]">
              Pesanan ini belum dibayar lunas sehingga bisa dibatalkan tanpa biaya apa pun. Anda selalu bisa memesan ulang kapan saja.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setCancelModalOrder(null)}
                className="btn-secondary flex-1 rounded-xl py-2.5 text-sm"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={canceling}
                onClick={handleConfirmCancel}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#991B1B] disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                <span>{canceling ? "Membatalkan..." : "Ya, Batalkan"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
