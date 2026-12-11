export function getDefaultRouteByRole(peran?: string | null): string {
  switch (peran) {
    case "kasir":
      return "/kasir";
    case "apoteker":
      return "/apoteker/verifikasi-resep";
    case "admin_gudang":
      return "/gudang/persediaan";
    case "pemilik":
      return "/laporan";
    case "pelanggan":
    default:
      return "/katalog";
  }
}
