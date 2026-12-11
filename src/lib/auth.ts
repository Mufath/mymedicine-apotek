import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { prisma } from "@/lib/prisma";

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
export const isGoogleAuthEnabled = Boolean(googleClientId && googleClientSecret);

function normalizeOrigin(raw?: string): string | null {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

function isLocalUrl(url: string | null): boolean {
  if (!url) return false;
  return url.includes("localhost") || url.includes("127.0.0.1");
}

const isVercel = process.env.VERCEL === "1";
const envBetterAuthOrigin = normalizeOrigin(process.env.BETTER_AUTH_URL);
const envAppOrigin = normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);
const vercelProdOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
  : null;
const vercelBranchOrigin = process.env.VERCEL_BRANCH_URL
  ? `https://${process.env.VERCEL_BRANCH_URL.trim()}`
  : null;
const vercelPreviewOrigin = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL.trim()}`
  : null;

const resolvedBaseUrl =
  (envBetterAuthOrigin && !(isVercel && isLocalUrl(envBetterAuthOrigin))
    ? envBetterAuthOrigin
    : null) ||
  (envAppOrigin && !(isVercel && isLocalUrl(envAppOrigin)) ? envAppOrigin : null) ||
  vercelProdOrigin ||
  vercelPreviewOrigin ||
  "http://localhost:3000";

const trustedOrigins = Array.from(
  new Set(
    [
      ...(process.env.NODE_ENV !== "production" ? ["http://localhost:3000"] : []),
      envBetterAuthOrigin,
      envAppOrigin,
      vercelProdOrigin,
      vercelBranchOrigin,
      vercelPreviewOrigin,
    ].filter((origin): origin is string => Boolean(origin))
  )
);

export const auth = betterAuth({
  baseURL: resolvedBaseUrl,
  trustedOrigins,
  database: prismaAdapter(prisma, {
    provider: "mysql",
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  ...(googleClientId && googleClientSecret
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        },
      }
    : {}),
  user: {
    additionalFields: {
      peran: {
        type: "string",
        required: false,
        defaultValue: "pelanggan",
        input: false,
      },
      id_pelanggan: {
        type: "number",
        required: false,
        input: false,
      },
      id_pengguna: {
        type: "number",
        required: false,
        input: false,
      },
    },
  },
  plugins: [username(), nextCookies()],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // Otomatis buat atau tautkan baris di tabel `pelanggan` untuk user baru
          // yang mendaftar mandiri (email atau login Google OAuth).
          const existingStaff = await prisma.pengguna.findFirst({
            where: {
              OR: [
                { username: (user as { username?: string | null }).username ?? "" },
              ],
            },
          });

          if (existingStaff) return;

          const existingCustomer = await prisma.pelanggan.findUnique({
            where: { email: user.email },
          });

          const pelanggan =
            existingCustomer ??
            (await prisma.pelanggan.create({
              data: {
                nama_pelanggan: user.name || user.email.split("@")[0],
                telepon: "-",
                alamat: "-",
                email: user.email,
                password_hash: "BETTER_AUTH_MANAGED",
                tgl_daftar: new Date(),
              },
            }));

          await prisma.user.update({
            where: { id: user.id },
            data: {
              peran: "pelanggan",
              id_pelanggan: pelanggan.id_pelanggan,
            },
          });
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          // Tolak login jika akun pengguna internal berstatus nonaktif (status_aktif = 0)
          const authUser = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { id_pengguna: true },
          });

          if (authUser?.id_pengguna) {
            const staff = await prisma.pengguna.findUnique({
              where: { id_pengguna: authUser.id_pengguna },
              select: { status_aktif: true },
            });

            if (!staff || staff.status_aktif !== 1) {
              throw new Error("Akun tidak aktif. Hubungi Admin Gudang.");
            }
          }
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
