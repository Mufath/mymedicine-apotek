/**
 * Tipe domain bersama (Entity & Role) sesuai Bab 4 & Bab 6.
 * Dipakai oleh lapisan services/, api/, maupun UI components/.
 */

export type PeranPengguna =
  | "pelanggan"
  | "admin_gudang"
  | "apoteker"
  | "kasir"
  | "pemilik";

export type GolonganObat = "bebas" | "bebas_terbatas" | "keras";

export type JenisMutasi =
  | "pembelian"
  | "retur_pembelian"
  | "penjualan"
  | "pesanan_online"
  | "opname";

export type StatusPO =
  | "draft"
  | "dikirim"
  | "diterima_sebagian"
  | "selesai"
  | "batal";

export type StatusVerifikasiResep =
  | "menunggu"
  | "disetujui"
  | "ditolak"
  | "disesuaikan";

export type StatusBayar = "belum_bayar" | "menunggu_konfirmasi" | "lunas";

export type StatusPesananOnline =
  | "menunggu_resep"
  | "menunggu_bayar"
  | "diproses"
  | "siap"
  | "dikirim"
  | "selesai"
  | "ditolak"
  | "batal";

export interface FefoAllocationItem {
  id_batch: number;
  no_batch: string;
  tgl_kedaluwarsa: Date;
  harga_beli: number;
  jumlah_diambil: number;
  saldo_setelah: number;
}
