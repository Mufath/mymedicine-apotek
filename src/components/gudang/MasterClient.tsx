"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Power, Search, X } from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { BpomBadge } from "@/components/BpomBadge";
import { SlidingTabs } from "@/components/SlidingTabs";
import { formatPeran, formatRupiah } from "@/lib/format";

type EntityTab = "obat" | "kategori" | "supplier" | "pengguna";

const TAB_LABELS: Record<EntityTab, string> = {
  obat: "Obat",
  kategori: "Kategori",
  supplier: "Pemasok",
  pengguna: "Pegawai",
};

export function MasterClient({
  userName,
  role,
}: {
  userName: string;
  role: "admin_gudang" | "pemilik";
}) {
  const [tab, setTab] = useState<EntityTab>("obat");
  const [loadedTab, setLoadedTab] = useState<EntityTab | null>(null);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [search, setSearch] = useState("");
  const [kategoriOpts, setKategoriOpts] = useState<
    Array<{ id_kategori: number; nama_kategori: string }>
  >([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadTab = useCallback(async (entity: EntityTab) => {
    setItems([]);
    setLoadedTab(null);
    const res = await fetch(`/api/gudang/master/${entity}`);
    if (res.ok) {
      const d = await res.json();
      setItems(Array.isArray(d.items) ? d.items : []);
      if (Array.isArray(d.kategori)) setKategoriOpts(d.kategori);
      setLoadedTab(entity);
    }
  }, []);

  useEffect(() => {
    setSearch("");
    loadTab(tab);
  }, [tab, loadTab]);

  useEffect(() => {
    if (!modalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  async function toggleStatus(idKey: string, idVal: number, currentStatus: number) {
    setFeedback(null);
    const res = await fetch(`/api/gudang/master/${tab}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [idKey]: idVal, status_aktif: currentStatus === 1 ? 0 : 1 }),
    });
    if (res.ok) {
      setFeedback({ type: "ok", text: "Status aktif berhasil diperbarui." });
      await loadTab(tab);
    } else {
      setFeedback({ type: "err", text: "Gagal memperbarui status aktif." });
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const idKey =
      tab === "obat"
        ? "id_obat"
        : tab === "kategori"
          ? "id_kategori"
          : tab === "supplier"
            ? "id_supplier"
            : "id_pengguna";

    const isEdit = editingId !== null;
    const payload = isEdit ? { ...form, [idKey]: editingId } : form;

    const res = await fetch(`/api/gudang/master/${tab}`, {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      setFeedback({ type: "err", text: d.error || "Gagal menyimpan data." });
      return;
    }
    setModalOpen(false);
    setEditingId(null);
    setForm({});
    setFeedback({
      type: "ok",
      text: isEdit ? "Perubahan data berhasil disimpan." : "Data baru berhasil ditambahkan.",
    });
    await loadTab(tab);
  }

  function openAddModal() {
    setEditingId(null);
    if (tab === "obat") {
      setForm({
        id_kategori: String(kategoriOpts[0]?.id_kategori ?? 1),
        kode_obat: "",
        nama_obat: "",
        golongan: "bebas",
        satuan: "Strip",
        harga_beli: "5000",
        harga_jual: "8000",
        stok_minimum: "15",
        keluhan: "demam",
        kegunaan: "",
        dosis_ringkas: "",
      });
    } else if (tab === "kategori") {
      setForm({ nama_kategori: "", keterangan: "" });
    } else if (tab === "supplier") {
      setForm({ nama_supplier: "", alamat: "", telepon: "", email: "", nama_kontak: "" });
    } else {
      setForm({ nama_pengguna: "", username: "", password: "", peran: "kasir" });
    }
    setModalOpen(true);
  }

  function openEditModal(item: Record<string, unknown>, idVal: number) {
    setEditingId(idVal);
    if (tab === "obat") {
      setForm({
        id_kategori: String(item.id_kategori ?? kategoriOpts[0]?.id_kategori ?? 1),
        kode_obat: String(item.kode_obat ?? ""),
        nama_obat: String(item.nama_obat ?? ""),
        golongan: String(item.golongan ?? "bebas"),
        satuan: String(item.satuan ?? "Strip"),
        harga_beli: String(item.harga_beli ?? ""),
        harga_jual: String(item.harga_jual ?? ""),
        stok_minimum: String(item.stok_minimum ?? "15"),
        keluhan: String(item.keluhan ?? "demam"),
        kegunaan: String(item.kegunaan ?? ""),
        dosis_ringkas: String(item.dosis_ringkas ?? ""),
      });
    } else if (tab === "kategori") {
      setForm({
        nama_kategori: String(item.nama_kategori ?? ""),
        keterangan: String(item.keterangan ?? ""),
      });
    } else if (tab === "supplier") {
      setForm({
        nama_supplier: String(item.nama_supplier ?? ""),
        alamat: String(item.alamat ?? ""),
        telepon: String(item.telepon ?? ""),
        email: String(item.email ?? ""),
        nama_kontak: String(item.nama_kontak ?? ""),
      });
    } else {
      setForm({
        nama_pengguna: String(item.nama_pengguna ?? ""),
        username: String(item.username ?? ""),
        peran: String(item.peran ?? "kasir"),
      });
    }
    setModalOpen(true);
  }

  const canEdit = role === "admin_gudang";
  const q = search.trim().toLowerCase();
  const visibleItems = items.filter((item) => {
    if (!q) return true;
    return JSON.stringify(item).toLowerCase().includes(q);
  });

  return (
    <StaffShell
      role={role}
      userName={userName}
      title="Master Data MyMedicine"
      subtitle="Kelola daftar obat, kategori, pemasok resmi, dan akun pegawai (data lama diarsipkan nonaktif agar riwayat aman)."
      headerRight={
        canEdit ? (
          <button
            type="button"
            onClick={openAddModal}
            className="btn-primary gap-1.5 rounded-xl px-4 py-2 text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah {TAB_LABELS[tab]}</span>
          </button>
        ) : null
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

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <SlidingTabs
          ariaLabel="Kategori master data"
          value={tab}
          onChange={(v) => setTab(v as EntityTab)}
          items={(["obat", "kategori", "supplier", "pengguna"] as EntityTab[]).map((t) => ({
            id: t,
            label: TAB_LABELS[t],
          }))}
        />

        <div className="relative w-full sm:w-64">
          <label htmlFor="cari-master" className="sr-only">
            Cari data master
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#525C6A]" />
          <input
            id="cari-master"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Cari ${TAB_LABELS[tab].toLowerCase()}...`}
            className="w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pl-10 pr-3 text-xs font-medium outline-none focus:border-[#00874B]"
          />
        </div>
      </div>

      <div key={tab} className="animate-panel-in overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7EB] bg-[#F4F6F9] text-[#525C6A]">
              <tr>
                <th className="px-5 py-3.5 font-extrabold">Nama &amp; Identitas</th>
                <th className="px-4 py-3.5 font-extrabold">Detail</th>
                <th className="px-4 py-3.5 font-extrabold">Status</th>
                {canEdit && <th className="px-5 py-3.5 text-right font-extrabold">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loadedTab !== tab ? (
                <tr>
                  <td colSpan={canEdit ? 4 : 3} className="px-5 py-8 text-center text-xs text-[#525C6A]">
                    Memuat data {TAB_LABELS[tab].toLowerCase()}...
                  </td>
                </tr>
              ) : visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 4 : 3} className="px-5 py-8 text-center text-xs text-[#525C6A]">
                    Belum ada data {TAB_LABELS[tab].toLowerCase()}.
                  </td>
                </tr>
              ) : (
                visibleItems.map((item, idx) => {
                  const status = Number(item.status_aktif ?? 1);
                  const idKey =
                    tab === "obat"
                      ? "id_obat"
                      : tab === "kategori"
                        ? "id_kategori"
                        : tab === "supplier"
                          ? "id_supplier"
                          : "id_pengguna";
                  const idVal = Number(item[idKey]);

                  return (
                    <tr key={`${tab}-${idVal || idx}`} className={status === 0 ? "opacity-55" : ""}>
                      <td className="px-5 py-3.5">
                        {tab === "obat" && (
                          <>
                            <p className="text-sm font-extrabold text-[#212121]">
                              {String(item.nama_obat)}
                            </p>
                            <div className="mt-1 flex items-center gap-2">
                              <span className="text-xs font-semibold text-[#525C6A]">
                                {String(item.kode_obat)}
                              </span>
                              <BpomBadge golongan={String(item.golongan)} compact />
                            </div>
                          </>
                        )}
                        {tab === "kategori" && (
                          <p className="text-sm font-extrabold text-[#212121]">
                            {String(item.nama_kategori)}
                          </p>
                        )}
                        {tab === "supplier" && (
                          <>
                            <p className="text-sm font-extrabold text-[#212121]">
                              {String(item.nama_supplier)}
                            </p>
                            <p className="text-xs text-[#525C6A]">{String(item.alamat)}</p>
                          </>
                        )}
                        {tab === "pengguna" && (
                          <>
                            <p className="text-sm font-extrabold text-[#212121]">
                              {String(item.nama_pengguna)}
                            </p>
                            <p className="text-xs text-[#525C6A]">@{String(item.username)}</p>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[#525C6A]">
                        {tab === "obat" && (
                          <span className="tabular-nums font-bold">
                            Beli {formatRupiah(Number(item.harga_beli))} | Jual{" "}
                            <strong className="text-[#00874B]">
                              {formatRupiah(Number(item.harga_jual))}
                            </strong>{" "}
                            / {String(item.satuan).toLowerCase()}
                          </span>
                        )}
                        {tab === "kategori" && <span>{String(item.keterangan ?? "-")}</span>}
                        {tab === "supplier" && (
                          <span>
                            {String(item.telepon)} | Kontak: {String(item.nama_kontak ?? "-")}
                          </span>
                        )}
                        {tab === "pengguna" && (
                          <span className="rounded-full bg-[#EBFBF3] px-2.5 py-0.5 text-xs font-bold text-[#006B3B]">
                            {formatPeran(String(item.peran))}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            status === 1
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : "bg-[#F1F5F9] text-[#525C6A]"
                          }`}
                        >
                          {status === 1 ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(item, idVal)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#A7F3D0] bg-[#EBFBF3] px-3 py-1.5 text-xs font-bold text-[#006B3B] transition-colors hover:bg-[#D1FAE5]"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleStatus(idKey, idVal, status)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-bold text-[#212121] transition-colors hover:bg-[#F4F6F9]"
                            >
                              <Power className="h-3 w-3" />
                              <span>{status === 1 ? "Nonaktifkan" : "Aktifkan"}</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-modal-master"
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-[2px]"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="judul-modal-master" className="text-lg font-extrabold text-[#212121]">
                {editingId !== null
                  ? `Ubah Data ${TAB_LABELS[tab]}`
                  : `Tambah ${TAB_LABELS[tab]} Baru`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#525C6A] hover:bg-[#F4F6F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              {tab === "obat" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-bold">Kode obat</label>
                      <input
                        required
                        disabled={editingId !== null}
                        value={form.kode_obat ?? ""}
                        onChange={(e) => setForm({ ...form, kode_obat: e.target.value })}
                        placeholder="OBT-009"
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 disabled:bg-[#F4F6F9]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold">Kategori</label>
                      <select
                        value={form.id_kategori ?? ""}
                        onChange={(e) => setForm({ ...form, id_kategori: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5"
                      >
                        {kategoriOpts.map((k) => (
                          <option key={k.id_kategori} value={k.id_kategori}>
                            {k.nama_kategori}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Nama obat</label>
                    <input
                      required
                      value={form.nama_obat ?? ""}
                      onChange={(e) => setForm({ ...form, nama_obat: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block font-bold">Golongan</label>
                      <select
                        value={form.golongan ?? "bebas"}
                        onChange={(e) => setForm({ ...form, golongan: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-2.5 py-2.5"
                      >
                        <option value="bebas">Bebas</option>
                        <option value="bebas_terbatas">Bebas Terbatas</option>
                        <option value="keras">Keras (Resep)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-bold">Satuan</label>
                      <input
                        required
                        value={form.satuan ?? "Strip"}
                        onChange={(e) => setForm({ ...form, satuan: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold">Stok Minimum</label>
                      <input
                        type="number"
                        required
                        value={form.stok_minimum ?? "15"}
                        onChange={(e) => setForm({ ...form, stok_minimum: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-bold">Harga beli (Rp)</label>
                      <input
                        type="number"
                        required
                        value={form.harga_beli ?? ""}
                        onChange={(e) => setForm({ ...form, harga_beli: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold">Harga jual (Rp)</label>
                      <input
                        type="number"
                        required
                        value={form.harga_jual ?? ""}
                        onChange={(e) => setForm({ ...form, harga_jual: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Kelompok Keluhan (Katalog)</label>
                    <select
                      value={form.keluhan ?? "demam"}
                      onChange={(e) => setForm({ ...form, keluhan: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5"
                    >
                      <option value="demam">Demam &amp; Nyeri</option>
                      <option value="batuk">Batuk &amp; Flu</option>
                      <option value="maag">Maag &amp; Perut</option>
                      <option value="vitamin">Vitamin &amp; Imun</option>
                      <option value="infeksi">Infeksi (Resep)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Kegunaan ringkas</label>
                    <input
                      value={form.kegunaan ?? ""}
                      onChange={(e) => setForm({ ...form, kegunaan: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Anjuran dosis ringkas</label>
                    <input
                      value={form.dosis_ringkas ?? ""}
                      onChange={(e) => setForm({ ...form, dosis_ringkas: e.target.value })}
                      placeholder="Contoh: 1 tablet 3x sehari sesudah makan"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                </>
              )}

              {tab === "kategori" && (
                <>
                  <div>
                    <label className="mb-1 block font-bold">Nama kategori</label>
                    <input
                      required
                      value={form.nama_kategori ?? ""}
                      onChange={(e) => setForm({ ...form, nama_kategori: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Keterangan</label>
                    <input
                      value={form.keterangan ?? ""}
                      onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                </>
              )}

              {tab === "supplier" && (
                <>
                  <div>
                    <label className="mb-1 block font-bold">Nama pemasok resmi</label>
                    <input
                      required
                      value={form.nama_supplier ?? ""}
                      onChange={(e) => setForm({ ...form, nama_supplier: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Alamat</label>
                    <input
                      required
                      value={form.alamat ?? ""}
                      onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-bold">Telepon</label>
                      <input
                        required
                        value={form.telepon ?? ""}
                        onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold">Email pemasok</label>
                      <input
                        type="email"
                        value={form.email ?? ""}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="order@pemasok.co.id"
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Nama penanggung jawab (kontak)</label>
                    <input
                      value={form.nama_kontak ?? ""}
                      onChange={(e) => setForm({ ...form, nama_kontak: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                </>
              )}

              {tab === "pengguna" && (
                <>
                  <div>
                    <label className="mb-1 block font-bold">Nama lengkap pegawai</label>
                    <input
                      required
                      value={form.nama_pengguna ?? ""}
                      onChange={(e) => setForm({ ...form, nama_pengguna: e.target.value })}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-bold">Username login</label>
                      <input
                        required
                        disabled={editingId !== null}
                        value={form.username ?? ""}
                        onChange={(e) => setForm({ ...form, username: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 disabled:bg-[#F4F6F9]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-bold">Peran</label>
                      <select
                        value={form.peran ?? "kasir"}
                        onChange={(e) => setForm({ ...form, peran: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5"
                      >
                        <option value="kasir">Kasir</option>
                        <option value="apoteker">Apoteker</option>
                        <option value="admin_gudang">Admin Gudang</option>
                        <option value="pemilik">Pemilik Apotek</option>
                      </select>
                    </div>
                  </div>
                  {editingId === null && (
                    <div>
                      <label className="mb-1 block font-bold">Kata sandi awal (min. 6 karakter)</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={form.password ?? ""}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5"
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            <button type="submit" className="btn-primary mt-5 w-full rounded-xl py-3 text-sm">
              {editingId !== null ? "Simpan Perubahan" : "Simpan Data Baru"}
            </button>
          </form>
        </div>
      )}
    </StaffShell>
  );
}
