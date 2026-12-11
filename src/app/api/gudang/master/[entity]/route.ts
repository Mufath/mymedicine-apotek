import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "better-auth/crypto";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { requireApiRole } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const { error } = await requireApiRole(["admin_gudang", "pemilik"]);
  if (error) return error;

  const { entity } = await context.params;

  if (entity === "obat") {
    const [items, kategori] = await Promise.all([
      prisma.obat.findMany({
        include: { kategori: true },
        orderBy: [{ status_aktif: "desc" }, { nama_obat: "asc" }],
      }),
      prisma.kategoriObat.findMany({
        where: { status_aktif: 1 },
        orderBy: { nama_kategori: "asc" },
      }),
    ]);
    return NextResponse.json({
      items: items.map((o) => ({
        ...o,
        harga_beli: Number(o.harga_beli),
        harga_jual: Number(o.harga_jual),
      })),
      kategori,
    });
  }

  if (entity === "kategori") {
    const items = await prisma.kategoriObat.findMany({
      include: { _count: { select: { obat: true } } },
      orderBy: [{ status_aktif: "desc" }, { nama_kategori: "asc" }],
    });
    return NextResponse.json({ items });
  }

  if (entity === "supplier") {
    const items = await prisma.supplier.findMany({
      include: { _count: { select: { pesanan_pembelian: true } } },
      orderBy: [{ status_aktif: "desc" }, { nama_supplier: "asc" }],
    });
    return NextResponse.json({ items });
  }

  if (entity === "pengguna") {
    const items = await prisma.pengguna.findMany({
      select: {
        id_pengguna: true,
        nama_pengguna: true,
        username: true,
        peran: true,
        status_aktif: true,
      },
      orderBy: [{ status_aktif: "desc" }, { nama_pengguna: "asc" }],
    });
    return NextResponse.json({ items });
  }

  return NextResponse.json({ error: "Entitas master tidak dikenali." }, { status: 404 });
}

