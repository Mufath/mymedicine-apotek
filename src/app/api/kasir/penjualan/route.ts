import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { allocateStockFefo } from "@/services/fefo.service";
import { generateRefNumber } from "@/lib/format";

export async function GET(req: NextRequest) {
  const { error } = await requireApiRole(["kasir", "pemilik", "apoteker"]);
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit") ?? 50), 100);
  const includePelanggan = searchParams.get("pelanggan") === "1";

  const [sales, pelangganList] = await Promise.all([
    prisma.penjualan.findMany({
      take: limit,
      include: {
        kasir: { select: { nama_pengguna: true } },
        pelanggan: { select: { id_pelanggan: true, nama_pelanggan: true, telepon: true } },
        resep: { select: { id_resep: true, nama_pasien: true, nama_dokter: true } },
        detail: {
          include: {
            obat: { select: { kode_obat: true, nama_obat: true, satuan: true, golongan: true } },
            batch: { select: { no_batch: true, tgl_kedaluwarsa: true } },
          },
        },
      },
      orderBy: { tgl_penjualan: "desc" },
    }),
    includePelanggan
      ? prisma.pelanggan.findMany({
          select: { id_pelanggan: true, nama_pelanggan: true, telepon: true, email: true },
          orderBy: { nama_pelanggan: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    items: sales.map((s) => ({
      ...s,
      total_bayar: Number(s.total_bayar),
      jumlah_bayar: Number(s.jumlah_bayar),
      kembalian: Math.max(0, Number(s.jumlah_bayar) - Number(s.total_bayar)),
      detail: s.detail.map((d) => ({
        ...d,
        harga_satuan: Number(d.harga_satuan),
        subtotal: Number(d.subtotal),
      })),
    })),
    ...(includePelanggan ? { pelanggan: pelangganList } : {}),
  });
}

interface PosItemInput {
  id_obat: number;
  jumlah: number;
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireApiRole(["kasir"]);
  if (error) return error;

  if (!user.id_pengguna) {
    return NextResponse.json({ error: "Akun kasir belum terhubung." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const items: PosItemInput[] = Array.isArray(body.items) ? body.items : [];
    const metodeBayar: "tunai" | "debit" | "qris" =
      body.metode_bayar === "debit" || body.metode_bayar === "qris"
        ? body.metode_bayar
        : "tunai";
    const idPelanggan = body.id_pelanggan ? Number(body.id_pelanggan) : null;
    const idResep = body.id_resep ? Number(body.id_resep) : null;

    if (items.length === 0) {
      return NextResponse.json({ error: "Keranjang transaksi masih kosong." }, { status: 400 });
    }

    const aggregated = new Map<number, number>();
    for (const item of items) {
      const idObat = Number(item.id_obat);
      const qty = Math.floor(Number(item.jumlah));
      if (!Number.isFinite(idObat) || !Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json({ error: "Jumlah obat harus lebih dari 0." }, { status: 400 });
      }
      aggregated.set(idObat, (aggregated.get(idObat) ?? 0) + qty);
    }

    const sortedItems = Array.from(aggregated.entries())
      .map(([id_obat, jumlah]) => ({ id_obat, jumlah }))
      .sort((a, b) => a.id_obat - b.id_obat);

    const obatIds = sortedItems.map((i) => i.id_obat);
    const obatRecords = await prisma.obat.findMany({
      where: { id_obat: { in: obatIds }, status_aktif: 1 },
    });
    const obatMap = new Map(obatRecords.map((o) => [o.id_obat, o]));

    let adaObatKeras = false;
    let totalBayar = 0;

    for (const item of sortedItems) {
      const obat = obatMap.get(item.id_obat);
      if (!obat) {
        return NextResponse.json({ error: "Salah satu obat tidak ditemukan." }, { status: 400 });
      }
      if (obat.golongan === "keras") adaObatKeras = true;
      totalBayar += Number(obat.harga_jual) * item.jumlah;
    }

    if (adaObatKeras && !idResep) {
      return NextResponse.json(
        {
          error:
            "Transaksi mengandung Obat Keras. Kirim resep fisik ke Apoteker dan tunggu persetujuan terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    const jumlahBayar =
      metodeBayar === "tunai" ? Number(body.jumlah_bayar ?? 0) : totalBayar;

    if (metodeBayar === "tunai" && (!Number.isFinite(jumlahBayar) || jumlahBayar < totalBayar)) {
      return NextResponse.json(
        { error: "Uang tunai yang diterima kurang dari total belanja." },
        { status: 400 }
      );
    }

    const noStruk = generateRefNumber("STR");
    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
      if (adaObatKeras && idResep) {
        const lockedResep = await tx.$queryRaw<
          Array<{ id_resep: number; status_verifikasi: string }>
        >`
          SELECT id_resep, status_verifikasi
          FROM resep
          WHERE id_resep = ${idResep}
          FOR UPDATE
        `;
        const resep = lockedResep[0];
        if (!resep || !["disetujui", "disesuaikan"].includes(resep.status_verifikasi)) {
          throw new Error(
            "Resep fisik belum disetujui oleh Apoteker. Tunggu status disetujui sebelum menyelesaikan transaksi."
          );
        }
        const [usedPos, usedOnline] = await Promise.all([
          tx.penjualan.count({ where: { id_resep: idResep } }),
          tx.pesananOnline.count({ where: { id_resep: idResep } }),
        ]);
        if (usedPos > 0 || usedOnline > 0) {
          throw new Error(
            "Resep ini sudah pernah digunakan pada transaksi sebelumnya. Buat verifikasi resep baru di Apoteker."
          );
        }
      }

      const penjualan = await tx.penjualan.create({
        data: {
          id_pengguna: user.id_pengguna!,
          id_pelanggan: idPelanggan,
          id_resep: idResep,
          no_struk: noStruk,
          tgl_penjualan: now,
          total_bayar: totalBayar,
          jumlah_bayar: jumlahBayar,
          metode_bayar: metodeBayar,
        },
      });

      for (const item of sortedItems) {
        const obat = obatMap.get(item.id_obat)!;
        const hargaSatuan = Number(obat.harga_jual);
        const allocations = await allocateStockFefo(tx, {
          id_obat: obat.id_obat,
          jumlah_diminta: item.jumlah,
          jenis_mutasi: "penjualan",
          no_referensi: noStruk,
          waktu_mutasi: now,
        });

        for (const alloc of allocations) {
          await tx.detailPenjualan.create({
            data: {
              id_penjualan: penjualan.id_penjualan,
              id_obat: obat.id_obat,
              id_batch: alloc.id_batch,
              jumlah: alloc.jumlah_diambil,
              harga_satuan: hargaSatuan,
              subtotal: hargaSatuan * alloc.jumlah_diambil,
            },
          });
        }
      }

      return tx.penjualan.findUnique({
        where: { id_penjualan: penjualan.id_penjualan },
        include: {
          kasir: { select: { nama_pengguna: true } },
          pelanggan: { select: { nama_pelanggan: true } },
          resep: { select: { nama_pasien: true, nama_dokter: true } },
          detail: {
            include: {
              obat: { select: { kode_obat: true, nama_obat: true, satuan: true, golongan: true } },
              batch: { select: { no_batch: true, tgl_kedaluwarsa: true } },
            },
          },
        },
      });
    });

    return NextResponse.json(
      {
        penjualan: created
          ? {
              ...created,
              total_bayar: Number(created.total_bayar),
              jumlah_bayar: Number(created.jumlah_bayar),
              kembalian: Math.max(0, Number(created.jumlah_bayar) - Number(created.total_bayar)),
              detail: created.detail.map((d) => ({
                ...d,
                harga_satuan: Number(d.harga_satuan),
                subtotal: Number(d.subtotal),
              })),
            }
          : null,
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memproses transaksi kasir.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
