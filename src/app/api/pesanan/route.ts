import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";
import { generateRefNumber } from "@/lib/format";
import { getWibTodayDate } from "@/lib/timezone";

const BIAYA_ANTAR_LOKAL = 10000;

function isTrustedResepUrl(url: string): boolean {
  return (
    url.startsWith("/api/uploads/resep/") ||
    url.startsWith("https://res.cloudinary.com/")
  );
}

export async function GET() {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  if (!user.id_pelanggan) {
    return NextResponse.json({ items: [] });
  }

  const orders = await prisma.pesananOnline.findMany({
    where: { id_pelanggan: user.id_pelanggan },
    include: {
      resep: {
        include: {
          apoteker: { select: { nama_pengguna: true } },
        },
      },
      detail: {
        include: {
          obat: {
            select: {
              id_obat: true,
              kode_obat: true,
              nama_obat: true,
              golongan: true,
              satuan: true,
              gambar_url: true,
            },
          },
          batch: {
            select: { no_batch: true, tgl_kedaluwarsa: true },
          },
        },
      },
    },
    orderBy: { tgl_pesanan: "desc" },
  });

  const serialized = orders.map((o) => ({
    ...o,
    biaya_pengantaran: Number(o.biaya_pengantaran),
    total_bayar: Number(o.total_bayar),
    detail: o.detail.map((d) => ({
      ...d,
      harga_satuan: Number(d.harga_satuan),
      subtotal: Number(d.subtotal),
    })),
  }));

  return NextResponse.json({ items: serialized });
}

interface OrderItemInput {
  id_obat: number;
  jumlah: number;
}