const ALL_STAFF_ROLES = new Set(["kasir", "apoteker", "admin_gudang", "pemilik"]);
const ALLOWED_GOLONGAN = new Set(["bebas", "bebas_terbatas", "keras"]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const { entity } = await context.params;
  const { user, error } = await requireApiRole(
    entity === "pengguna" ? ["admin_gudang", "pemilik"] : ["admin_gudang"]
  );
  if (error) return error;

  const body = await req.json();

  try {
    if (entity === "obat") {
      const hargaBeli = Number(body.harga_beli);
      const hargaJual = Number(body.harga_jual);
      const golongan = String(body.golongan ?? "bebas");
      if (!Number.isFinite(hargaBeli) || !Number.isFinite(hargaJual) || hargaBeli <= 0 || hargaJual <= 0) {
        return NextResponse.json({ error: "Harga beli dan harga jual harus lebih dari 0." }, { status: 400 });
      }
      if (!ALLOWED_GOLONGAN.has(golongan)) {
        return NextResponse.json({ error: "Golongan obat tidak valid." }, { status: 400 });
      }
      const created = await prisma.obat.create({
        data: {
          id_kategori: Number(body.id_kategori),
          kode_obat: String(body.kode_obat ?? "").trim().toUpperCase(),
          nama_obat: String(body.nama_obat ?? "").trim(),
          golongan,
          satuan: String(body.satuan ?? "Strip").trim(),
          harga_beli: hargaBeli,
          harga_jual: hargaJual,
          stok_minimum: Math.max(0, Math.floor(Number(body.stok_minimum ?? 10))),
          keluhan: body.keluhan ? String(body.keluhan) : "demam",
          gambar_url: body.gambar_url ? String(body.gambar_url) : "/images/paracetamol.jpg",
          kegunaan: body.kegunaan ? String(body.kegunaan).trim() : null,
          dosis_ringkas: body.dosis_ringkas ? String(body.dosis_ringkas).trim() : null,
          status_aktif: 1,
        },
      });
      return NextResponse.json({ item: created }, { status: 201 });
    }

    if (entity === "kategori") {
      const created = await prisma.kategoriObat.create({
        data: {
          nama_kategori: String(body.nama_kategori ?? "").trim(),
          keterangan: body.keterangan ? String(body.keterangan).trim() : null,
          status_aktif: 1,
        },
      });
      return NextResponse.json({ item: created }, { status: 201 });
    }

    if (entity === "supplier") {
      const created = await prisma.supplier.create({
        data: {
          nama_supplier: String(body.nama_supplier ?? "").trim(),
          alamat: String(body.alamat ?? "").trim(),
          telepon: String(body.telepon ?? "").trim(),
          email: body.email ? String(body.email).trim() : null,
          nama_kontak: body.nama_kontak ? String(body.nama_kontak).trim() : null,
          status_aktif: 1,
        },
      });
      return NextResponse.json({ item: created }, { status: 201 });
    }

    if (entity === "pengguna") {
      const nama = String(body.nama_pengguna ?? "").trim();
      const uname = String(body.username ?? "").trim().toLowerCase();
      const pass = String(body.password ?? "");
      const peran = String(body.peran ?? "kasir").trim();

      if (!nama || uname.length < 3 || pass.length < 6) {
        return NextResponse.json(
          { error: "Nama wajib diisi, username minimal 3 huruf, dan kata sandi minimal 6 karakter." },
          { status: 400 }
        );
      }

      if (!ALL_STAFF_ROLES.has(peran)) {
        return NextResponse.json({ error: "Peran pegawai tidak valid." }, { status: 400 });
      }

      if (user.peran === "admin_gudang" && peran === "pemilik") {
        return NextResponse.json(
          { error: "Hanya Pemilik Apotek yang dapat membuat akun Pemilik." },
          { status: 403 }
        );
      }

      const hash = await hashPassword(pass);
      const email = `${uname}@apotek-apsi.local`;

      const created = await prisma.$transaction(async (tx) => {
        const pengguna = await tx.pengguna.create({
          data: {
            nama_pengguna: nama,
            username: uname,
            password_hash: "BETTER_AUTH_MANAGED",
            peran,
            status_aktif: 1,
          },
          select: {
            id_pengguna: true,
            nama_pengguna: true,
            username: true,
            peran: true,
            status_aktif: true,
          },
        });

        const userId = crypto.randomUUID();
        await tx.user.create({
          data: {
            id: userId,
            name: nama,
            email,
            emailVerified: true,
            username: uname,
            displayUsername: uname,
            peran,
            id_pengguna: pengguna.id_pengguna,
          },
        });

        await tx.account.create({
          data: {
            id: crypto.randomUUID(),
            accountId: userId,
            providerId: "credential",
            userId,
            password: hash,
          },
        });

        return pengguna;
      });

      return NextResponse.json({ item: created }, { status: 201 });
    }

    return NextResponse.json({ error: "Entitas master tidak dikenali." }, { status: 404 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menambah data master. Periksa kode atau username yang mungkin sudah dipakai.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const { entity } = await context.params;
  const { user, error } = await requireApiRole(
    entity === "pengguna" ? ["admin_gudang", "pemilik"] : ["admin_gudang"]
  );
  if (error) return error;

  const body = await req.json();

  try {
    if (entity === "obat") {
      const id = Number(body.id_obat);
      if (!Number.isFinite(id)) {
        return NextResponse.json({ error: "ID obat tidak valid." }, { status: 400 });
      }
      if (body.golongan !== undefined && !ALLOWED_GOLONGAN.has(String(body.golongan))) {
        return NextResponse.json({ error: "Golongan obat tidak valid." }, { status: 400 });
      }
      if (body.harga_beli !== undefined) {
        const hb = Number(body.harga_beli);
        if (!Number.isFinite(hb) || hb <= 0) {
          return NextResponse.json({ error: "Harga beli harus lebih dari 0." }, { status: 400 });
        }
      }
      if (body.harga_jual !== undefined) {
        const hj = Number(body.harga_jual);
        if (!Number.isFinite(hj) || hj <= 0) {
          return NextResponse.json({ error: "Harga jual harus lebih dari 0." }, { status: 400 });
        }
      }
      if (body.stok_minimum !== undefined) {
        const sm = Number(body.stok_minimum);
        if (!Number.isFinite(sm) || sm < 0) {
          return NextResponse.json({ error: "Stok minimum tidak boleh negatif." }, { status: 400 });
        }
      }
      const updated = await prisma.obat.update({
        where: { id_obat: id },
        data: {
          ...(body.nama_obat !== undefined ? { nama_obat: String(body.nama_obat).trim() } : {}),
          ...(body.id_kategori !== undefined ? { id_kategori: Number(body.id_kategori) } : {}),
          ...(body.golongan !== undefined ? { golongan: String(body.golongan) } : {}),
          ...(body.satuan !== undefined ? { satuan: String(body.satuan).trim() } : {}),
          ...(body.harga_beli !== undefined ? { harga_beli: Number(body.harga_beli) } : {}),
          ...(body.harga_jual !== undefined ? { harga_jual: Number(body.harga_jual) } : {}),
          ...(body.stok_minimum !== undefined ? { stok_minimum: Math.floor(Number(body.stok_minimum)) } : {}),
          ...(body.keluhan !== undefined ? { keluhan: String(body.keluhan) } : {}),
          ...(body.kegunaan !== undefined ? { kegunaan: String(body.kegunaan).trim() } : {}),
          ...(body.dosis_ringkas !== undefined ? { dosis_ringkas: String(body.dosis_ringkas).trim() } : {}),
          ...(body.status_aktif !== undefined ? { status_aktif: Number(body.status_aktif) } : {}),
        },
      });
      return NextResponse.json({ item: updated });
    }

    if (entity === "kategori") {
      const id = Number(body.id_kategori);
      const updated = await prisma.kategoriObat.update({
        where: { id_kategori: id },
        data: {
          ...(body.nama_kategori !== undefined ? { nama_kategori: String(body.nama_kategori).trim() } : {}),
          ...(body.keterangan !== undefined ? { keterangan: String(body.keterangan).trim() } : {}),
          ...(body.status_aktif !== undefined ? { status_aktif: Number(body.status_aktif) } : {}),
        },
      });
      return NextResponse.json({ item: updated });
    }

    if (entity === "supplier") {
      const id = Number(body.id_supplier);
      const updated = await prisma.supplier.update({
        where: { id_supplier: id },
        data: {
          ...(body.nama_supplier !== undefined ? { nama_supplier: String(body.nama_supplier).trim() } : {}),
          ...(body.alamat !== undefined ? { alamat: String(body.alamat).trim() } : {}),
          ...(body.telepon !== undefined ? { telepon: String(body.telepon).trim() } : {}),
          ...(body.email !== undefined ? { email: String(body.email).trim() } : {}),
          ...(body.nama_kontak !== undefined ? { nama_kontak: String(body.nama_kontak).trim() } : {}),
          ...(body.status_aktif !== undefined ? { status_aktif: Number(body.status_aktif) } : {}),
        },
      });
      return NextResponse.json({ item: updated });
    }

    if (entity === "pengguna") {
      const id = Number(body.id_pengguna);
      if (!Number.isFinite(id)) {
        return NextResponse.json({ error: "ID pengguna tidak valid." }, { status: 400 });
      }

      const existing = await prisma.pengguna.findUnique({
        where: { id_pengguna: id },
        select: { id_pengguna: true, peran: true, status_aktif: true },
      });
      if (!existing) {
        return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
      }

      const nextPeran = body.peran !== undefined ? String(body.peran).trim() : undefined;
      if (nextPeran !== undefined && !ALL_STAFF_ROLES.has(nextPeran)) {
        return NextResponse.json({ error: "Peran pegawai tidak valid." }, { status: 400 });
      }

      const nextStatus =
        body.status_aktif !== undefined ? (Number(body.status_aktif) === 1 ? 1 : 0) : undefined;

      if (user.peran === "admin_gudang") {
        if (existing.peran === "pemilik" || nextPeran === "pemilik") {
          return NextResponse.json(
            { error: "Hanya Pemilik Apotek yang dapat mengubah data akun Pemilik." },
            { status: 403 }
          );
        }
        if (id === user.id_pengguna && (nextPeran !== undefined || nextStatus === 0)) {
          return NextResponse.json(
            { error: "Anda tidak dapat mengubah peran atau menonaktifkan akun sendiri." },
            { status: 403 }
          );
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const resPengguna = await tx.pengguna.update({
          where: { id_pengguna: id },
          data: {
            ...(body.nama_pengguna !== undefined
              ? { nama_pengguna: String(body.nama_pengguna).trim() }
              : {}),
            ...(nextPeran !== undefined ? { peran: nextPeran } : {}),
            ...(nextStatus !== undefined ? { status_aktif: nextStatus } : {}),
          },
          select: {
            id_pengguna: true,
            nama_pengguna: true,
            username: true,
            peran: true,
            status_aktif: true,
          },
        });

        if (body.nama_pengguna !== undefined || nextPeran !== undefined) {
          await tx.user.updateMany({
            where: { id_pengguna: id },
            data: {
              ...(body.nama_pengguna !== undefined
                ? { name: String(body.nama_pengguna).trim() }
                : {}),
              ...(nextPeran !== undefined ? { peran: nextPeran } : {}),
            },
          });
        }

        if (nextStatus === 0 || (nextPeran !== undefined && nextPeran !== existing.peran)) {
          await tx.session.deleteMany({
            where: { user: { id_pengguna: id } },
          });
        }

        return resPengguna;
      });

      return NextResponse.json({ item: updated });
    }

    return NextResponse.json({ error: "Entitas master tidak dikenali." }, { status: 404 });
  } catch (err) {
    console.error(`PATCH /api/gudang/master/${entity} error:`, err);
    return NextResponse.json({ error: "Gagal memperbarui data master." }, { status: 400 });
  }
}
