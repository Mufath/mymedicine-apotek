import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import { prisma } from "@/lib/prisma";

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
export const isGoogleAuthEnabled = Boolean(googleClientId && googleClientSecret);

const resolvedBaseUrl =
  process.env.BETTER_AUTH_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const auth = betterAuth({
  baseURL: resolvedBaseUrl,
  trustedOrigins: [
    ...(process.env.NODE_ENV !== "production" ? ["http://localhost:3000"] : []),
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ],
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
