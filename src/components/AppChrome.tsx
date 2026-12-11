"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Clock, PhoneCall, ShieldCheck } from "lucide-react";
import { CustomerNavbar } from "@/components/CustomerNavbar";

const CUSTOMER_PREFIXES = ["/katalog", "/pesanan", "/riwayat", "/profil", "/checkout"];

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showCustomerNav = CUSTOMER_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  return (
    <>
      {showCustomerNav && <CustomerNavbar />}
      {children}
      {showCustomerNav && (
        <footer className="border-t border-[#E5E7EB] bg-white pb-24 pt-8 lg:pb-8">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 text-xs text-[#525C6A] sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            <div>
              <p className="text-sm font-extrabold text-[#212121]">Apotek MyMedicine</p>
              <p className="mt-1.5 leading-relaxed">
                Layanan pemesanan obat bebas &amp; penebusan resep resmi yang diverifikasi langsung oleh Apoteker berizin.
              </p>
            </div>
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 font-bold text-[#212121]">
                <MapPin className="h-3.5 w-3.5 text-[#006B3B]" />
                <span>Lokasi &amp; Area Antar</span>
              </p>
              <p>Jl. Mulyorejo No. 10, Kec. Mulyorejo, Kota Surabaya</p>
              <p>Pengantaran kurir lokal area Surabaya (flat Rp10.000).</p>
            </div>
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 font-bold text-[#212121]">
                <Clock className="h-3.5 w-3.5 text-[#006B3B]" />
                <span>Jam Layanan &amp; Apoteker</span>
              </p>
              <p>Buka setiap hari: 07.00 – 22.00 WIB</p>
              <p className="flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#006B3B]" />
                <span>APJ: apt. Javier Fabian Yowita, S.Farm</span>
              </p>
            </div>
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 font-bold text-[#212121]">
                <PhoneCall className="h-3.5 w-3.5 text-[#006B3B]" />
                <span>Butuh Bantuan?</span>
              </p>
              <a
                href="https://wa.me/6281234567890"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary-brand inline-flex rounded-xl px-3.5 py-2 text-xs"
              >
                Hubungi WhatsApp Apotek
              </a>
              <div>
                <Link href="/pesanan" className="font-semibold text-[#006B3B] hover:underline">
                  Lacak Status Pesanan
                </Link>
              </div>
            </div>
          </div>
        </footer>
      )}
    </>
  );
}
