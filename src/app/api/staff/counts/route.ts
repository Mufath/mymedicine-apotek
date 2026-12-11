import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { getInventoryOverview } from "@/services/inventory.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await requireApiRole(["kasir", "apoteker", "admin_gudang", "pemilik"]);
  if (error) return error;

  const [
    activeSkus,
    pendingOnlineOrders,
    totalPosReceipts,
    pendingPrescriptions,
    openPurchaseOrders,
    totalOpnames,
    inventoryOverview,
  ] = await Promise.all([
    prisma.obat.count({ where: { status_aktif: 1 } }),
    prisma.pesananOnline.count({
      where: {
        status_pesanan: { in: ["menunggu_bayar", "diproses", "siap", "dikirim"] },
      },
    }),
    prisma.penjualan.count(),
    prisma.resep.count({ where: { status_verifikasi: "menunggu" } }),
    prisma.pesananPembelian.count({
      where: { status_po: { in: ["draft", "dikirim", "diterima_sebagian"] } },
    }),
    prisma.stokOpname.count(),
    getInventoryOverview(),
  ]);

  const inventoryAlerts =
    inventoryOverview.ringkasan.jumlah_stok_min +
    inventoryOverview.ringkasan.jumlah_hampir_exp +
    inventoryOverview.ringkasan.jumlah_karantina;

  const counts: Record<string, number> = {
    "/kasir": activeSkus,
    "/kasir/pesanan-online": pendingOnlineOrders,
    "/kasir/riwayat": totalPosReceipts,
    "/apoteker/verifikasi-resep": pendingPrescriptions,
    "/gudang/persediaan": inventoryAlerts > 0 ? inventoryAlerts : inventoryOverview.ringkasan.total_sku,
    "/gudang/po": openPurchaseOrders,
    "/gudang/opname": totalOpnames,
    "/gudang/master": activeSkus,
  };

  const urgent: Record<string, boolean> = {
    "/kasir/pesanan-online": pendingOnlineOrders > 0,
    "/apoteker/verifikasi-resep": pendingPrescriptions > 0,
    "/gudang/persediaan": inventoryAlerts > 0,
    "/gudang/po": openPurchaseOrders > 0,
  };

  return NextResponse.json({ counts, urgent });
}
