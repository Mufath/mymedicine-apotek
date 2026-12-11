"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag, Store, ReceiptText } from "lucide-react";
import { SlidingTabs } from "@/components/SlidingTabs";
import { useSession } from "@/lib/auth-client";
import {
  formatMetodeBayar,
  formatRupiah,
  formatStatusPesanan,
  formatTanggalWaktu,
} from "@/lib/format";

interface RiwayatOnline {
  id_pesanan: number;
  no_pesanan: string;
  tgl_pesanan: string;
  status_pesanan: string;
  total_bayar: number;
  metode_pengambilan: string;
  detail: Array<{
    id_detail_pesanan: number;
    jumlah: number;
    subtotal: number;
    obat: { nama_obat: string; satuan: string };
  }>;
}

interface RiwayatKasir {
  id_penjualan: number;
  no_struk: string;
  tgl_penjualan: string;
  metode_bayar: string;
  total_bayar: number;
  kasir: { nama_pengguna: string };
  detail: Array<{
    id_detail_penjualan: number;
    jumlah: number;
    subtotal: number;
    obat: { nama_obat: string; satuan: string };
  }>;
}

export default function RiwayatBelanjaPage() {
  const { data: session, isPending } = useSession();
  const [tab, setTab] = useState<"online" | "kasir">("online");
  const [online, setOnline] = useState<RiwayatOnline[]>([]);
  const [kasir, setKasir] = useState<RiwayatKasir[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.user) {
      if (!isPending) setLoading(false);
      return;
    }
    fetch("/api/riwayat")
      .then((r) => r.json())
      .then((d) => {
        setOnline(Array.isArray(d.online) ? d.online : []);
        setKasir(Array.isArray(d.kasir) ? d.kasir : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [session, isPending]);

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-28">
      <main id="konten-utama" className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <h1 className="text-2xl font-extrabold text-[#212121] sm:text-3xl">Riwayat Belanja</h1>
        <p className="mt-1 text-sm text-[#525C6A]">
          Catatan lengkap pesanan online dan transaksi langsung Anda di apotek MyMedicine.
        </p>

        {!isPending && !session?.user ? (
          <div className="animate-panel-in mt-6 rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center">
            <h2 className="text-lg font-extrabold text-[#212121]">Masuk untuk melihat riwayat</h2>
            <Link href="/login" className="btn-primary mt-5 inline-flex rounded-xl px-6 py-3 text-sm">
              Masuk sebagai Pelanggan
            </Link>
          </div>
        ) : (
          <>
            <SlidingTabs
              ariaLabel="Jenis riwayat belanja"
              className="mt-6"
              value={tab}
              onChange={(v) => setTab(v as "online" | "kasir")}
              items={[
                {
                  id: "online",
                  label: `Pesanan Online (${online.length})`,
                  icon: <ShoppingBag className="h-4 w-4" />,
                },
                {
                  id: "kasir",
                  label: `Belanja di Apotek (${kasir.length})`,
                  icon: <Store className="h-4 w-4" />,
                },
              ]}
            />

            {loading ? (
              <div className="mt-5 h-48 animate-pulse rounded-3xl border border-[#E5E7EB] bg-white" />
            ) : (
              <div key={tab} className="animate-panel-in mt-5 space-y-4">
                {tab === "online" ? (
                  online.length === 0 ? (
                    <div className="rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#525C6A]">
                      Belum ada riwayat pesanan online.
                    </div>
                  ) : (
                    online.map((o) => {
                      const badge = formatStatusPesanan(o.status_pesanan);
                      return (
                        <div
                          key={o.id_pesanan}
                          className="card-interactive rounded-2xl border border-[#E5E7EB] bg-white p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="tabular-nums text-sm font-extrabold text-[#212121]">
                                {o.no_pesanan}
                              </span>
                              <p className="text-xs text-[#525C6A]">
                                {formatTanggalWaktu(o.tgl_pesanan)}
                              </p>
                            </div>
                            <span className={`rounded-full px-3 py-1 text-xs font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <ul className="mt-3 space-y-1 text-xs text-[#525C6A]">
                            {o.detail.map((d) => (
                              <li key={d.id_detail_pesanan} className="flex justify-between gap-2">
                                <span>
                                  {d.obat.nama_obat} ({d.jumlah} {d.obat.satuan.toLowerCase()})
                                </span>
                                <span className="tabular-nums font-bold text-[#212121]">
                                  {formatRupiah(d.subtotal)}
                                </span>
                              </li>
                            ))}
                          </ul>
                          <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
                            <Link
                              href={`/pesanan?id=${o.id_pesanan}`}
                              className="text-xs font-extrabold text-[#006B3B] hover:underline"
                            >
                              Lihat detail status
                            </Link>
                            <span className="tabular-nums text-base font-extrabold text-[#212121]">
                              {formatRupiah(o.total_bayar)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : kasir.length === 0 ? (
                  <div className="rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#525C6A]">
                    Belum ada transaksi langsung di apotek yang terhubung ke akun Anda.
                  </div>
                ) : (
                  kasir.map((p) => (
                    <div
                      key={p.id_penjualan}
                      className="card-interactive rounded-2xl border border-[#E5E7EB] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBFBF3] text-[#00874B]">
                            <ReceiptText className="h-5 w-5" />
                          </span>
                          <div>
                            <span className="tabular-nums text-sm font-extrabold text-[#212121]">
                              {p.no_struk}
                            </span>
                            <p className="text-xs text-[#525C6A]">
                              {formatTanggalWaktu(p.tgl_penjualan)} | Kasir: {p.kasir.nama_pengguna}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full bg-[#EBFBF3] px-3 py-1 text-xs font-bold text-[#006B3B]">
                          {formatMetodeBayar(p.metode_bayar)}
                        </span>
                      </div>
                      <ul className="mt-3 space-y-1 text-xs text-[#525C6A]">
                        {p.detail.map((d) => (
                          <li key={d.id_detail_penjualan} className="flex justify-between gap-2">
                            <span>
                              {d.obat.nama_obat} ({d.jumlah} {d.obat.satuan.toLowerCase()})
                            </span>
                            <span className="tabular-nums font-bold text-[#212121]">
                              {formatRupiah(d.subtotal)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex justify-end border-t border-[#F1F5F9] pt-3">
                        <span className="tabular-nums text-base font-extrabold text-[#00874B]">
                          {formatRupiah(p.total_bayar)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
