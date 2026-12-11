import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiRole(["admin_gudang"]);
  if (error) return error;

  const { id } = await context.params;
  const idPo = Number(id);
  if (!Number.isFinite(idPo)) {
    return NextResponse.json({ error: "ID PO tidak valid." }, { status: 400 });
  }

  const body = await req.json();
  const status = String(body.status_po ?? "");
  if (!["draft", "dikirim", "batal"].includes(status)) {
    return NextResponse.json({ error: "Status PO tidak valid." }, { status: 400 });
  }

  const po = await prisma.pesananPembelian.findUnique({
    where: { id_po: idPo },
    include: { penerimaan: true },
  });

  if (!po) {
    return NextResponse.json({ error: "PO tidak ditemukan." }, { status: 404 });
  }

  if (["selesai", "batal"].includes(po.status_po)) {
    return NextResponse.json(
      { error: "PO yang sudah selesai atau dibatalkan tidak dapat diubah statusnya." },
      { status: 400 }
    );
  }

  if (status === "batal" && po.penerimaan.length > 0) {
    return NextResponse.json(
      { error: "PO yang sudah memiliki penerimaan barang tidak dapat dibatalkan." },
      { status: 400 }
    );
  }

  const updated = await prisma.pesananPembelian.update({
    where: { id_po: idPo },
    data: { status_po: status },
  });

  return NextResponse.json({ po: updated });
}
