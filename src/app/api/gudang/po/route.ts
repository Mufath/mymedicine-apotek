import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { generateRefNumber } from "@/lib/format";

export async function GET() {
  const { error } = await requireApiRole(["admin_gudang", "pemilik"]);
  if (error) return error;

  const [poList, suppliers, obatList, returList] = await Promise.all([
    prisma.pesananPembelian.findMany({
      include: {
        supplier: true,
        pengguna: { select: { nama_pengguna: true } },
        detail: {
          include: {
            obat: {
              select: {
                id_obat: true,
                kode_obat: true,
                nama_obat: true,
                satuan: true,
                harga_beli: true,
                harga_jual: true,
              },
            },
            detail_penerimaan: true,
          },
        },
        penerimaan: {
          include: {
            pengguna: { select: { nama_pengguna: true } },
            detail: {
              include: {
                batch: {
                  include: {
                    obat: { select: { nama_obat: true, satuan: true } },
                  },
                },
              },
            },
            retur: {
              include: {
                detail: {
                  include: {
                    batch: { include: { obat: { select: { nama_obat: true, satuan: true } } } },
                  },
                },
              },
            },
          },
          orderBy: { tgl_terima: "desc" },
        },
      },
      orderBy: [{ tgl_po: "desc" }, { id_po: "desc" }],
    }),
    prisma.supplier.findMany({
      where: { status_aktif: 1 },
      orderBy: { nama_supplier: "asc" },
    }),
    prisma.obat.findMany({
      where: { status_aktif: 1 },
      orderBy: { nama_obat: "asc" },
    }),
    prisma.returPembelian.findMany({
      include: {
        pengguna: { select: { nama_pengguna: true } },
        penerimaan: {
          include: {
            pesanan_pembelian: { include: { supplier: true } },
          },
        },
        detail: {
          include: {
            batch: { include: { obat: { select: { nama_obat: true, satuan: true } } } },
          },
        },
      },
      orderBy: { tgl_retur: "desc" },
    }),
  ]);

  return NextResponse.json({
    items: poList.map((po) => ({
      ...po,
      detail: po.detail.map((d) => {
        const sudahDiterima = d.detail_penerimaan.reduce((acc, p) => acc + p.jumlah_diterima, 0);
        return {
          ...d,
          harga_beli: Number(d.harga_beli),
          sudah_diterima: sudahDiterima,
          sisa_pesan: Math.max(0, d.jumlah_pesan - sudahDiterima),
          obat: {
            ...d.obat,
            harga_beli: Number(d.obat.harga_beli),
            harga_jual: Number(d.obat.harga_jual),
          },
        };
      }),
      penerimaan: po.penerimaan.map((pen) => ({
        ...pen,
        detail: pen.detail.map((dp) => ({
          ...dp,
          harga_beli: Number(dp.harga_beli),
          batch: {
            ...dp.batch,
            harga_beli: Number(dp.batch.harga_beli),
          },
        })),
      })),
    })),
    suppliers,
    obat: obatList.map((o) => ({
      ...o,
      harga_beli: Number(o.harga_beli),
      harga_jual: Number(o.harga_jual),
    })),
    retur: returList,
  });
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireApiRole(["admin_gudang"]);
  if (error) return error;

  if (!user.id_pengguna) {
    return NextResponse.json({ error: "Akun admin gudang belum terhubung." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const idSupplier = Number(body.id_supplier);
    const statusPo = body.status_po === "draft" ? "draft" : "dikirim";
    const catatan = body.catatan ? String(body.catatan).trim() : null;
    const items: Array<{ id_obat: number; jumlah_pesan: number; harga_beli: number }> =
      Array.isArray(body.items) ? body.items : [];

    if (!Number.isFinite(idSupplier) || idSupplier <= 0) {
      return NextResponse.json({ error: "Pilih supplier PBF terlebih dahulu." }, { status: 400 });
    }
    if (items.length === 0) {
      return NextResponse.json({ error: "Tambahkan minimal satu obat pada PO." }, { status: 400 });
    }

    const cleanItems = items.map((i) => ({
      id_obat: Number(i.id_obat),
      jumlah_pesan: Math.max(1, Math.floor(Number(i.jumlah_pesan))),
      harga_beli: Math.max(1, Number(i.harga_beli)),
    }));

    const po = await prisma.pesananPembelian.create({
      data: {
        id_supplier: idSupplier,
        id_pengguna: user.id_pengguna,
        no_po: generateRefNumber("PO"),
        tgl_po: new Date(),
        status_po: statusPo,
        catatan,
        detail: {
          create: cleanItems,
        },
      },
      include: { supplier: true, detail: { include: { obat: true } } },
    });

    return NextResponse.json({ po }, { status: 201 });
  } catch (err) {
    console.error("POST /api/gudang/po error:", err);
    return NextResponse.json({ error: "Gagal membuat Surat Pesanan (PO)." }, { status: 500 });
  }
}
