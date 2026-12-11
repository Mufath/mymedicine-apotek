"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  RefreshCw,
  Truck,
  Store,
  Image as ImageIcon,
  X,
  PackageCheck,
} from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { SlidingTabs } from "@/components/SlidingTabs";
import {
  formatMetodeBayar,
  formatRupiah,
  formatStatusBayar,
  formatStatusPesanan,
  formatTanggalWaktu,
} from "@/lib/format";

interface OnlineOrderRow {
  id_pesanan: number;
  no_pesanan: string;
  tgl_pesanan: string;
  metode_pengambilan: "ambil" | "antar";
  alamat_pengantaran: string | null;
  total_bayar: number;
  metode_pembayaran: string | null;
  bukti_bayar: string | null;
  status_bayar: string;
  status_pesanan: string;
  pelanggan: { nama_pelanggan: string; telepon: string };
  detail: Array<{
    id_detail_pesanan: number;
    jumlah: number;
    subtotal: number;
    status_item: string;
    obat: { nama_obat: string; satuan: string };
    batch: { no_batch: string } | null;
  }>;
}

export function PesananOnlineClient({
  userName,
  role,
}: {
  userName: string;
  role: "kasir" | "pemilik" | "apoteker";
}) {
  const [orders, setOrders] = useState<OnlineOrderRow[]>([]);
  const [filter, setFilter] = useState<"semua" | "bayar" | "proses" | "siap">("semua");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadOrders = useCallback(async () => {
    const res = await fetch("/api/kasir/pesanan-online");
    if (res.ok) {
      const d = await res.json();
      setOrders(Array.isArray(d.items) ? d.items : []);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!previewImg) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPreviewImg(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewImg]);

  async function runAction(idPesanan: number, aksi: string) {
    setBusyId(idPesanan);
    setFeedback(null);
    try {
      const res = await fetch(`/api/kasir/pesanan-online/${idPesanan}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aksi }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Gagal memperbarui status." });
      } else {
        setFeedback({
          type: "ok",
          text:
            aksi === "konfirmasi_bayar"
              ? "Pembayaran lunas dikonfirmasi dan stok kedaluwarsa terdekat berhasil dialokasikan."
              : "Status pesanan berhasil diperbarui.",
        });
        await loadOrders();
      }
    } finally {
      setBusyId(null);
    }
  }

  const filtered = orders.filter((o) => {
    if (filter === "bayar") return o.status_pesanan === "menunggu_bayar";
    if (filter === "proses") return o.status_pesanan === "diproses";
    if (filter === "siap") return ["siap", "dikirim"].includes(o.status_pesanan);
    return true;
  });

  const canAct = role === "kasir";

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Pesanan Online Pelanggan"
      subtitle="Verifikasi bukti transfer atau QRIS, alokasikan stok otomatis, lalu perbarui status penyiapan obat."
      headerRight={
        <button
          type="button"
          onClick={loadOrders}
          className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#00874B]" />
          <span>Segarkan</span>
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

      <div className="mb-5">
        <SlidingTabs
          ariaLabel="Filter status pesanan online"
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
          items={[
            { id: "semua", label: `Semua (${orders.length})` },
            {
              id: "bayar",
              label: `Menunggu Bayar (${orders.filter((o) => o.status_pesanan === "menunggu_bayar").length})`,
            },
            {
              id: "proses",
              label: `Sedang Disiapkan (${orders.filter((o) => o.status_pesanan === "diproses").length})`,
            },
            {
              id: "siap",
              label: `Siap / Diantar (${orders.filter((o) => ["siap", "dikirim"].includes(o.status_pesanan)).length})`,
            },
          ]}
        />
      </div>

      <div key={filter} className="animate-panel-in space-y-4">
        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#525C6A]">
            Belum ada pesanan online pada filter ini.
          </div>
        ) : (
          filtered.map((o) => {
            const stBadge = formatStatusPesanan(o.status_pesanan);
            return (
              <div
                key={o.id_pesanan}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums text-sm font-extrabold text-[#212121]">
                        {o.no_pesanan}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${stBadge.cls}`}>
                        {stBadge.label}
                      </span>
                      <span className="rounded-full bg-[#F4F6F9] px-2.5 py-0.5 text-xs font-bold text-[#525C6A]">
                        Bayar: {formatStatusBayar(o.status_bayar)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#525C6A]">
                      <strong className="text-[#212121]">{o.pelanggan.nama_pelanggan}</strong> (
                      <a
                        href={`https://wa.me/${o.pelanggan.telepon.replace(/\D+/g, "").replace(/^0/, "62")}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#006B3B] hover:underline"
                      >
                        {o.pelanggan.telepon}
                      </a>
                      ) | {formatTanggalWaktu(o.tgl_pesanan)}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#525C6A]">
                      {o.metode_pengambilan === "antar" ? (
                        <>
                          <Truck className="h-3.5 w-3.5" />
                          <span>Antar: {o.alamat_pengantaran}</span>
                        </>
                      ) : (
                        <>
                          <Store className="h-3.5 w-3.5" />
                          <span>Ambil di apotek</span>
                        </>
                      )}
                      {o.metode_pembayaran && (
                        <span>| Metode: {formatMetodeBayar(o.metode_pembayaran)}</span>
                      )}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="tabular-nums text-lg font-extrabold text-[#00874B]">
                      {formatRupiah(o.total_bayar)}
                    </p>
                    {o.bukti_bayar && (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(o.bukti_bayar)}
                        className="mt-1 inline-flex items-center gap-1 rounded-xl bg-[#DBEAFE] px-3 py-1.5 text-xs font-bold text-[#1E40AF] transition-colors hover:bg-[#BFDBFE]"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Lihat Bukti Bayar</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 rounded-xl bg-[#F4F6F9] p-3.5">
                  <ul className="space-y-1.5 text-xs">
                    {o.detail.map((d) => (
                      <li key={d.id_detail_pesanan} className="flex items-center justify-between gap-2">
                        <span>
                          <strong>{d.obat.nama_obat}</strong> ({d.jumlah}{" "}
                          {d.obat.satuan.toLowerCase()})
                          {d.batch && (
                            <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#00874B]">
                              Batch {d.batch.no_batch}
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums font-bold">{formatRupiah(d.subtotal)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {canAct && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {o.status_pesanan === "menunggu_bayar" && (
                      <>
                        <button
                          type="button"
                          disabled={
                            busyId === o.id_pesanan ||
                            (o.status_bayar === "belum_bayar" && o.metode_pembayaran !== "tunai_ambil")
                          }
                          onClick={() => runAction(o.id_pesanan, "konfirmasi_bayar")}
                          className="btn-primary gap-1.5 rounded-xl px-4 py-2 text-xs"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Konfirmasi Lunas &amp; Alokasikan Stok</span>
                        </button>
                        {o.status_bayar === "menunggu_konfirmasi" && (
                          <button
                            type="button"
                            disabled={busyId === o.id_pesanan}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Tolak bukti pembayaran ${o.no_pesanan} dan minta pelanggan mengunggah ulang?`
                                )
                              ) {
                                runAction(o.id_pesanan, "tolak_bukti");
                              }
                            }}
                            className="btn-danger rounded-xl px-3.5 py-2 text-xs"
                          >
                            Minta Unggah Ulang Bukti
                          </button>
                        )}
                      </>
                    )}

                    {["menunggu_resep", "menunggu_bayar"].includes(o.status_pesanan) &&
                      o.status_bayar !== "lunas" && (
                        <button
                          type="button"
                          disabled={busyId === o.id_pesanan}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Batalkan pesanan ${o.no_pesanan}? Pastikan tidak ada transfer masuk yang belum direfund.`
                              )
                            ) {
                              runAction(o.id_pesanan, "batal");
                            }
                          }}
                          className="btn-danger rounded-xl px-3.5 py-2 text-xs"
                        >
                          Batalkan Pesanan
                        </button>
                      )}

                    {o.status_pesanan === "diproses" && (
                      <button
                        type="button"
                        disabled={busyId === o.id_pesanan}
                        onClick={() =>
                          runAction(
                            o.id_pesanan,
                            o.metode_pengambilan === "antar" ? "tandai_dikirim" : "tandai_siap"
                          )
                        }
                        className="btn-secondary-brand gap-1.5 rounded-xl px-4 py-2 text-xs"
                      >
                        <PackageCheck className="h-4 w-4" />
                        <span>
                          {o.metode_pengambilan === "antar"
                            ? "Tandai Sedang Diantar Kurir"
                            : "Tandai Siap Diambil"}
                        </span>
                      </button>
                    )}

                    {["siap", "dikirim"].includes(o.status_pesanan) && (
                      <button
                        type="button"
                        disabled={busyId === o.id_pesanan}
                        onClick={() => runAction(o.id_pesanan, "tandai_selesai")}
                        className="btn-primary gap-1.5 rounded-xl px-4 py-2 text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Selesaikan Pesanan</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Preview Bukti Pembayaran Modal */}
      {previewImg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau bukti pembayaran"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/55 p-4 backdrop-blur-[2px]"
          onClick={() => setPreviewImg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#212121]">Bukti Pembayaran Pelanggan</h3>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                aria-label="Tutup pratinjau"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewImg}
              alt="Bukti pembayaran"
              className="max-h-[70vh] w-full rounded-2xl bg-[#F4F6F9] object-contain"
            />
          </div>
        </div>
      )}
    </StaffShell>
  );
}
