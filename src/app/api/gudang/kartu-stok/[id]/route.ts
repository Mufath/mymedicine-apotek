import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiRole(["admin_gudang", "apoteker", "pemilik"]);
  if (error) return error;

  const { id } = await context.params;
  const idObat = Number(id);
  if (!Number.isFinite(idObat)) {
    return NextResponse.json({ error: "ID obat tidak valid." }, { status: 400 });
  }

  const obat = await prisma.obat.findUnique({
    where: { id_obat: idObat },
    include: {
      kategori: true,
      batch_obat: {
        orderBy: { tgl_kedaluwarsa: "asc" },
      },
    },
  });

  if (!obat) {
    return NextResponse.json({ error: "Obat tidak ditemukan." }, { status: 404 });
  }

  const batchIds = obat.batch_obat.map((b) => b.id_batch);
  const mutasi = await prisma.mutasiStok.findMany({
    where: { id_batch: { in: batchIds } },
    include: {
      batch: { select: { no_batch: true, tgl_kedaluwarsa: true } },
    },
    orderBy: [{ tgl_mutasi: "desc" }, { id_mutasi: "desc" }],
    take: 100,
  });

  return NextResponse.json({
    obat: {
      ...obat,
      harga_beli: Number(obat.harga_beli),
      harga_jual: Number(obat.harga_jual),
      batch_obat: obat.batch_obat.map((b) => ({
        ...b,
        harga_beli: Number(b.harga_beli),
      })),
    },
    mutasi,
  });
}