export async function POST(req: NextRequest) {
  const { user, error } = await requireApiRole(["pelanggan"]);
  if (error) return error;

  if (!user.id_pelanggan) {
    return NextResponse.json(
      { error: "Profil pelanggan belum terhubung. Silakan muat ulang halaman." },
      { status: 400 }
    );
  }

  try {
    const body = await req.json();
    const items: OrderItemInput[] = Array.isArray(body.items) ? body.items : [];
    const metodePengambilan: "ambil" | "antar" =
      body.metode_pengambilan === "antar" ? "antar" : "ambil";
    const alamatPengantaran =
      metodePengambilan === "antar" ? String(body.alamat_pengantaran ?? "").trim() : null;
    const telepon = String(body.telepon ?? "").trim();

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Keranjang pesanan masih kosong. Pilih minimal satu obat." },
        { status: 400 }
      );
    }

    if (metodePengambilan === "antar" && (!alamatPengantaran || alamatPengantaran.length < 8)) {
      return NextResponse.json(
        { error: "Isi alamat pengantaran dengan lengkap untuk layanan antar." },
        { status: 400 }
      );
    }

    const today = getWibTodayDate();

    const aggregated = new Map<number, number>();
    for (const item of items) {
      const idObat = Number(item.id_obat);
      const qty = Math.floor(Number(item.jumlah));
      if (!Number.isFinite(idObat) || !Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json({ error: "Jumlah obat harus lebih dari 0." }, { status: 400 });
      }
      aggregated.set(idObat, (aggregated.get(idObat) ?? 0) + qty);
    }

    const obatIds = Array.from(aggregated.keys());
    const obatRecords = await prisma.obat.findMany({
      where: { id_obat: { in: obatIds }, status_aktif: 1 },
      include: {
        batch_obat: {
          where: { stok_batch: { gt: 0 }, tgl_kedaluwarsa: { gt: today } },
        },
      },
    });

    const obatMap = new Map(obatRecords.map((o) => [o.id_obat, o]));
    let adaObatKeras = false;
    let subtotal = 0;

    const validatedDetails: Array<{
      id_obat: number;
      jumlah: number;
      harga_satuan: number;
      subtotal: number;
      status_item: string;
    }> = [];

    for (const [idObat, qty] of aggregated.entries()) {
      const obat = obatMap.get(idObat);
      if (!obat) {
        return NextResponse.json(
          { error: "Salah satu obat di keranjang tidak tersedia lagi." },
          { status: 400 }
        );
      }
      const stokAktif = obat.batch_obat.reduce((sum, b) => sum + b.stok_batch, 0);
      if (qty > stokAktif) {
        return NextResponse.json(
          {
            error: `Stok aktif ${obat.nama_obat} saat ini hanya ${stokAktif} ${obat.satuan}. Kurangi jumlah agar bisa dilanjutkan.`,
          },
          { status: 400 }
        );
      }
      if (obat.golongan === "keras") {
        adaObatKeras = true;
      }
      const harga = Number(obat.harga_jual);
      const lineTotal = harga * qty;
      subtotal += lineTotal;
      validatedDetails.push({
        id_obat: obat.id_obat,
        jumlah: qty,
        harga_satuan: harga,
        subtotal: lineTotal,
        status_item: "diterima",
      });
    }

    const resepInput = body.resep ?? null;
    if (adaObatKeras) {
      const fotoResepUrl = String(resepInput?.foto_resep ?? "").trim();
      if (
        !resepInput ||
        !fotoResepUrl ||
        !String(resepInput.nama_pasien ?? "").trim() ||
        !String(resepInput.nama_dokter ?? "").trim()
      ) {
        return NextResponse.json(
          {
            error:
              "Pesanan Anda berisi Obat Keras. Unggah foto resep dokter beserta nama pasien dan nama dokter terlebih dahulu.",
          },
          { status: 400 }
        );
      }
      if (!isTrustedResepUrl(fotoResepUrl)) {
        return NextResponse.json(
          { error: "Tautan foto resep tidak valid. Silakan unggah ulang foto resep." },
          { status: 400 }
        );
      }
    }

    const biayaPengantaran = metodePengambilan === "antar" ? BIAYA_ANTAR_LOKAL : 0;
    const totalBayar = subtotal + biayaPengantaran;

    const created = await prisma.$transaction(async (tx) => {
      if (telepon || alamatPengantaran) {
        await tx.pelanggan.update({
          where: { id_pelanggan: user.id_pelanggan! },
          data: {
            ...(telepon ? { telepon } : {}),
            ...(alamatPengantaran ? { alamat: alamatPengantaran } : {}),
          },
        });
      }

      let createdResepId: number | null = null;
      if (adaObatKeras && resepInput) {
        const resep = await tx.resep.create({
          data: {
            id_pelanggan: user.id_pelanggan!,
            nama_pasien: String(resepInput.nama_pasien).trim(),
            nama_dokter: String(resepInput.nama_dokter).trim(),
            tgl_resep: resepInput.tgl_resep ? new Date(resepInput.tgl_resep) : new Date(),
            foto_resep: String(resepInput.foto_resep).trim(),
            status_verifikasi: "menunggu",
          },
        });
        createdResepId = resep.id_resep;
      }

      const noPesanan = generateRefNumber("PSN");
      const pesanan = await tx.pesananOnline.create({
        data: {
          id_pelanggan: user.id_pelanggan!,
          id_resep: createdResepId,
          no_pesanan: noPesanan,
          tgl_pesanan: new Date(),
          metode_pengambilan: metodePengambilan,
          alamat_pengantaran: alamatPengantaran,
          biaya_pengantaran: biayaPengantaran,
          total_bayar: totalBayar,
          status_bayar: "belum_bayar",
          status_pesanan: adaObatKeras ? "menunggu_resep" : "menunggu_bayar",
          detail: {
            create: validatedDetails,
          },
        },
        include: {
          resep: true,
          detail: {
            include: {
              obat: {
                select: {
                  id_obat: true,
                  kode_obat: true,
                  nama_obat: true,
                  golongan: true,
                  satuan: true,
                  gambar_url: true,
                },
              },
            },
          },
        },
      });

      return pesanan;
    });

    return NextResponse.json(
      {
        pesanan: {
          ...created,
          biaya_pengantaran: Number(created.biaya_pengantaran),
          total_bayar: Number(created.total_bayar),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/pesanan error:", err);
    return NextResponse.json(
      { error: "Gagal membuat pesanan. Silakan periksa data lalu coba lagi." },
      { status: 500 }
    );
  }
}
