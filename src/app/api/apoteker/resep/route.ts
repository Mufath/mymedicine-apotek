import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { getWibTodayDate } from "@/lib/timezone";

export async function GET() {
  const { error } = await requireApiRole(["apoteker", "pemilik"]);
  if (error) return error;

  const today = getWibTodayDate();

  const resepList = await prisma.resep.findMany({
    include: {
      pelanggan: {
        select: { nama_pelanggan: true, telepon: true, email: true },
      },
      apoteker: { select: { nama_pengguna: true } },
      pesanan_online: {
        include: {
          detail: {
            include: {
              obat: {
                include: {
                  batch_obat: {
                    where: { stok_batch: { gt: 0 }, tgl_kedaluwarsa: { gt: today } },
                    orderBy: { tgl_kedaluwarsa: "asc" },
                  },
                },
              },
            },
          },
        },
      },
    },
    orderBy: [{ status_verifikasi: "desc" }, { id_resep: "desc" }],
  });

  const online = resepList
    .filter((r) => r.pesanan_online.length > 0)
    .map((r) => {
      const po = r.pesanan_online[0];
      return {
        id_resep: r.id_resep,
        nama_pasien: r.nama_pasien,
        nama_dokter: r.nama_dokter,
        tgl_resep: r.tgl_resep,
        foto_resep: r.foto_resep,
        status_verifikasi: r.status_verifikasi,
        tgl_verifikasi: r.tgl_verifikasi,
        catatan_apoteker: r.catatan_apoteker,
        apoteker: r.apoteker?.nama_pengguna ?? null,
        pelanggan: r.pelanggan,
        pesanan: {
          id_pesanan: po.id_pesanan,
          no_pesanan: po.no_pesanan,
          tgl_pesanan: po.tgl_pesanan,
          metode_pengambilan: po.metode_pengambilan,
          biaya_pengantaran: Number(po.biaya_pengantaran),
          total_bayar: Number(po.total_bayar),
          status_pesanan: po.status_pesanan,
          detail: po.detail.map((d) => {
            const stokAktif = d.obat.batch_obat.reduce((acc, b) => acc + b.stok_batch, 0);
            const edTerdekat = d.obat.batch_obat[0]?.tgl_kedaluwarsa ?? null;
            return {
              id_detail_pesanan: d.id_detail_pesanan,
              id_obat: d.id_obat,
              kode_obat: d.obat.kode_obat,
              nama_obat: d.obat.nama_obat,
              golongan: d.obat.golongan,
              satuan: d.obat.satuan,
              jumlah: d.jumlah,
              harga_satuan: Number(d.harga_satuan),
              subtotal: Number(d.subtotal),
              status_item: d.status_item,
              stok_aktif: stokAktif,
              ed_terdekat: edTerdekat,
            };
          }),
        },
      };
    });

  const kasir = resepList
    .filter((r) => r.pesanan_online.length === 0)
    .map((r) => ({
      id_resep: r.id_resep,
      nama_pasien: r.nama_pasien,
      nama_dokter: r.nama_dokter,
      tgl_resep: r.tgl_resep,
      foto_resep: r.foto_resep,
      status_verifikasi: r.status_verifikasi,
      tgl_verifikasi: r.tgl_verifikasi,
      catatan_apoteker: r.catatan_apoteker,
      apoteker: r.apoteker?.nama_pengguna ?? null,
      pelanggan: r.pelanggan,
    }));

  return NextResponse.json({ online, kasir });
}
