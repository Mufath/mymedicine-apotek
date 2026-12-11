import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import crypto from "node:crypto";

const prisma = new PrismaClient();

async function main() {
  console.log("Mulai seeding data MyMedicine (20 tabel PDM + Better Auth)...");

  // 1. Kategori Obat (5 kategori ramah keluhan)
  const kategoriData = [
    { nama_kategori: "Analgesik dan Antipiretik", keterangan: "Pereda demam, sakit kepala, dan nyeri otot" },
    { nama_kategori: "Antibiotik dan Infeksi", keterangan: "Obat infeksi bakteri yang memerlukan resep dokter" },
    { nama_kategori: "Vitamin dan Suplemen", keterangan: "Penunjang daya tahan tubuh dan pemulihan" },
    { nama_kategori: "Obat Pencernaan", keterangan: "Pereda maag, asam lambung, dan gangguan perut" },
    { nama_kategori: "Batuk, Flu, dan Alergi", keterangan: "Pereda batuk, pilek, dan bersin alergi" },
  ];

  const kategoriMap = {};
  for (const k of kategoriData) {
    const existing = await prisma.kategoriObat.findFirst({
      where: { nama_kategori: k.nama_kategori },
    });
    const row = existing ?? (await prisma.kategoriObat.create({ data: { ...k, status_aktif: 1 } }));
    kategoriMap[k.nama_kategori] = row.id_kategori;
  }

  // 2. 8 Obat Utama dengan Foto Asli, Kategori Keluhan OLLY, dan Ringkasan Dosis
  const obatData = [
    {
      kode_obat: "OBT-001",
      nama_obat: "Paracetamol 500 mg",
      kategori: "Analgesik dan Antipiretik",
      golongan: "bebas",
      satuan: "strip",
      harga_beli: 3500,
      harga_jual: 5000,
      stok_minimum: 50,
      keluhan: "demam",
      gambar_url: "/images/paracetamol.jpg",
      kegunaan: "Menurunkan demam dan meredakan sakit kepala, nyeri gigi, atau pegal ringan.",
      dosis_ringkas: "Dewasa: 1 sampai 2 kaplet setiap 4 sampai 6 jam sesudah makan (maksimal 8 kaplet sehari).",
    },
    {
      kode_obat: "OBT-002",
      nama_obat: "Amoxicillin 500 mg",
      kategori: "Antibiotik dan Infeksi",
      golongan: "keras",
      satuan: "strip",
      harga_beli: 8500,
      harga_jual: 12000,
      stok_minimum: 40,
      keluhan: "infeksi",
      gambar_url: "/images/amoxicillin.jpg",
      kegunaan: "Antibiotik untuk infeksi saluran napas, tenggorokan, atau telinga sesuai diagnosis dokter.",
      dosis_ringkas: "Umumnya 1 kapsul setiap 8 jam sesudah makan. Wajib dihabiskan sesuai resep dokter.",
    },
    {
      kode_obat: "OBT-003",
      nama_obat: "Vitamin C 500 mg",
      kategori: "Vitamin dan Suplemen",
      golongan: "bebas",
      satuan: "botol",
      harga_beli: 13000,
      harga_jual: 18500,
      stok_minimum: 25,
      keluhan: "vitamin",
      gambar_url: "/images/vitaminc.jpg",
      kegunaan: "Membantu menjaga daya tahan tubuh dan mempercepat pemulihan saat kurang fit.",
      dosis_ringkas: "Dewasa: 1 tablet sehari sesudah makan.",
    },
    {
      kode_obat: "OBT-004",
      nama_obat: "Ibuprofen 400 mg",
      kategori: "Analgesik dan Antipiretik",
      golongan: "bebas_terbatas",
      satuan: "strip",
      harga_beli: 6000,
      harga_jual: 9000,
      stok_minimum: 30,
      keluhan: "demam",
      gambar_url: "/images/ibuprofen.jpg",
      kegunaan: "Meredakan nyeri otot, nyeri sendi, nyeri haid, sakit gigi, dan peradangan ringan.",
      dosis_ringkas: "Dewasa: 1 kapsul 3 kali sehari sesudah makan untuk mencegah iritasi lambung.",
    },
    {
      kode_obat: "OBT-005",
      nama_obat: "Antasida DOEN",
      kategori: "Obat Pencernaan",
      golongan: "bebas",
      satuan: "strip",
      harga_beli: 3200,
      harga_jual: 5000,
      stok_minimum: 30,
      keluhan: "maag",
      gambar_url: "/images/antasida.jpg",
      kegunaan: "Menetralkan asam lambung berlebih, nyeri ulu hati, mual, dan perut kembung.",
      dosis_ringkas: "Dewasa: 1 sampai 2 tablet dikunyah 1 jam sebelum makan atau 2 jam sesudah makan.",
    },
    {
      kode_obat: "OBT-006",
      nama_obat: "Cetirizine 10 mg",
      kategori: "Batuk, Flu, dan Alergi",
      golongan: "bebas_terbatas",
      satuan: "strip",
      harga_beli: 5500,
      harga_jual: 8500,
      stok_minimum: 25,
      keluhan: "batuk",
      gambar_url: "/images/cetirizine.jpg",
      kegunaan: "Meredakan gejala alergi seperti bersin, hidung meler, mata berair, dan gatal kulit.",
      dosis_ringkas: "Dewasa: 1 tablet sehari, sebaiknya diminum malam hari karena dapat menyebabkan kantuk ringan.",
    },
    {
      kode_obat: "OBT-007",
      nama_obat: "Omeprazole 20 mg",
      kategori: "Obat Pencernaan",
      golongan: "keras",
      satuan: "botol",
      harga_beli: 10500,
      harga_jual: 15000,
      stok_minimum: 20,
      keluhan: "maag",
      gambar_url: "/images/omeprazole.jpg",
      kegunaan: "Mengurangi produksi asam lambung naik dan tukak lambung sesuai arahan dokter.",
      dosis_ringkas: "Umumnya 1 kapsul sehari 30 menit sebelum makan pagi sesuai resep dokter.",
    },
    {
      kode_obat: "OBT-008",
      nama_obat: "OBH Sirup 100 ml",
      kategori: "Batuk, Flu, dan Alergi",
      golongan: "bebas_terbatas",
      satuan: "botol",
      harga_beli: 9500,
      harga_jual: 14000,
      stok_minimum: 20,
      keluhan: "batuk",
      gambar_url: "/images/obh.jpg",
      kegunaan: "Membantu mengencerkan dahak dan melegakan tenggorokan saat batuk berdahak.",
      dosis_ringkas: "Dewasa: 15 ml (1 sendok makan) 3 kali sehari sesudah makan.",
    },
  ];

  const obatMap = {};
  for (const o of obatData) {
    const row = await prisma.obat.upsert({
      where: { kode_obat: o.kode_obat },
      update: {
        nama_obat: o.nama_obat,
        id_kategori: kategoriMap[o.kategori],
        golongan: o.golongan,
        satuan: o.satuan,
        harga_beli: o.harga_beli,
        harga_jual: o.harga_jual,
        stok_minimum: o.stok_minimum,
        keluhan: o.keluhan,
        gambar_url: o.gambar_url,
        kegunaan: o.kegunaan,
        dosis_ringkas: o.dosis_ringkas,
        status_aktif: 1,
      },
      create: {
        id_kategori: kategoriMap[o.kategori],
        kode_obat: o.kode_obat,
        nama_obat: o.nama_obat,
        golongan: o.golongan,
        satuan: o.satuan,
        harga_beli: o.harga_beli,
        harga_jual: o.harga_jual,
        stok_minimum: o.stok_minimum,
        keluhan: o.keluhan,
        gambar_url: o.gambar_url,
        kegunaan: o.kegunaan,
        dosis_ringkas: o.dosis_ringkas,
        status_aktif: 1,
      },
    });
    obatMap[o.kode_obat] = row.id_obat;
  }

  // 3. Batch Obat (FEFO multi-batch, expiring < 3 bulan, low stock, dan 1 batch kedaluwarsa karantina)
  const addMonths = (m) => {
    const d = new Date();
    d.setMonth(d.getMonth() + m);
    d.setHours(0, 0, 0, 0);
    return d;
  };

  const batchData = [
    { kode: "OBT-001", no_batch: "PCM-2601", exp: addMonths(2), harga_beli: 3400, stok: 18 }, // Hampir exp + di bawah min 50 (18+20=38 < 50)
    { kode: "OBT-001", no_batch: "PCM-2609", exp: addMonths(14), harga_beli: 3500, stok: 20 },
    { kode: "OBT-002", no_batch: "AMX-2601", exp: addMonths(7), harga_beli: 8400, stok: 24 },
    { kode: "OBT-002", no_batch: "AMX-2608", exp: addMonths(16), harga_beli: 8500, stok: 40 },
    { kode: "OBT-003", no_batch: "VITC-2602", exp: addMonths(12), harga_beli: 13000, stok: 86 },
    { kode: "OBT-004", no_batch: "IBU-2603", exp: addMonths(6), harga_beli: 6000, stok: 7 }, // Stok kritis (< min 30)
    { kode: "OBT-005", no_batch: "ANT-2501", exp: addMonths(-1), harga_beli: 3000, stok: 5 }, // Kedaluwarsa (wajib karantina, tidak terhitung stok aktif!)
    { kode: "OBT-005", no_batch: "ANT-2604", exp: addMonths(11), harga_beli: 3200, stok: 150 },
    { kode: "OBT-006", no_batch: "CTZ-2601", exp: addMonths(2), harga_beli: 5500, stok: 42 }, // Hampir exp < 3 bulan
    { kode: "OBT-007", no_batch: "OMP-2602", exp: addMonths(10), harga_beli: 10500, stok: 30 },
    { kode: "OBT-008", no_batch: "OBH-2603", exp: addMonths(9), harga_beli: 9500, stok: 55 },
  ];

  const batchMap = {};
  for (const b of batchData) {
    const id_obat = obatMap[b.kode];
    const row = await prisma.batchObat.upsert({
      where: { id_obat_no_batch: { id_obat, no_batch: b.no_batch } },
      update: {},
      create: {
        id_obat,
        no_batch: b.no_batch,
        tgl_kedaluwarsa: b.exp,
        harga_beli: b.harga_beli,
        stok_batch: b.stok,
      },
    });
    batchMap[b.no_batch] = row;
  }

  // 4. Supplier / PBF
  const suppliersData = [
    {
      nama_supplier: "PT Kimia Farma Trading & Distribution",
      alamat: "Jl. Veteran No. 9, Surabaya",
      telepon: "021-3841234",
      email: "order@kftd.co.id",
      nama_kontak: "Javier Fabian Yowita",
    },
    {
      nama_supplier: "PT Enseval Putera Megatrading",
      alamat: "Jl. Rungkut Industri III No. 18, Surabaya",
      telepon: "021-46822422",
      email: "sales@enseval.com",
      nama_kontak: "Muhammad Fathurrabbany Muhasiby",
    },
  ];

  const supplierList = [];
  for (const s of suppliersData) {
    const exists = await prisma.supplier.findFirst({ where: { nama_supplier: s.nama_supplier } });
    const row = exists ?? (await prisma.supplier.create({ data: { ...s, status_aktif: 1 } }));
    supplierList.push(row);
  }

  // 5. Pengguna Internal (4 peran) + Akun Better Auth
  const defaultPasswordHash = await hashPassword("apotek123");
  const staffAccounts = [
    { nama: "Muhammad Fathurrabbany Muhasiby (Admin Gudang)", username: "gudang", email: "gudang@apotek-apsi.local", peran: "admin_gudang" },
    { nama: "apt. Javier Fabian Yowita, S.Farm", username: "apoteker", email: "apoteker@apotek-apsi.local", peran: "apoteker" },
    { nama: "Muhammad Fathurrabbany Muhasiby (Kasir)", username: "kasir", email: "kasir@apotek-apsi.local", peran: "kasir" },
    { nama: "Javier Fabian Yowita (Pemilik Apotek)", username: "pemilik", email: "pemilik@apotek-apsi.local", peran: "pemilik" },
  ];

  const staffMap = {};
  for (const st of staffAccounts) {
    const pengguna = await prisma.pengguna.upsert({
      where: { username: st.username },
      update: { nama_pengguna: st.nama, status_aktif: 1 },
      create: {
        nama_pengguna: st.nama,
        username: st.username,
        password_hash: "BETTER_AUTH_MANAGED",
        peran: st.peran,
        status_aktif: 1,
      },
    });
    staffMap[st.username] = pengguna;

    const existingAuth = await prisma.user.findUnique({ where: { email: st.email } });
    if (existingAuth) {
      await prisma.user.update({
        where: { email: st.email },
        data: { name: st.nama },
      });
    } else {
      const userId = crypto.randomUUID();
      await prisma.user.create({
        data: {
          id: userId,
          name: st.nama,
          email: st.email,
          emailVerified: true,
          username: st.username,
          displayUsername: st.username,
          peran: st.peran,
          id_pengguna: pengguna.id_pengguna,
        },
      });
      await prisma.account.create({
        data: {
          id: crypto.randomUUID(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: defaultPasswordHash,
        },
      });
    }
  }

  // 6. Pelanggan Demo
  const custEmail = "pelanggan@apotek-apsi.local";
  const pelanggan = await prisma.pelanggan.upsert({
    where: { email: custEmail },
    update: { nama_pelanggan: "Muhammad Fathurrabbany Muhasiby", alamat: "Jl. Mulyorejo No. 10, Kec. Mulyorejo, Surabaya", telepon: "081234567890" },
    create: {
      nama_pelanggan: "Muhammad Fathurrabbany Muhasiby",
      telepon: "081234567890",
      alamat: "Jl. Mulyorejo No. 10, Kec. Mulyorejo, Surabaya",
      email: custEmail,
      password_hash: "BETTER_AUTH_MANAGED",
      tgl_daftar: new Date(),
    },
  });

  const existingCustAuth = await prisma.user.findUnique({ where: { email: custEmail } });
  if (existingCustAuth) {
    await prisma.user.update({
      where: { email: custEmail },
      data: { name: pelanggan.nama_pelanggan },
    });
  } else {
    const userId = crypto.randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        name: pelanggan.nama_pelanggan,
        email: custEmail,
        emailVerified: true,
        peran: "pelanggan",
        id_pelanggan: pelanggan.id_pelanggan,
      },
    });
    await prisma.account.create({
      data: {
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: defaultPasswordHash,
      },
    });
  }

  // 7. Sample Pesanan Online (agar demo langsung hidup di Pelanggan, Apoteker, dan Kasir)
  const samplePsn1 = await prisma.pesananOnline.findUnique({ where: { no_pesanan: "PSN-20261203-0012" } });
  if (!samplePsn1) {
    const resepApproved = await prisma.resep.create({
      data: {
        id_pelanggan: pelanggan.id_pelanggan,
        id_pengguna: staffMap.apoteker.id_pengguna,
        nama_pasien: "Muhammad Fathurrabbany Muhasiby",
        nama_dokter: "dr. Javier Fabian Yowita",
        tgl_resep: new Date(),
        foto_resep: "/images/resep-amoxicillin.jpg",
        status_verifikasi: "disetujui",
        tgl_verifikasi: new Date(),
        catatan_apoteker: "Dosis sesuai resep dokter, harap habiskan antibiotik.",
      },
    });

    await prisma.pesananOnline.create({
      data: {
        id_pelanggan: pelanggan.id_pelanggan,
        id_resep: resepApproved.id_resep,
        no_pesanan: "PSN-20261203-0012",
        tgl_pesanan: new Date(),
        metode_pengambilan: "antar",
        alamat_pengantaran: pelanggan.alamat,
        biaya_pengantaran: 10000,
        total_bayar: 50500,
        metode_pembayaran: "transfer_bca",
        status_bayar: "belum_bayar",
        status_pesanan: "menunggu_bayar",
        detail: {
          create: [
            { id_obat: obatMap["OBT-001"], jumlah: 2, harga_satuan: 5000, subtotal: 10000, status_item: "disetujui" },
            { id_obat: obatMap["OBT-002"], jumlah: 1, harga_satuan: 12000, subtotal: 12000, status_item: "disetujui" },
            { id_obat: obatMap["OBT-003"], jumlah: 1, harga_satuan: 18500, subtotal: 18500, status_item: "disetujui" },
          ],
        },
      },
    });
  } else if (samplePsn1.id_resep) {
    await prisma.resep.update({
      where: { id_resep: samplePsn1.id_resep },
      data: {
        nama_pasien: "Muhammad Fathurrabbany Muhasiby",
        nama_dokter: "dr. Javier Fabian Yowita",
        foto_resep: "/images/resep-amoxicillin.jpg",
      },
    });
  }

  // Pesanan menunggu verifikasi resep Apoteker (untuk demo layar Apoteker langsung ada antrean!)
  const samplePsn2 = await prisma.pesananOnline.findUnique({ where: { no_pesanan: "PSN-20261203-0015" } });
  if (!samplePsn2) {
    const resepPending = await prisma.resep.create({
      data: {
        id_pelanggan: pelanggan.id_pelanggan,
        nama_pasien: "Muhammad Fathurrabbany Muhasiby",
        nama_dokter: "dr. Javier Fabian Yowita",
        tgl_resep: new Date(),
        foto_resep: "/images/resep-omeprazole.jpg",
        status_verifikasi: "menunggu",
      },
    });

    await prisma.pesananOnline.create({
      data: {
        id_pelanggan: pelanggan.id_pelanggan,
        id_resep: resepPending.id_resep,
        no_pesanan: "PSN-20261203-0015",
        tgl_pesanan: new Date(),
        metode_pengambilan: "ambil",
        biaya_pengantaran: 0,
        total_bayar: 29000,
        status_bayar: "belum_bayar",
        status_pesanan: "menunggu_resep",
        detail: {
          create: [
            { id_obat: obatMap["OBT-002"], jumlah: 2, harga_satuan: 12000, subtotal: 24000, status_item: "diterima" },
            { id_obat: obatMap["OBT-001"], jumlah: 1, harga_satuan: 5000, subtotal: 5000, status_item: "diterima" },
          ],
        },
      },
    });
  } else if (samplePsn2.id_resep) {
    await prisma.resep.update({
      where: { id_resep: samplePsn2.id_resep },
      data: {
        nama_pasien: "Muhammad Fathurrabbany Muhasiby",
        nama_dokter: "dr. Javier Fabian Yowita",
        foto_resep: "/images/resep-omeprazole.jpg",
      },
    });
  }

  // Bersihkan sisa dummy resep lama jika masih ada
  await prisma.resep.updateMany({
    where: {
      OR: [
        { nama_pasien: { contains: "Nizam" } },
        { nama_dokter: { contains: "Andi Wijaya" } },
      ],
    },
    data: {
      nama_pasien: "Muhammad Fathurrabbany Muhasiby",
      nama_dokter: "dr. Javier Fabian Yowita",
      foto_resep: "/images/resep-omeprazole.jpg",
    },
  });

  // 8. Sample Penjualan Kasir historis (agar Laporan Penjualan Pemilik langsung punya grafik nyata)
  const existingPos = await prisma.penjualan.count();
  if (existingPos === 0) {
    const daysAgo = (n) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return d;
    };
    const posSamples = [
      { no: "STR-20261201-0001", day: 6, metode: "tunai", items: [["OBT-001", "PCM-2601", 3, 5000], ["OBT-003", "VITC-2602", 2, 18500]] },
      { no: "STR-20261202-0002", day: 5, metode: "qris", items: [["OBT-004", "IBU-2603", 2, 9000], ["OBT-008", "OBH-2603", 2, 14000]] },
      { no: "STR-20261204-0003", day: 3, metode: "debit", items: [["OBT-005", "ANT-2604", 4, 5000], ["OBT-006", "CTZ-2601", 3, 8500]] },
      { no: "STR-20261205-0004", day: 2, metode: "qris", items: [["OBT-003", "VITC-2602", 4, 18500], ["OBT-001", "PCM-2601", 5, 5000]] },
      { no: "STR-20261206-0005", day: 1, metode: "tunai", items: [["OBT-008", "OBH-2603", 3, 14000], ["OBT-005", "ANT-2604", 4, 5000]] },
    ];
    for (const s of posSamples) {
      const total = s.items.reduce((acc, [, , q, p]) => acc + q * p, 0);
      await prisma.penjualan.create({
        data: {
          id_pengguna: staffMap.kasir.id_pengguna,
          id_pelanggan: pelanggan.id_pelanggan,
          no_struk: s.no,
          tgl_penjualan: daysAgo(s.day),
          total_bayar: total,
          jumlah_bayar: total,
          metode_bayar: s.metode,
          detail: {
            create: s.items.map(([kode, nb, q, p]) => ({
              id_obat: obatMap[kode],
              id_batch: batchMap[nb].id_batch,
              jumlah: q,
              harga_satuan: p,
              subtotal: q * p,
            })),
          },
        },
      });
    }
  }

  // 9. Sample Surat Pesanan PO (agar Admin Gudang langsung bisa uji Penerimaan Parsial)
  const existingPo = await prisma.pesananPembelian.findUnique({ where: { no_po: "PO-202612-0014" } });
  if (!existingPo && supplierList[0]) {
    await prisma.pesananPembelian.create({
      data: {
        id_supplier: supplierList[0].id_supplier,
        id_pengguna: staffMap.gudang.id_pengguna,
        no_po: "PO-202612-0014",
        tgl_po: new Date(),
        status_po: "dikirim",
        catatan: "Mohon kirimkan batch dengan masa kedaluwarsa minimal 12 bulan ke depan.",
        detail: {
          create: [
            { id_obat: obatMap["OBT-001"], jumlah_pesan: 50, harga_beli: 3500 },
            { id_obat: obatMap["OBT-004"], jumlah_pesan: 30, harga_beli: 6000 },
          ],
        },
      },
    });
  }

  console.log("Seeding MyMedicine selesai! Password semua akun demo: apotek123");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
