"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, PackageCheck, RotateCcw, ListChecks, X, Printer, Send } from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { SlidingTabs } from "@/components/SlidingTabs";
import { formatRupiah, formatStatusPo, formatTanggal } from "@/lib/format";

interface PoData {
  items: Array<{
    id_po: number;
    no_po: string;
    tgl_po: string;
    status_po: string;
    catatan: string | null;
    supplier: { id_supplier: number; nama_supplier: string };
    detail: Array<{
      id_detail_po: number;
      id_obat: number;
      jumlah_pesan: number;
      sudah_diterima: number;
      sisa_pesan: number;
      harga_beli: number;
      obat: { nama_obat: string; satuan: string; harga_jual: number };
    }>;
    penerimaan: Array<{
      id_penerimaan: number;
      no_faktur: string;
      tgl_terima: string;
      detail: Array<{
        id_batch: number;
        jumlah_diterima: number;
        batch: { no_batch: string; stok_batch: number; obat: { nama_obat: string; satuan: string } };
      }>;
    }>;
  }>;
  suppliers: Array<{ id_supplier: number; nama_supplier: string }>;
  obat: Array<{
    id_obat: number;
    nama_obat: string;
    satuan: string;
    harga_beli: number;
    harga_jual: number;
  }>;
  retur: Array<{
    id_retur: number;
    no_retur: string;
    tgl_retur: string;
    alasan: string;
    penerimaan: { no_faktur: string; pesanan_pembelian: { supplier: { nama_supplier: string } } };
    detail: Array<{
      id_detail_retur: number;
      jumlah_retur: number;
      batch: { no_batch: string; obat: { nama_obat: string; satuan: string } };
    }>;
  }>;
}

