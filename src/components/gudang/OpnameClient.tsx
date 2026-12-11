"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ClipboardCheck, Search } from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { formatTanggal } from "@/lib/format";

interface OpnameBatch {
  id_batch: number;
  no_batch: string;
  tgl_kedaluwarsa: string;
  stok_batch: number;
  obat: { kode_obat: string; nama_obat: string; satuan: string };
}

interface OpnameHistory {
  id_opname: number;
  tgl_opname: string;
  keterangan: string | null;
  pengguna: { nama_pengguna: string };
  detail: Array<{
    id_detail_opname: number;
    stok_sistem: number;
    stok_fisik: number;
    selisih: number;
    alasan: string | null;
    batch: { no_batch: string; obat: { nama_obat: string } };
  }>;
}

export function OpnameClient({
  userName,
  role,
}: {
  userName: string;
  role: "admin_gudang" | "pemilik";
}) {
  const [batches, setBatches] = useState<OpnameBatch[]>([]);
  const [riwayat, setRiwayat] = useState<OpnameHistory[]>([]);
  const [fisikInput, setFisikInput] = useState<Record<number, string>>({});
  const [alasan, setAlasan] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [keterangan, setKeterangan] = useState("Pengecekan stok fisik berkala");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/gudang/opname");
    if (res.ok) {
      const d = await res.json();
      const bList: OpnameBatch[] = Array.isArray(d.batches) ? d.batches : [];
      setBatches(bList);
      setRiwayat(Array.isArray(d.riwayat) ? d.riwayat : []);
      const init: Record<number, string> = {};
      for (const b of bList) init[b.id_batch] = String(b.stok_batch);
      setFisikInput(init);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function getParsedFisik(b: OpnameBatch): number {
    const raw = (fisikInput[b.id_batch] ?? "").trim();
    if (raw === "") return b.stok_batch;
    const n = Math.floor(Number(raw));
    return Number.isFinite(n) && n >= 0 ? n : b.stok_batch;
  }

  const changedBatches = batches.filter((b) => {
    const raw = (fisikInput[b.id_batch] ?? "").trim();
    if (raw === "") return false;
    return getParsedFisik(b) !== b.stok_batch;
  });

  const visibleBatches = batches.filter((b) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      b.obat.nama_obat.toLowerCase().includes(q) ||
      b.obat.kode_obat.toLowerCase().includes(q) ||
      b.no_batch.toLowerCase().includes(q);
    if (!matchSearch) return false;
    if (onlyDiff) {
      return getParsedFisik(b) !== b.stok_batch;
    }
    return true;
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (changedBatches.length === 0) {
      setFeedback({
        type: "err",
        text: "Belum ada angka hitung fisik yang diubah. Ubah minimal satu jumlah stok batch sebelum menyimpan.",
      });
      return;
    }

    const missingReason = changedBatches.find((b) => !(alasan[b.id_batch] ?? "").trim());
    if (missingReason) {
      setFeedback({
        type: "err",
        text: `Isi alasan selisih untuk ${missingReason.obat.nama_obat} (Batch ${missingReason.no_batch}) sebelum menyimpan.`,
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/gudang/opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keterangan,
          items: changedBatches.map((b) => ({
            id_batch: b.id_batch,
            stok_fisik: getParsedFisik(b),
            alasan: (alasan[b.id_batch] ?? "").trim(),
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setFeedback({
          type: "ok",
          text: `Penyesuaian ${changedBatches.length} batch tersimpan dan dicatat pada kartu stok.`,
        });
        setAlasan({});
        await loadData();
      } else {
        setFeedback({
          type: "err",
          text: data.error || "Gagal menyimpan penyesuaian stok fisik.",
        });
      }
    } catch {
      setFeedback({ type: "err", text: "Koneksi terganggu saat menyimpan." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Pengecekan Stok Fisik (Opname)"
      subtitle="Cocokkan jumlah fisik di rak apotek dengan catatan sistem per nomor batch."
    >
      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`animate-panel-in mb-4 flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold ${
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

      {role === "admin_gudang" && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-[#E5E7EB] bg-white p-5 shadow-2xs sm:p-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="ket-opname" className="mb-1 block text-xs font-bold text-[#212121]">
                Keterangan sesi pengecekan
              </label>
              <input
                id="ket-opname"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                className="w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-medium outline-none focus:border-[#00874B]"
              />
            </div>
            <button
              type="submit"
              disabled={saving || changedBatches.length === 0}
              className="btn-primary gap-2 rounded-xl px-5 py-2.5 text-xs"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>
                {saving
                  ? "Menyimpan..."
                  : changedBatches.length > 0
                    ? `Simpan ${changedBatches.length} Penyesuaian`
                    : "Belum Ada Selisih"}
              </span>
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <label htmlFor="cari-opname" className="sr-only">
                Cari nama obat, kode, atau nomor batch
              </label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525C6A]" />
              <input
                id="cari-opname"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari obat, kode, atau nomor batch..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pl-10 pr-4 text-xs font-medium outline-none focus:border-[#00874B]"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyDiff((v) => !v)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                onlyDiff
                  ? "border-[#00874B] bg-[#EBFBF3] text-[#006B3B]"
                  : "border-[#E5E7EB] bg-white text-[#525C6A] hover:bg-[#F4F6F9]"
              }`}
            >
              {onlyDiff ? `Menampilkan Berselisih (${changedBatches.length})` : "Hanya Berselisih"}
            </button>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E7EB] bg-[#F4F6F9] text-[#525C6A]">
                <tr>
                  <th className="px-4 py-3 font-extrabold">Obat &amp; Batch</th>
                  <th className="px-3 py-3 font-extrabold">Kedaluwarsa</th>
                  <th className="px-3 py-3 font-extrabold">Stok Sistem</th>
                  <th className="px-3 py-3 font-extrabold">Hitung Fisik</th>
                  <th className="px-3 py-3 font-extrabold">Selisih</th>
                  <th className="px-4 py-3 font-extrabold">Alasan (wajib bila selisih)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visibleBatches.map((b) => {
                  const rawStr = fisikInput[b.id_batch] ?? String(b.stok_batch);
                  const val = getParsedFisik(b);
                  const diff = rawStr.trim() === "" ? 0 : val - b.stok_batch;
                  return (
                    <tr key={b.id_batch} className={diff !== 0 ? "bg-[#EBFBF3]/40" : ""}>
                      <td className="px-4 py-3">
                        <p className="font-extrabold text-[#212121]">{b.obat.nama_obat}</p>
                        <p className="text-xs text-[#525C6A]">
                          {b.obat.kode_obat} | Batch {b.no_batch}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[#525C6A]">{formatTanggal(b.tgl_kedaluwarsa, true)}</td>
                      <td className="tabular-nums px-3 py-3 font-bold">{b.stok_batch}</td>
                      <td className="px-3 py-3">
                        <input
                          aria-label={`Hitung fisik ${b.obat.nama_obat} batch ${b.no_batch}`}
                          type="number"
                          min={0}
                          value={rawStr}
                          onChange={(e) =>
                            setFisikInput((prev) => ({ ...prev, [b.id_batch]: e.target.value }))
                          }
                          className="tabular-nums w-20 rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-center font-extrabold outline-none focus:border-[#00874B]"
                        />
                      </td>
                      <td className="tabular-nums px-3 py-3 font-extrabold">
                        <span
                          className={
                            diff === 0
                              ? "text-[#525C6A]"
                              : diff > 0
                                ? "text-[#15803D]"
                                : "text-[#B91C1C]"
                          }
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          aria-label={`Alasan selisih ${b.obat.nama_obat}`}
                          required={diff !== 0}
                          value={alasan[b.id_batch] ?? ""}
                          onChange={(e) =>
                            setAlasan((prev) => ({ ...prev, [b.id_batch]: e.target.value }))
                          }
                          placeholder={diff !== 0 ? "Wajib isi alasan selisih" : "Contoh: 1 strip rusak"}
                          className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#00874B]"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </form>
      )}

      {/* Riwayat Opname */}
      <section className="mt-6 space-y-3">
        <h2 className="text-base font-extrabold text-[#212121]">Riwayat Pengecekan Stok</h2>
        {riwayat.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center text-xs text-[#525C6A]">
            Belum ada catatan pengecekan stok sebelumnya.
          </div>
        ) : (
          riwayat.map((op) => (
            <div key={op.id_opname} className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs shadow-2xs">
              <p className="font-extrabold text-[#212121]">
                {formatTanggal(op.tgl_opname)} | {op.keterangan} (oleh {op.pengguna.nama_pengguna})
              </p>
              <div className="mt-2 space-y-1 text-[#525C6A]">
                {op.detail.map((d) => (
                  <p key={d.id_detail_opname}>
                    {d.batch.obat.nama_obat} (Batch {d.batch.no_batch}): sistem {d.stok_sistem} →
                    fisik {d.stok_fisik} (selisih {d.selisih > 0 ? `+${d.selisih}` : d.selisih})
                  </p>
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </StaffShell>
  );
}
