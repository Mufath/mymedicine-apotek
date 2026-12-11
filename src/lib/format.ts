import { getWibDateString, getWibParts } from "@/lib/timezone";

/**
 * Format mata uang, tanggal, waktu, nomor referensi, dan label ramah pengguna
 * sesuai pedoman Bahasa Indonesia polos untuk MyMedicine.
 * - Rupiah tanpa spasi: Rp50.500
 * - Tanggal eksplisit tidak ambigu: 3 Desember 2026
 * - Waktu memakai titik: 09.20 WIB
 */

const BULAN_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function formatRupiah(
  value: number | string | { toNumber?: () => number } | null | undefined
): string {
  const num =
    typeof value === "object" && value !== null && typeof value.toNumber === "function"
      ? value.toNumber()
      : Number(value ?? 0);
  const safe = Number.isFinite(num) ? Math.round(num) : 0;
  const prefix = safe < 0 ? "-Rp" : "Rp";
  return `${prefix}${Math.abs(safe).toLocaleString("id-ID")}`;
}

export function formatTanggal(date: Date | string | null | undefined, shortMonth = false): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  const { day, monthIndex, year } = getWibParts(d);
  const month = shortMonth ? BULAN_SINGKAT[monthIndex] : BULAN_ID[monthIndex];
  return `${day} ${month} ${year}`;
}

export function formatWaktu(date: Date | string | null | undefined): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  const { hour, minute } = getWibParts(d);
  return `${hour}.${minute} WIB`;
}

export function formatTanggalWaktu(date: Date | string | null | undefined): string {
  if (!date) return "-";
  return `${formatTanggal(date, true)}, ${formatWaktu(date)}`;
}

export function generateRefNumber(prefix: "PSN" | "STR" | "PO" | "RTR"): string {
  const wibDay = getWibDateString(new Date()); // YYYY-MM-DD
  const yyyymmdd = wibDay.replaceAll("-", "");
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  if (prefix === "PO") {
    return `${prefix}-${yyyymmdd.slice(0, 6)}-${rand}`;
  }
  return `${prefix}-${yyyymmdd}-${rand}`;
}

export const BANK_ACCOUNTS = {
  transfer_bca: {
    id: "transfer_bca",
    bank: "BCA",
    logo: "/logos/bca.png",
    rekening: "1234 5678 90",
    atasNama: "MyMedicine Surabaya",
  },
  transfer_mandiri: {
    id: "transfer_mandiri",
    bank: "Mandiri",
    logo: "/logos/mandiri.png",
    rekening: "1400 0987 6543 2",
    atasNama: "MyMedicine Surabaya",
  },
  transfer_bri: {
    id: "transfer_bri",
    bank: "BRI",
    logo: "/logos/bri.png",
    rekening: "0098 0102 3456 501",
    atasNama: "MyMedicine Surabaya",
  },
} as const;

export const KELUHAN_META: Record<
  string,
  { label: string; badgeBg: string; textColor: string }
> = {
  demam: {
    label: "Demam & Nyeri",
    badgeBg: "#FEF3C7",
    textColor: "#92400E",
  },
  batuk: {
    label: "Batuk & Flu",
    badgeBg: "#DBEAFE",
    textColor: "#1E40AF",
  },
  maag: {
    label: "Maag & Perut",
    badgeBg: "#EBFBF3",
    textColor: "#006B3B",
  },
  vitamin: {
    label: "Vitamin & Imun",
    badgeBg: "#FFEDD5",
    textColor: "#9A3412",
  },
  infeksi: {
    label: "Infeksi (Resep)",
    badgeBg: "#FEE2E2",
    textColor: "#991B1B",
  },
};

