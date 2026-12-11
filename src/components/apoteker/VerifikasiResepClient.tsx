"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Plus,
  Minus,
  FileText,
  RotateCcw,
  Maximize2,
  X,
  PhoneCall,
} from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { BpomBadge } from "@/components/BpomBadge";
import { SlidingTabs } from "@/components/SlidingTabs";
import { formatRupiah, formatStatusVerifikasi, formatTanggal } from "@/lib/format";

interface OnlineRx {
  id_resep: number;
  nama_pasien: string;
  nama_dokter: string;
  tgl_resep: string;
  foto_resep: string | null;
  status_verifikasi: string;
  catatan_apoteker: string | null;
  pelanggan: { nama_pelanggan: string; telepon: string } | null;
  pesanan: {
    id_pesanan: number;
    no_pesanan: string;
    biaya_pengantaran: number;
    total_bayar: number;
    detail: Array<{
      id_detail_pesanan: number;
      nama_obat: string;
      golongan: string;
      satuan: string;
      jumlah: number;
      harga_satuan: number;
      stok_aktif: number;
      ed_terdekat: string | null;
      status_item: string;
    }>;
  };
}

interface WalkInRx {
  id_resep: number;
  nama_pasien: string;
  nama_dokter: string;
  tgl_resep: string;
  status_verifikasi: string;
  catatan_apoteker: string | null;
}

const NOTE_CHIPS = [
  "Resep sesuai, silakan lanjutkan pembayaran.",
  "Jumlah obat disesuaikan dengan ketersediaan stok aktif.",
  "Mohon unggah ulang foto resep yang lebih terang dan terbaca jelas.",
  "Resep melewati masa berlaku, mohon konsultasikan kembali ke dokter.",
];

