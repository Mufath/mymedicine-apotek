import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { CartProvider } from "@/components/CartProvider";
import { AppChrome } from "@/components/AppChrome";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MyMedicine | Apotek Online & Layanan Obat Resmi",
  description:
    "MyMedicine adalah apotek online terpercaya. Pesan obat bebas, vitamin, dan tebus resep dokter yang diperiksa langsung oleh Apoteker berlisensi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakarta.variable}>
      <body className="min-h-screen bg-[#F4F6F9] text-[#212121] antialiased selection:bg-[#D1FAE5] selection:text-[#065F46]">
        <CartProvider>
          <AppChrome>{children}</AppChrome>
        </CartProvider>
      </body>
    </html>
  );
}