export const STATUS_PESANAN_META: Record<string, { label: string; cls: string }> = {
  menunggu_resep: { label: "Menunggu Cek Apoteker", cls: "bg-[#FEF3C7] text-[#92400E]" },
  menunggu_bayar: { label: "Menunggu Pembayaran", cls: "bg-[#FFEDD5] text-[#9A3412]" },
  diproses: { label: "Obat Sedang Disiapkan", cls: "bg-[#DBEAFE] text-[#1E40AF]" },
  siap: { label: "Siap Diambil di Apotek", cls: "bg-[#EBFBF3] text-[#006B3B]" },
  dikirim: { label: "Sedang Diantar Kurir", cls: "bg-[#EBFBF3] text-[#006B3B]" },
  selesai: { label: "Pesanan Selesai", cls: "bg-[#DCFCE7] text-[#15803D]" },
  ditolak: { label: "Resep Belum Dapat Dipenuhi", cls: "bg-[#FEE2E2] text-[#B91C1C]" },
  batal: { label: "Dibatalkan", cls: "bg-[#F1F5F9] text-[#525C6A]" },
};

export function formatStatusPesanan(status: string): { label: string; cls: string } {
  return (
    STATUS_PESANAN_META[status] ?? {
      label: status.replaceAll("_", " "),
      cls: "bg-[#F1F5F9] text-[#525C6A]",
    }
  );
}

export function formatStatusBayar(status: string): string {
  const map: Record<string, string> = {
    belum_bayar: "Belum dibayar",
    menunggu_konfirmasi: "Menunggu verifikasi kasir",
    lunas: "Sudah lunas",
  };
  return map[status] ?? status.replaceAll("_", " ");
}

export function formatMetodeBayar(metode: string | null | undefined): string {
  if (!metode) return "-";
  const map: Record<string, string> = {
    tunai: "Tunai",
    debit: "Kartu Debit",
    qris: "QRIS",
    transfer_bca: "Transfer BCA",
    transfer_mandiri: "Transfer Mandiri",
    transfer_bri: "Transfer BRI",
    tunai_ambil: "Bayar di Apotek",
  };
  return map[metode] ?? metode.replaceAll("_", " ");
}

export function formatStatusPo(status: string): { label: string; cls: string } {
  const map: Record<string, { label: string; cls: string }> = {
    draft: { label: "Draf", cls: "bg-[#F1F5F9] text-[#525C6A]" },
    dikirim: { label: "Dikirim ke Pemasok", cls: "bg-[#DBEAFE] text-[#1E40AF]" },
    diterima_sebagian: { label: "Diterima Sebagian", cls: "bg-[#FEF3C7] text-[#92400E]" },
    selesai: { label: "Selesai Diterima", cls: "bg-[#DCFCE7] text-[#15803D]" },
    batal: { label: "Dibatalkan", cls: "bg-[#FEE2E2] text-[#B91C1C]" },
  };
  return map[status] ?? { label: status.replaceAll("_", " "), cls: "bg-[#F1F5F9] text-[#525C6A]" };
}

export function formatPeran(peran: string): string {
  const map: Record<string, string> = {
    kasir: "Kasir",
    apoteker: "Apoteker",
    admin_gudang: "Admin Gudang",
    pemilik: "Pemilik Apotek",
    pelanggan: "Pelanggan",
  };
  return map[peran] ?? peran.replaceAll("_", " ");
}

export function formatJenisMutasi(jenis: string): string {
  const map: Record<string, string> = {
    pembelian: "Penerimaan Barang",
    penjualan: "Penjualan Kasir",
    pesanan_online: "Pesanan Online",
    retur_pembelian: "Retur ke Pemasok",
    opname: "Penyesuaian Stok Fisik",
  };
  return map[jenis] ?? jenis.replaceAll("_", " ");
}

export function formatStatusVerifikasi(status: string): { label: string; cls: string } {
  const map: Record<string, { label: string; cls: string }> = {
    menunggu: { label: "Menunggu Periksa", cls: "bg-[#FEF3C7] text-[#92400E]" },
    disetujui: { label: "Disetujui", cls: "bg-[#DCFCE7] text-[#15803D]" },
    disesuaikan: { label: "Disetujui & Disesuaikan", cls: "bg-[#DBEAFE] text-[#1E40AF]" },
    ditolak: { label: "Ditolak", cls: "bg-[#FEE2E2] text-[#B91C1C]" },
  };
  return map[status] ?? { label: status, cls: "bg-[#F1F5F9] text-[#525C6A]" };
}
