import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { PeranPengguna } from "@/types/apotek";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  peran: PeranPengguna;
  id_pelanggan: number | null;
  id_pengguna: number | null;
}

export function getDefaultRouteByRole(peran: PeranPengguna | string): string {
  switch (peran) {
    case "kasir":
      return "/kasir";
    case "apoteker":
      return "/apoteker/verifikasi-resep";
    case "admin_gudang":
      return "/gudang/persediaan";
    case "pemilik":
      return "/laporan";
    case "pelanggan":
    default:
      return "/katalog";
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) return null;

  let peran = (session.user.peran ?? "pelanggan") as PeranPengguna;
  let name = session.user.name;

  if (session.user.id_pengguna) {
    const staff = await prisma.pengguna.findUnique({
      where: { id_pengguna: session.user.id_pengguna },
      select: { status_aktif: true, peran: true, nama_pengguna: true },
    });
    if (!staff || staff.status_aktif !== 1) {
      return null;
    }
    peran = staff.peran as PeranPengguna;
    name = staff.nama_pengguna;
  }

  return {
    id: session.user.id,
    name,
    email: session.user.email,
    peran,
    id_pelanggan: session.user.id_pelanggan ?? null,
    id_pengguna: session.user.id_pengguna ?? null,
  };
}

export async function requireRole(allowedRoles: PeranPengguna[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const isStaffOnly = !allowedRoles.includes("pelanggan");
    redirect(isStaffOnly ? "/pegawai/masuk" : "/login");
  }
  if (!allowedRoles.includes(user.peran)) {
    redirect(getDefaultRouteByRole(user.peran));
  }
  return user;
}

export async function requireApiRole(
  allowedRoles: PeranPengguna[]
): Promise<{ user: SessionUser; error: null } | { user: null; error: NextResponse }> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Sesi Anda belum aktif. Silakan masuk terlebih dahulu." },
        { status: 401 }
      ),
    };
  }
  if (!allowedRoles.includes(user.peran)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Akun Anda tidak memiliki hak akses untuk tindakan ini." },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}