export function VerifikasiResepClient({
  userName,
  role,
}: {
  userName: string;
  role: "apoteker" | "pemilik";
}) {
  const [tab, setTab] = useState<"online" | "kasir">("online");
  const [loading, setLoading] = useState(true);
  const [onlineList, setOnlineList] = useState<OnlineRx[]>([]);
  const [kasirList, setKasirList] = useState<WalkInRx[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [zoom, setZoom] = useState(1);
  const [rotate, setRotate] = useState(0);
  const [onlyPendingOnline, setOnlyPendingOnline] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [checks, setChecks] = useState([false, false, false]);
  const [qtyEdits, setQtyEdits] = useState<Record<number, number>>({});
  const [catatan, setCatatan] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/apoteker/resep");
      if (res.ok) {
        const d = await res.json();
        const online: OnlineRx[] = Array.isArray(d.online) ? d.online : [];
        const kasir: WalkInRx[] = Array.isArray(d.kasir) ? d.kasir : [];
        setOnlineList(online);
        setKasirList(kasir);
        setSelectedId((prev) => {
          if (prev && online.some((r) => r.id_resep === prev)) return prev;
          const pendingFirst = online.find((r) => r.status_verifikasi === "menunggu");
          return pendingFirst?.id_resep ?? online[0]?.id_resep ?? null;
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const visibleOnlineList = onlyPendingOnline
    ? onlineList.filter((r) => r.status_verifikasi === "menunggu")
    : onlineList;
  const activeRx =
    visibleOnlineList.find((r) => r.id_resep === selectedId) ?? visibleOnlineList[0] ?? null;
  const pendingWalkInCount = kasirList.filter((r) => r.status_verifikasi === "menunggu").length;

  useEffect(() => {
    if (!lightboxOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen]);

  useEffect(() => {
    if (!activeRx) return;
    const init: Record<number, number> = {};
    for (const d of activeRx.pesanan.detail) {
      init[d.id_detail_pesanan] = d.jumlah;
    }
    setQtyEdits(init);
    setCatatan(activeRx.catatan_apoteker ?? "");
    setChecks([false, false, false]);
    setZoom(1);
    setRotate(0);
  }, [activeRx?.id_resep]);

  const hasAdjustment = activeRx
    ? activeRx.pesanan.detail.some((d) => (qtyEdits[d.id_detail_pesanan] ?? d.jumlah) !== d.jumlah)
    : false;

  const allChecked = checks.every(Boolean);

  async function submitOnlineDecision(keputusan: "disetujui" | "disesuaikan" | "ditolak") {
    if (!activeRx) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const items = activeRx.pesanan.detail.map((d) => {
        const qty = qtyEdits[d.id_detail_pesanan] ?? d.jumlah;
        return {
          id_detail_pesanan: d.id_detail_pesanan,
          jumlah: qty,
          status_item:
            keputusan === "ditolak" || qty === 0
              ? "ditolak"
              : qty !== d.jumlah
                ? "disesuaikan"
                : "disetujui",
        };
      });

      const res = await fetch(`/api/apoteker/resep/${activeRx.id_resep}/verifikasi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keputusan,
          catatan_apoteker: catatan,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal menyimpan verifikasi." });
      } else {
        setFeedback({
          type: "ok",
          text:
            keputusan === "ditolak"
              ? "Keputusan penolakan dan catatan ramah telah dikirim ke pelanggan."
              : "Resep disetujui. Pembayaran kini terbuka otomatis di halaman Pesanan pelanggan.",
        });
        await loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function submitWalkInDecision(idResep: number, keputusan: "disetujui" | "ditolak") {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/apoteker/resep/${idResep}/verifikasi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keputusan,
          catatan_apoteker:
            keputusan === "disetujui"
              ? "Resep fisik valid dan siap diserahkan ke kasir."
              : "Resep fisik belum memenuhi kelengkapan dosis atau tanda tangan dokter.",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setFeedback({ type: "ok", text: `Resep fisik #${idResep} telah diperbarui.` });
        await loadData();
      } else {
        setFeedback({ type: "err", text: data.error || "Gagal memperbarui status resep fisik." });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const canAct = role === "apoteker";

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Verifikasi Resep Dokter"
      subtitle="Periksa keabsahan resep, cocokkan ketersediaan stok obat, dan beri catatan yang ramah untuk pasien."
      headerRight={
        <button
          type="button"
          onClick={loadData}
          className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#00874B]" />
          <span>Segarkan Antrean</span>
        </button>
      }
    >
      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`animate-panel-in mb-4 rounded-2xl border px-4 py-3 text-xs font-bold ${
            feedback.type === "ok"
              ? "border-[#A7F3D0] bg-[#EBFBF3] text-[#006B3B]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Gliding Tabs */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <SlidingTabs
          ariaLabel="Jenis resep"
          value={tab}
          onChange={(v) => setTab(v as "online" | "kasir")}
          items={[
            { id: "online", label: `Resep Online (${onlineList.length})` },
            {
              id: "kasir",
              label:
                pendingWalkInCount > 0
                  ? `Resep Fisik Kasir (${pendingWalkInCount} menunggu)`
                  : `Resep Fisik Kasir (${kasirList.length})`,
            },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {tab === "online" && (
            <button
              type="button"
              onClick={() => setOnlyPendingOnline((v) => !v)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                onlyPendingOnline
                  ? "border-[#00874B] bg-[#EBFBF3] text-[#006B3B]"
                  : "border-[#E5E7EB] bg-white text-[#525C6A] hover:bg-[#F4F6F9]"
              }`}
            >
              {onlyPendingOnline ? "Menampilkan: Hanya Menunggu" : "Filter: Hanya Menunggu"}
            </button>
          )}
          {onlineList.filter((r) => r.status_verifikasi === "menunggu").length > 0 && (
            <span className="rounded-full bg-[#FEF3C7] px-3 py-1.5 text-xs font-bold text-[#92400E]">
              {onlineList.filter((r) => r.status_verifikasi === "menunggu").length} resep online menunggu diperiksa
            </span>
          )}
        </div>
      </div>

      <div key={tab} className="animate-panel-in">
        {loading ? (
          <div className="h-64 animate-pulse rounded-3xl border border-[#E5E7EB] bg-white" />
        ) : tab === "online" ? (
          visibleOnlineList.length === 0 ? (
            <div className="rounded-3xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#525C6A]">
              {onlyPendingOnline
                ? "Tidak ada resep online yang sedang menunggu verifikasi."
                : "Belum ada resep online yang masuk."}
            </div>
          ) : (
            <div className="grid gap-6 xl:grid-cols-12">
              {/* Queue List */}
              <div className="space-y-3 xl:col-span-4">
                {visibleOnlineList.map((rx) => {
                  const active = activeRx?.id_resep === rx.id_resep;
                  const badge = formatStatusVerifikasi(rx.status_verifikasi);
                  return (
                    <button
                      key={rx.id_resep}
                      type="button"
                      onClick={() => setSelectedId(rx.id_resep)}
                      className={`w-full rounded-2xl border-2 p-4 text-left transition-all duration-150 active:scale-[0.99] ${
                        active
                          ? "border-[#00874B] bg-white shadow-sm"
                          : "border-[#E5E7EB] bg-white/80 hover:border-[#A7F3D0] hover:bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="tabular-nums text-xs font-extrabold text-[#212121]">
                          {rx.pesanan.no_pesanan}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-extrabold text-[#212121]">
                        Pasien: {rx.nama_pasien}
                      </p>
                      <p className="text-xs text-[#525C6A]">
                        Dokter: {rx.nama_dokter} | {formatTanggal(rx.tgl_resep)}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Clinical Workbench */}
              {activeRx && (
                <div
                  key={activeRx.id_resep}
                  className="animate-panel-in space-y-5 xl:col-span-8"
                >
                  {/* Photo Viewer */}
                  <section className="rounded-3xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-extrabold text-[#212121]">
                          Lembar Resep ({activeRx.pesanan.no_pesanan})
                        </h2>
                        <p className="text-xs text-[#525C6A]">
                          Pasien: <strong className="text-[#212121]">{activeRx.nama_pasien}</strong> | Dokter:{" "}
                          <strong className="text-[#212121]">{activeRx.nama_dokter}</strong>
                          {activeRx.pelanggan?.telepon && (
                            <>
                              {" | "}
                              <a
                                href={`https://wa.me/${activeRx.pelanggan.telepon.replace(/\D+/g, "").replace(/^0/, "62")}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-[#006B3B] hover:underline"
                              >
                                <PhoneCall className="h-3 w-3" />
                                <span>{activeRx.pelanggan.telepon}</span>
                              </a>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="tabular-nums rounded-lg bg-[#F4F6F9] px-2.5 py-1.5 text-xs font-bold text-[#525C6A]">
                          {Math.round(zoom * 100)}%
                        </span>
                        <button
                          type="button"
                          onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#212121] transition-colors hover:bg-[#F4F6F9]"
                          aria-label="Perkecil"
                        >
                          <ZoomOut className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoom((z) => Math.min(2.25, z + 0.25))}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#212121] transition-colors hover:bg-[#F4F6F9]"
                          aria-label="Perbesar"
                        >
                          <ZoomIn className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRotate((r) => (r + 90) % 360)}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#212121] transition-colors hover:bg-[#F4F6F9]"
                          aria-label="Putar 90 derajat"
                        >
                          <RotateCw className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setZoom(1);
                            setRotate(0);
                          }}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-2 text-[#212121] transition-colors hover:bg-[#F4F6F9]"
                          aria-label="Reset tampilan"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        {activeRx.foto_resep && (
                          <button
                            type="button"
                            onClick={() => setLightboxOpen(true)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs font-bold text-[#006B3B] transition-colors hover:bg-[#EBFBF3]"
                            aria-label="Perbesar layar penuh"
                          >
                            <Maximize2 className="h-4 w-4" />
                            <span className="hidden sm:inline">Layar Penuh</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex h-72 items-center justify-center overflow-auto rounded-2xl border border-[#E5E7EB] bg-[#F4F6F9] p-4">
                      {activeRx.foto_resep ? (
                        <img
                          src={activeRx.foto_resep}
                          alt="Foto resep pasien"
                          style={{
                            transform: `scale(${zoom}) rotate(${rotate}deg)`,
                          }}
                          className="max-h-full w-auto rounded-xl object-contain transition-transform duration-200"
                        />
                      ) : (
                        <div className="text-center text-xs text-[#525C6A]">
                          <FileText className="mx-auto mb-2 h-8 w-8 text-[#6D7588]" />
                          <p>Pratinjau gambar resep tidak tersedia.</p>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Live Stock + Quantity Adjustment */}
                  <section className="rounded-3xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
                    <h3 className="text-base font-extrabold text-[#212121]">
                      Item Pesanan &amp; Ketersediaan Stok
                    </h3>
                    <div className="mt-3 space-y-3">
                      {activeRx.pesanan.detail.map((d) => {
                        const qty = qtyEdits[d.id_detail_pesanan] ?? d.jumlah;
                        return (
                          <div
                            key={d.id_detail_pesanan}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F4F6F9] p-3.5"
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-extrabold text-[#212121]">{d.nama_obat}</p>
                                <BpomBadge golongan={d.golongan} compact />
                              </div>
                              <p className="tabular-nums mt-1 text-xs text-[#525C6A]">
                                Stok aktif: <strong className="text-[#00874B]">{d.stok_aktif}</strong>{" "}
                                {d.satuan.toLowerCase()}
                                {d.ed_terdekat ? ` | Kedaluwarsa terdekat ${formatTanggal(d.ed_terdekat)}` : ""}
                              </p>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="tabular-nums text-xs font-extrabold text-[#212121]">
                                {formatRupiah(d.harga_satuan * qty)}
                              </span>
                              {canAct && activeRx.status_verifikasi === "menunggu" && (
                                <div className="flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-2xs">
                                  <button
                                    type="button"
                                    aria-label={`Kurangi jumlah ${d.nama_obat}`}
                                    onClick={() =>
                                      setQtyEdits((prev) => ({
                                        ...prev,
                                        [d.id_detail_pesanan]: Math.max(0, qty - 1),
                                      }))
                                    }
                                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F4F6F9] transition-transform active:scale-90"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="tabular-nums w-7 text-center text-xs font-extrabold">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Tambah jumlah ${d.nama_obat}`}
                                    onClick={() =>
                                      setQtyEdits((prev) => ({
                                        ...prev,
                                        [d.id_detail_pesanan]: Math.min(d.stok_aktif, qty + 1),
                                      }))
                                    }
                                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00874B] text-white transition-transform active:scale-90"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* 3-Point Safety Checklist + Clinical Notes */}
                    {canAct && activeRx.status_verifikasi === "menunggu" && (
                      <div className="mt-5 space-y-4 border-t border-[#E5E7EB] pt-4">
                        <div>
                          <p className="text-xs font-extrabold text-[#212121]">
                            Daftar periksa keamanan klinis (centang sebelum menyetujui)
                          </p>
                          <div className="mt-2 space-y-2">
                            {[
                              "Nama pasien, nama dokter, dan tanggal resep sesuai serta masih berlaku",
                              "Dosis dan jenis obat aman tanpa duplikasi atau kontraindikasi mencolok",
                              "Jumlah yang disetujui tidak melebihi stok aktif yang belum kedaluwarsa",
                            ].map((label, idx) => (
                              <label
                                key={label}
                                className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-[#F4F6F9] px-3.5 py-2.5 text-xs font-semibold text-[#212121]"
                              >
                                <input
                                  type="checkbox"
                                  checked={checks[idx]}
                                  onChange={(e) =>
                                    setChecks((prev) =>
                                      prev.map((v, i) => (i === idx ? e.target.checked : v))
                                    )
                                  }
                                  className="mt-0.5 h-4 w-4 accent-[#00874B]"
                                />
                                <span>{label}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="catatan-apoteker"
                            className="mb-1.5 block text-xs font-extrabold text-[#212121]"
                          >
                            Catatan ramah untuk pelanggan
                          </label>
                          <div className="mb-2 flex flex-wrap gap-1.5">
                            {NOTE_CHIPS.map((chip) => (
                              <button
                                key={chip}
                                type="button"
                                onClick={() => setCatatan(chip)}
                                className="rounded-full border border-[#A7F3D0] bg-[#EBFBF3] px-3 py-1 text-xs font-bold text-[#006B3B] transition-colors hover:bg-[#D1FAE5]"
                              >
                                {chip}
                              </button>
                            ))}
                          </div>
                          <textarea
                            id="catatan-apoteker"
                            rows={2}
                            value={catatan}
                            onChange={(e) => setCatatan(e.target.value)}
                            placeholder="Tulis pesan singkat dan empatik bagi pelanggan..."
                            className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-medium outline-none focus:border-[#00874B] focus:ring-2 focus:ring-[#00874B]/20"
                          />
                        </div>

                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={submitting || !allChecked}
                            onClick={() =>
                              submitOnlineDecision(hasAdjustment ? "disesuaikan" : "disetujui")
                            }
                            className="btn-primary flex-1 gap-2 rounded-xl py-3 text-xs"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              {hasAdjustment
                                ? "Setujui dengan Penyesuaian"
                                : "Setujui Resep & Buka Pembayaran"}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => submitOnlineDecision("ditolak")}
                            className="btn-danger gap-1.5 rounded-xl px-5 py-3 text-xs"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>Tolak Resep</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )
        ) : (
          /* Resep Fisik dari Kasir */
          <div className="space-y-3">
            {kasirList.length === 0 ? (
              <div className="rounded-3xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#525C6A]">
                Belum ada permintaan verifikasi resep fisik dari Kasir.
              </div>
            ) : (
              kasirList.map((r) => {
                const badge = formatStatusVerifikasi(r.status_verifikasi);
                return (
                  <div
                    key={r.id_resep}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#212121]">
                          Resep #{r.id_resep} | {r.nama_pasien}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#525C6A]">
                        Dokter: {r.nama_dokter} | Tanggal: {formatTanggal(r.tgl_resep)}
                      </p>
                      {r.catatan_apoteker && (
                        <p className="mt-1 text-xs font-semibold text-[#00874B]">
                          {r.catatan_apoteker}
                        </p>
                      )}
                    </div>

                    {canAct && r.status_verifikasi === "menunggu" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => submitWalkInDecision(r.id_resep, "disetujui")}
                          className="btn-primary rounded-xl px-4 py-2 text-xs"
                        >
                          Setujui untuk Kasir
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => submitWalkInDecision(r.id_resep, "ditolak")}
                          className="btn-danger rounded-xl px-4 py-2 text-xs"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Lightbox Layar Penuh Foto Resep */}
      {lightboxOpen && activeRx?.foto_resep && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau resep layar penuh"
          className="animate-backdrop-in fixed inset-0 z-50 flex flex-col bg-[#111827]/85 p-4 backdrop-blur-xs"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-auto flex w-full max-w-5xl items-center justify-between rounded-2xl bg-white px-4 py-3 text-xs shadow-lg"
          >
            <span className="font-extrabold text-[#212121]">
              {activeRx.pesanan.no_pesanan} — {activeRx.nama_pasien} ({activeRx.nama_dokter})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
                className="rounded-lg border border-[#E5E7EB] p-2 hover:bg-[#F4F6F9]"
                aria-label="Perkecil"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                className="rounded-lg border border-[#E5E7EB] p-2 hover:bg-[#F4F6F9]"
                aria-label="Perbesar"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotate((r) => (r + 90) % 360)}
                className="rounded-lg border border-[#E5E7EB] p-2 hover:bg-[#F4F6F9]"
                aria-label="Putar 90 derajat"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="ml-2 flex h-9 w-9 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#B91C1C]"
                aria-label="Tutup layar penuh"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="mt-3 flex flex-1 items-center justify-center overflow-auto rounded-2xl bg-black/40 p-4"
          >
            <img
              src={activeRx.foto_resep}
              alt="Foto resep layar penuh"
              style={{ transform: `scale(${zoom}) rotate(${rotate}deg)` }}
              className="max-h-[80vh] w-auto rounded-xl object-contain transition-transform duration-200"
            />
          </div>
        </div>
      )}
    </StaffShell>
  );
}
