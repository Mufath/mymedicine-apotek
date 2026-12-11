import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { allocateStockFefo } from "@/services/fefo.service";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["kasir"]);
  if (error) return error;

  const { id } = await context.params;
  const idPesanan = Number(id);
  if (!Number.isFinite(idPesanan)) {
    return NextResponse.json({ error: "ID pesanan tidak valid." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const aksi = String(body.aksi ?? "");

    const pesanan = await prisma.pesananOnline.findUnique({
      where: { id_pesanan: idPesanan },
      include: { detail: true },
    });

    if (!pesanan) {
      return NextResponse.json({ error: "Pesanan online tidak ditemukan." }, { status: 404 });
    }

    if (aksi === "konfirmasi_bayar") {
      const now = new Date();
      const updated = await prisma.$transaction(async (tx) => {
        const lockedRows = await tx.$queryRaw<
          Array<{
            id_pesanan: number;
            no_pesanan: string;
            status_pesanan: string;
            status_bayar: string;
            metode_pembayaran: string | null;
          }>
        >`
          SELECT id_pesanan, no_pesanan, status_pesanan, status_bayar, metode_pembayaran
          FROM pesanan_online
          WHERE id_pesanan = ${idPesanan}
          FOR UPDATE
        `;

        const locked = lockedRows[0];
        if (!locked) {
          throw new Error("Pesanan online tidak ditemukan.");
        }
        if (locked.status_pesanan !== "menunggu_bayar") {
          throw new Error("Pesanan ini tidak sedang menunggu konfirmasi pembayaran.");
        }
        if (
          locked.status_bayar !== "menunggu_konfirmasi" &&
          locked.metode_pembayaran !== "tunai_ambil"
        ) {
          throw new Error(
            "Pelanggan belum mengunggah bukti pembayaran atau memilih bayar di apotek."
          );
        }

        const details = await tx.detailPesananOnline.findMany({
          where: { id_pesanan: idPesanan },
          orderBy: { id_obat: "asc" },
        });
        const activeItems = details
          .filter((d) => d.status_item !== "ditolak" && d.jumlah > 0)
          .sort((a, b) => a.id_obat - b.id_obat);

        if (activeItems.length === 0) {
          throw new Error("Tidak ada item aktif pada pesanan ini.");
        }

        for (const item of activeItems) {
          const allocations = await allocateStockFefo(tx, {
            id_obat: item.id_obat,
            jumlah_diminta: item.jumlah,
            jenis_mutasi: "pesanan_online",
            no_referensi: locked.no_pesanan,
            waktu_mutasi: now,
          });

          const harga = Number(item.harga_satuan);
          // Perbarui baris pertama dan pecah jika lintas batch FEFO agar HPP akurat
          const [first, ...rest] = allocations;
          await tx.detailPesananOnline.update({
            where: { id_detail_pesanan: item.id_detail_pesanan },
            data: {
              id_batch: first.id_batch,
              jumlah: first.jumlah_diambil,
              subtotal: harga * first.jumlah_diambil,
            },
          });

          for (const extra of rest) {
            await tx.detailPesananOnline.create({
              data: {
                id_pesanan: locked.id_pesanan,
                id_obat: item.id_obat,
                id_batch: extra.id_batch,
                jumlah: extra.jumlah_diambil,
                harga_satuan: harga,
                subtotal: harga * extra.jumlah_diambil,
                status_item: item.status_item,
              },
            });
          }
        }

        return tx.pesananOnline.update({
          where: { id_pesanan: idPesanan },
          data: {
            id_pengguna: user.id_pengguna,
            status_bayar: "lunas",
            status_pesanan: "diproses",
          },
        });
      });

      return NextResponse.json({ pesanan: updated });
    }

    if (aksi === "tandai_siap") {
      if (pesanan.metode_pengambilan !== "ambil") {
        return NextResponse.json(
          { error: "Status siap diambil hanya untuk pesanan metode ambil di apotek." },
          { status: 400 }
        );
      }
      const res = await prisma.pesananOnline.updateMany({
        where: { id_pesanan: idPesanan, status_pesanan: "diproses", metode_pengambilan: "ambil" },
        data: { status_pesanan: "siap", id_pengguna: user.id_pengguna },
      });
      if (res.count === 0) {
        return NextResponse.json({ error: "Pesanan harus berstatus diproses dulu." }, { status: 400 });
      }
      const updated = await prisma.pesananOnline.findUnique({ where: { id_pesanan: idPesanan } });
      return NextResponse.json({ pesanan: updated });
    }

    if (aksi === "tandai_dikirim") {
      if (pesanan.metode_pengambilan !== "antar") {
        return NextResponse.json(
          { error: "Status dikirim hanya untuk pesanan metode antar kurir." },
          { status: 400 }
        );
      }
      const res = await prisma.pesananOnline.updateMany({
        where: { id_pesanan: idPesanan, status_pesanan: "diproses", metode_pengambilan: "antar" },
        data: { status_pesanan: "dikirim", id_pengguna: user.id_pengguna },
      });
      if (res.count === 0) {
        return NextResponse.json({ error: "Pesanan harus berstatus diproses dulu." }, { status: 400 });
      }
      const updated = await prisma.pesananOnline.findUnique({ where: { id_pesanan: idPesanan } });
      return NextResponse.json({ pesanan: updated });
    }

    if (aksi === "tandai_selesai") {
      const res = await prisma.pesananOnline.updateMany({
        where: { id_pesanan: idPesanan, status_pesanan: { in: ["siap", "dikirim"] } },
        data: { status_pesanan: "selesai", id_pengguna: user.id_pengguna },
      });
      if (res.count === 0) {
        return NextResponse.json(
          { error: "Pesanan harus berstatus siap diambil atau sedang dikirim sebelum diselesaikan." },
          { status: 400 }
        );
      }
      const updated = await prisma.pesananOnline.findUnique({ where: { id_pesanan: idPesanan } });
      return NextResponse.json({ pesanan: updated });
    }

    if (aksi === "tolak_bukti") {
      const res = await prisma.pesananOnline.updateMany({
        where: { id_pesanan: idPesanan, status_bayar: "menunggu_konfirmasi" },
        data: { status_bayar: "belum_bayar", bukti_bayar: null },
      });
      if (res.count === 0) {
        return NextResponse.json({ error: "Tidak ada bukti bayar menunggu konfirmasi." }, { status: 400 });
      }
      const updated = await prisma.pesananOnline.findUnique({ where: { id_pesanan: idPesanan } });
      return NextResponse.json({ pesanan: updated });
    }

    if (aksi === "batal") {
      const res = await prisma.pesananOnline.updateMany({
        where: {
          id_pesanan: idPesanan,
          status_bayar: { not: "lunas" },
          status_pesanan: { in: ["menunggu_resep", "menunggu_bayar"] },
        },
        data: { status_pesanan: "batal", id_pengguna: user.id_pengguna },
      });
      if (res.count === 0) {
        return NextResponse.json(
          { error: "Pesanan yang sudah dibayar lunas atau sudah selesai/batal tidak dapat dibatalkan." },
          { status: 400 }
        );
      }
      const updated = await prisma.pesananOnline.findUnique({ where: { id_pesanan: idPesanan } });
      return NextResponse.json({ pesanan: updated });
    }

    return NextResponse.json({ error: "Aksi pesanan tidak dikenali." }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memperbarui status pesanan online.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