export function PoClient({
  userName,
  role,
}: {
  userName: string;
  role: "admin_gudang" | "pemilik";
}) {
  const [data, setData] = useState<PoData | null>(null);
  const [tab, setTab] = useState<"po" | "retur">("po");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [printRetur, setPrintRetur] = useState<PoData["retur"][number] | null>(null);
  const [printPo, setPrintPo] = useState<PoData["items"][number] | null>(null);

  // Create PO Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [idSupplier, setIdSupplier] = useState("");
  const [catatan, setCatatan] = useState("");
  const [poLines, setPoLines] = useState<
    Array<{ id_obat: number; jumlah_pesan: number; harga_beli: number }>
  >([]);

  // Receive Modal
  const [receivePo, setReceivePo] = useState<PoData["items"][number] | null>(null);
  const [noFaktur, setNoFaktur] = useState("");
  const [receiveLines, setReceiveLines] = useState<
    Array<{
      id_detail_po: number;
      nama_obat: string;
      sisa: number;
      no_batch: string;
      tgl_kedaluwarsa: string;
      jumlah_diterima: number;
      harga_beli: number;
    }>
  >([]);

  // Retur Modal
  const [returTarget, setReturTarget] = useState<
    PoData["items"][number]["penerimaan"][number] | null
  >(null);
  const [returAlasan, setReturAlasan] = useState("");
  const [returQty, setReturQty] = useState<Record<number, number>>({});

  const loadData = useCallback(async () => {
    const res = await fetch("/api/gudang/po");
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setCreateOpen(false);
        setReceivePo(null);
        setReturTarget(null);
        setPrintRetur(null);
        setPrintPo(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function fillFromLowStock() {
    const res = await fetch("/api/gudang/persediaan");
    if (!res.ok) return;
    const inv = await res.json();
    const low = (inv.medicines ?? []).filter(
      (m: { status_stok: string }) => m.status_stok !== "aman"
    );
    if (low.length === 0) {
      setFeedback({ type: "ok", text: "Semua stok obat saat ini masih aman di atas batas minimum." });
      return;
    }
    setPoLines(
      low.map((m: { id_obat: number; stok_minimum: number; stok_aktif: number; harga_beli: number }) => ({
        id_obat: m.id_obat,
        jumlah_pesan: Math.max(20, m.stok_minimum * 2 - m.stok_aktif),
        harga_beli: m.harga_beli,
      }))
    );
  }

  async function updatePoStatus(po: PoData["items"][number], nextStatus: "dikirim" | "batal") {
    setFeedback(null);
    const res = await fetch(`/api/gudang/po/${po.id_po}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status_po: nextStatus }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFeedback({ type: "err", text: d.error || "Gagal memperbarui status Surat Pesanan." });
      return;
    }
    setFeedback({
      type: "ok",
      text:
        nextStatus === "dikirim"
          ? `Surat Pesanan ${po.no_po} dikirim ke pemasok dan siap menerima barang.`
          : `Surat Pesanan ${po.no_po} berhasil dibatalkan.`,
    });
    await loadData();
  }

  async function submitPo(statusPo: "draft" | "dikirim") {
    setFeedback(null);
    if (poLines.length === 0) {
      setFeedback({ type: "err", text: "Tambahkan minimal satu obat ke dalam Surat Pesanan." });
      return;
    }
    const res = await fetch("/api/gudang/po", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id_supplier: Number(idSupplier),
        catatan,
        status_po: statusPo,
        items: poLines,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: d.error || "Gagal membuat Surat Pesanan." });
      return;
    }
    setCreateOpen(false);
    setPoLines([]);
    setCatatan("");
    setFeedback({
      type: "ok",
      text:
        statusPo === "draft"
          ? `Draf Surat Pesanan ${d.po.no_po} berhasil disimpan.`
          : `Surat Pesanan ${d.po.no_po} berhasil dibuat dan dikirim.`,
    });
    await loadData();
  }

  function openReceive(po: PoData["items"][number]) {
    setReceivePo(po);
    setNoFaktur("");
    setReceiveLines(
      po.detail
        .filter((d) => d.sisa_pesan > 0)
        .map((d) => ({
          id_detail_po: d.id_detail_po,
          nama_obat: d.obat.nama_obat,
          sisa: d.sisa_pesan,
          no_batch: "",
          tgl_kedaluwarsa: "",
          jumlah_diterima: d.sisa_pesan,
          harga_beli: d.harga_beli,
        }))
    );
  }

  async function handleReceiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!receivePo) return;
    setFeedback(null);
    const res = await fetch("/api/gudang/penerimaan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id_po: receivePo.id_po,
        no_faktur: noFaktur,
        items: receiveLines,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: d.error || "Gagal mencatat penerimaan barang." });
      return;
    }
    setReceivePo(null);
    setFeedback({
      type: "ok",
      text: "Penerimaan barang dicatat, stok obat aktif bertambah, dan kartu stok diperbarui.",
    });
    await loadData();
  }

  async function handleReturSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!returTarget) return;
    const items = Object.entries(returQty)
      .filter(([, q]) => q > 0)
      .map(([idBatch, jumlah_retur]) => ({ id_batch: Number(idBatch), jumlah_retur }));

    if (items.length === 0) {
      setFeedback({ type: "err", text: "Isi jumlah minimal satu barang yang akan diretur." });
      return;
    }

    const res = await fetch("/api/gudang/retur", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id_penerimaan: returTarget.id_penerimaan,
        alasan: returAlasan,
        items,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: d.error || "Gagal mencatat retur." });
      return;
    }
    setReturTarget(null);
    setReturAlasan("");
    setReturQty({});
    setFeedback({ type: "ok", text: `Nota Retur ${d.retur.no_retur} berhasil dicatat.` });
    await loadData();
  }

  const canEdit = role === "admin_gudang";

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Pengadaan, Penerimaan, & Retur"
      subtitle="Kelola Surat Pesanan ke pemasok resmi, catat penerimaan barang parsial, serta retur barang rusak."
      headerRight={
        canEdit ? (
          <button
            type="button"
            onClick={() => {
              setCreateOpen(true);
              if (!idSupplier && data?.suppliers[0]) {
                setIdSupplier(String(data.suppliers[0].id_supplier));
              }
              if (poLines.length === 0 && data?.obat[0]) {
                setPoLines([
                  {
                    id_obat: data.obat[0].id_obat,
                    jumlah_pesan: 30,
                    harga_beli: data.obat[0].harga_beli,
                  },
                ]);
              }
            }}
            className="btn-primary gap-1.5 rounded-xl px-4 py-2 text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Buat Surat Pesanan</span>
          </button>
        ) : null
      }
    >
      <div className="no-print">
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
            ariaLabel="Tab pengadaan dan retur"
            value={tab}
            onChange={(v) => setTab(v as "po" | "retur")}
            items={[
              { id: "po", label: `Surat Pesanan (${data?.items.length ?? 0})` },
              { id: "retur", label: `Riwayat Retur (${data?.retur.length ?? 0})` },
            ]}
          />
        </div>

        <div key={tab} className="animate-panel-in space-y-4">
          {tab === "po" ? (
            data?.items.map((po) => {
              const badge = formatStatusPo(po.status_po);
              return (
                <div
                  key={po.id_po}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums text-sm font-extrabold text-[#212121]">
                          {po.no_po}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#525C6A]">
                        Pemasok: <strong className="text-[#212121]">{po.supplier.nama_supplier}</strong> | Tanggal{" "}
                        {formatTanggal(po.tgl_po)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPrintPo(po)}
                        className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Cetak PO</span>
                      </button>

                      {canEdit && po.status_po === "draft" && (
                        <button
                          type="button"
                          onClick={() => updatePoStatus(po, "dikirim")}
                          className="btn-primary gap-1.5 rounded-xl px-4 py-2 text-xs"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Kirim ke Pemasok</span>
                        </button>
                      )}

                      {canEdit && ["dikirim", "diterima_sebagian"].includes(po.status_po) && (
                        <button
                          type="button"
                          onClick={() => openReceive(po)}
                          className="btn-secondary-brand gap-1.5 rounded-xl px-4 py-2 text-xs"
                        >
                          <PackageCheck className="h-4 w-4" />
                          <span>Catat Penerimaan Barang</span>
                        </button>
                      )}

                      {canEdit &&
                        ["draft", "dikirim"].includes(po.status_po) &&
                        po.penerimaan.length === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Batalkan Surat Pesanan ${po.no_po}?`)) {
                                updatePoStatus(po, "batal");
                              }
                            }}
                            className="btn-danger rounded-xl px-3.5 py-2 text-xs"
                          >
                            Batalkan PO
                          </button>
                        )}
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl bg-[#F4F6F9] p-3.5 text-xs">
                    {po.detail.map((d) => (
                      <div key={d.id_detail_po} className="flex flex-wrap justify-between gap-2 py-1">
                        <span>
                          <strong>{d.obat.nama_obat}</strong> (pesan {d.jumlah_pesan}, diterima{" "}
                          {d.sudah_diterima})
                        </span>
                        <span className="tabular-nums font-bold">
                          {formatRupiah(d.harga_beli)}/{d.obat.satuan.toLowerCase()}
                        </span>
                      </div>
                    ))}
                  </div>

                  {po.penerimaan.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {po.penerimaan.map((pen) => (
                        <div
                          key={pen.id_penerimaan}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-xs"
                        >
                          <span>
                            Faktur <strong>{pen.no_faktur}</strong> diterima {formatTanggal(pen.tgl_terima)}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturTarget(pen);
                                setReturAlasan("");
                                setReturQty({});
                              }}
                              className="btn-danger gap-1 rounded-xl px-3 py-1.5 text-xs"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Retur Barang</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          ) : data?.retur.length === 0 ? (
            <div className="rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#525C6A]">
              Belum ada retur pembelian ke pemasok.
            </div>
          ) : (
            data?.retur.map((r) => (
              <div
                key={r.id_retur}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="tabular-nums text-sm font-extrabold text-[#212121]">{r.no_retur}</p>
                    <p className="text-xs text-[#525C6A]">
                      Pemasok: {r.penerimaan.pesanan_pembelian.supplier.nama_supplier} | Faktur{" "}
                      {r.penerimaan.no_faktur} | {formatTanggal(r.tgl_retur)}
                    </p>
                    <p className="mt-1 text-xs font-bold text-[#B91C1C]">Alasan: {r.alasan}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintRetur(r)}
                    className="btn-secondary gap-1.5 rounded-xl px-3.5 py-2 text-xs"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Cetak Nota Retur</span>
                  </button>
                </div>
                <ul className="mt-3 space-y-1 rounded-xl bg-[#F4F6F9] p-3 text-xs">
                  {r.detail.map((d) => (
                    <li key={d.id_detail_retur}>
                      {d.batch.obat.nama_obat} (Batch {d.batch.no_batch}):{" "}
                      <strong>
                        {d.jumlah_retur} {d.batch.obat.satuan.toLowerCase()}
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Cetak Nota Retur (Printable cleanly without background leak) */}
      {printRetur && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cetak nota retur"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 print:static print:block print:bg-white print:p-0"
          onClick={() => setPrintRetur(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="print-only-container animate-modal-pop w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="no-print mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#212121]">Pratinjau Nota Retur</h3>
              <button
                type="button"
                onClick={() => setPrintRetur(null)}
                aria-label="Tutup pratinjau nota retur"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F4F6F9] p-5 text-xs print:border-0 print:bg-white">
              <p className="text-center text-base font-extrabold text-[#212121]">
                NOTA RETUR PEMBELIAN — MYMEDICINE
              </p>
              <p className="mt-1 text-center font-bold">{printRetur.no_retur}</p>
              <p className="mt-2 text-[#525C6A]">
                Pemasok: <strong>{printRetur.penerimaan.pesanan_pembelian.supplier.nama_supplier}</strong>
              </p>
              <p className="text-[#525C6A]">
                Faktur: <strong>{printRetur.penerimaan.no_faktur}</strong> | Tanggal:{" "}
                {formatTanggal(printRetur.tgl_retur)}
              </p>
              <p className="mt-1 font-bold text-[#B91C1C]">Alasan: {printRetur.alasan}</p>
              <ul className="mt-3 space-y-1 border-t border-dashed border-[#D1D5DB] pt-3">
                {printRetur.detail.map((d) => (
                  <li key={d.id_detail_retur} className="flex justify-between">
                    <span>
                      {d.batch.obat.nama_obat} (Batch {d.batch.no_batch})
                    </span>
                    <strong>
                      {d.jumlah_retur} {d.batch.obat.satuan.toLowerCase()}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
            <div className="no-print mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-primary flex-1 gap-2 rounded-xl py-2.5 text-sm"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak Sekarang</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintRetur(null)}
                className="btn-secondary rounded-xl px-5 py-2.5 text-sm"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Buat PO */}
      {createOpen && data && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-buat-po"
          className="no-print animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-[2px]"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPo("dikirim");
            }}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="judul-buat-po" className="text-lg font-extrabold text-[#212121]">
                Buat Surat Pesanan Baru
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup modal"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="po-supplier" className="mb-1 block text-xs font-bold text-[#212121]">
                  Pemasok / Distributor Resmi
                </label>
                <select
                  id="po-supplier"
                  required
                  value={idSupplier}
                  onChange={(e) => setIdSupplier(e.target.value)}
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[#00874B]"
                >
                  {data.suppliers.map((s) => (
                    <option key={s.id_supplier} value={s.id_supplier}>
                      {s.nama_supplier}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="po-catatan" className="mb-1 block text-xs font-bold text-[#212121]">
                  Catatan untuk Pemasok
                </label>
                <input
                  id="po-catatan"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Restok bulanan prioritas"
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-[#00874B]"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#212121]">Daftar Item Obat</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={fillFromLowStock}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-3 py-1.5 text-xs font-bold text-[#92400E] transition-colors hover:bg-[#FDE68A]"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  <span>Isi dari Stok Minimum</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPoLines((prev) => [
                      ...prev,
                      {
                        id_obat: data.obat[0]?.id_obat ?? 1,
                        jumlah_pesan: 20,
                        harga_beli: data.obat[0]?.harga_beli ?? 5000,
                      },
                    ])
                  }
                  className="rounded-xl border border-[#A7F3D0] bg-[#EBFBF3] px-3 py-1.5 text-xs font-bold text-[#006B3B] transition-colors hover:bg-[#D1FAE5]"
                >
                  + Tambah Baris
                </button>
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              {poLines.map((line, idx) => {
                const obatObj = data.obat.find((o) => o.id_obat === line.id_obat);
                const marginWarning = obatObj && line.harga_beli >= obatObj.harga_jual;
                const marginPct =
                  obatObj && obatObj.harga_jual > 0
                    ? Math.round(((obatObj.harga_jual - line.harga_beli) / obatObj.harga_jual) * 100)
                    : 0;
                return (
                  <div key={idx} className="rounded-2xl bg-[#F4F6F9] p-3">
                    <div className="grid gap-2 sm:grid-cols-12">
                      <select
                        aria-label={`Pilih obat baris ${idx + 1}`}
                        value={line.id_obat}
                        onChange={(e) => {
                          const id = Number(e.target.value);
                          const ob = data.obat.find((o) => o.id_obat === id);
                          setPoLines((prev) =>
                            prev.map((l, i) =>
                              i === idx
                                ? { ...l, id_obat: id, harga_beli: ob?.harga_beli ?? l.harga_beli }
                                : l
                            )
                          );
                        }}
                        className="rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs font-bold sm:col-span-6"
                      >
                        {data.obat.map((o) => (
                          <option key={o.id_obat} value={o.id_obat}>
                            {o.nama_obat}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label={`Jumlah pesan baris ${idx + 1}`}
                        type="number"
                        min={1}
                        value={line.jumlah_pesan}
                        onChange={(e) =>
                          setPoLines((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, jumlah_pesan: Number(e.target.value) } : l
                            )
                          )
                        }
                        className="tabular-nums rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs font-bold sm:col-span-2"
                        placeholder="Jumlah"
                      />
                      <input
                        aria-label={`Harga beli baris ${idx + 1}`}
                        type="number"
                        min={1}
                        value={line.harga_beli}
                        onChange={(e) =>
                          setPoLines((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, harga_beli: Number(e.target.value) } : l
                            )
                          )
                        }
                        className="tabular-nums rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs font-bold sm:col-span-3"
                        placeholder="Harga beli"
                      />
                      <button
                        type="button"
                        aria-label="Hapus baris"
                        onClick={() => setPoLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-xl bg-[#FEE2E2] py-2 text-xs font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FECACA] sm:col-span-1"
                      >
                        ×
                      </button>
                    </div>
                    {marginWarning ? (
                      <p className="mt-1.5 text-xs font-bold text-[#B91C1C]">
                        Periksa angka: harga beli ini melebihi atau sama dengan harga jual (
                        {formatRupiah(obatObj.harga_jual)}).
                      </p>
                    ) : obatObj ? (
                      <p className="mt-1.5 text-[11px] font-semibold text-[#00874B]">
                        Harga jual {formatRupiah(obatObj.harga_jual)} | Perkiraan margin {marginPct}%
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => submitPo("draft")}
                className="btn-secondary flex-1 rounded-xl py-3 text-sm"
              >
                Simpan sebagai Draf
              </button>
              <button type="submit" className="btn-primary flex-1 rounded-xl py-3 text-sm">
                Simpan &amp; Kirim Pesanan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Penerimaan Barang */}
      {receivePo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-terima-barang"
          className="no-print animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-[2px]"
          onClick={() => setReceivePo(null)}
        >
          <form
            onSubmit={handleReceiveSubmit}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="judul-terima-barang" className="text-lg font-extrabold text-[#212121]">
                Penerimaan Barang ({receivePo.no_po})
              </h3>
              <button
                type="button"
                onClick={() => setReceivePo(null)}
                aria-label="Tutup modal"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4">
              <label htmlFor="faktur-supplier" className="mb-1 block text-xs font-bold text-[#212121]">
                Nomor faktur dari pemasok
              </label>
              <input
                id="faktur-supplier"
                required
                placeholder="Contoh: FKT-20261211-01"
                value={noFaktur}
                onChange={(e) => setNoFaktur(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-bold outline-none focus:border-[#00874B]"
              />
            </div>

            <div className="mt-4 space-y-3">
              {receiveLines.map((line, idx) => (
                <div key={line.id_detail_po} className="rounded-2xl bg-[#F4F6F9] p-3.5 text-xs">
                  <p className="font-extrabold text-[#212121]">
                    {line.nama_obat} (sisa pesan {line.sisa})
                  </p>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#525C6A]">
                        Nomor Batch
                      </label>
                      <input
                        required
                        placeholder="Sesuai kemasan, mis. PCM-2601"
                        value={line.no_batch}
                        onChange={(e) =>
                          setReceiveLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, no_batch: e.target.value } : l))
                          )
                        }
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#525C6A]">
                        Tanggal Kedaluwarsa
                      </label>
                      <input
                        type="date"
                        required
                        value={line.tgl_kedaluwarsa}
                        onChange={(e) =>
                          setReceiveLines((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, tgl_kedaluwarsa: e.target.value } : l
                            )
                          )
                        }
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#525C6A]">
                        Jumlah Diterima
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={line.sisa}
                        value={line.jumlah_diterima}
                        onChange={(e) =>
                          setReceiveLines((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, jumlah_diterima: Number(e.target.value) } : l
                            )
                          )
                        }
                        className="tabular-nums w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 font-bold"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button type="submit" className="btn-primary mt-5 w-full rounded-xl py-3 text-sm">
              Simpan Penerimaan &amp; Tambah Stok
            </button>
          </form>
        </div>
      )}

      {/* Modal Retur Pembelian */}
      {returTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-retur-barang"
          className="no-print animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-[2px]"
          onClick={() => setReturTarget(null)}
        >
          <form
            onSubmit={handleReturSubmit}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="judul-retur-barang" className="text-lg font-extrabold text-[#212121]">
                Retur Pembelian (Faktur {returTarget.no_faktur})
              </h3>
              <button
                type="button"
                onClick={() => setReturTarget(null)}
                aria-label="Tutup modal"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="alasan-retur" className="mb-1 block text-xs font-bold text-[#212121]">
                  Alasan retur
                </label>
                <input
                  id="alasan-retur"
                  required
                  value={returAlasan}
                  onChange={(e) => setReturAlasan(e.target.value)}
                  placeholder="Contoh: Kemasan dus penyok atau kedaluwarsa terlalu dekat"
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-[#00874B]"
                />
              </div>
              {returTarget.detail.map((d) => (
                <div
                  key={d.id_batch}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[#F4F6F9] p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#212121]">{d.batch.obat.nama_obat}</p>
                    <p className="text-xs text-[#525C6A]">
                      Batch {d.batch.no_batch} (stok tersedia {d.batch.stok_batch})
                    </p>
                  </div>
                  <input
                    aria-label={`Jumlah retur ${d.batch.obat.nama_obat}`}
                    type="number"
                    min={0}
                    max={d.batch.stok_batch}
                    value={returQty[d.id_batch] ?? 0}
                    onChange={(e) =>
                      setReturQty((prev) => ({ ...prev, [d.id_batch]: Number(e.target.value) }))
                    }
                    className="tabular-nums w-20 rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-center font-bold"
                  />
                </div>
              ))}
            </div>
            <button type="submit" className="btn-primary mt-5 w-full rounded-xl py-3 text-sm">
              Simpan Nota Retur &amp; Kurangi Stok
            </button>
          </form>
        </div>
      )}
      {/* Modal Cetak Surat Pesanan (PO) */}
      {printPo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cetak Surat Pesanan"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 print:static print:block print:bg-white print:p-0"
          onClick={() => setPrintPo(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="print-only-container animate-modal-pop max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="no-print mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#212121]">Pratinjau Surat Pesanan</h3>
              <button
                type="button"
                onClick={() => setPrintPo(null)}
                aria-label="Tutup pratinjau PO"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F4F6F9] p-5 text-xs print:border-0 print:bg-white">
              <p className="text-center text-sm font-extrabold text-[#212121]">
                SURAT PESANAN OBAT (MYMEDICINE)
              </p>
              <p className="mt-0.5 text-center text-[#525C6A]">
                Jl. Mulyorejo No. 10, Surabaya | APJ: apt. Javier Fabian Yowita, S.Farm
              </p>
              <div className="my-3 space-y-1 border-y border-dashed border-[#D1D5DB] py-2">
                <p>No. PO: <strong>{printPo.no_po}</strong></p>
                <p>Tanggal: {formatTanggal(printPo.tgl_po)}</p>
                <p>Kepada PBF: <strong>{printPo.supplier.nama_supplier}</strong></p>
                {printPo.catatan && <p>Catatan: {printPo.catatan}</p>}
              </div>
              <div className="space-y-1.5">
                {printPo.detail.map((d) => (
                  <div key={d.id_detail_po} className="flex justify-between gap-2">
                    <span>
                      {d.obat.nama_obat} ({d.jumlah_pesan} {d.obat.satuan.toLowerCase()})
                    </span>
                    <span className="tabular-nums font-bold">
                      {formatRupiah(d.jumlah_pesan * d.harga_beli)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between border-t border-dashed border-[#D1D5DB] pt-2 font-extrabold text-[#212121]">
                <span>Estimasi Total Pesanan</span>
                <span className="tabular-nums">
                  {formatRupiah(
                    printPo.detail.reduce((acc, d) => acc + d.jumlah_pesan * d.harga_beli, 0)
                  )}
                </span>
              </div>
            </div>
            <div className="no-print mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-primary flex-1 gap-2 rounded-xl py-2.5 text-xs"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak Surat Pesanan</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintPo(null)}
                className="btn-secondary rounded-xl px-4 py-2.5 text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
