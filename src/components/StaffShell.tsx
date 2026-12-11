"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ScanBarcode,
  ShoppingBag,
  ReceiptText,
  FileCheck2,
  Package,
  Truck,
  ClipboardCheck,
  Database,
  BarChart3,
  LogOut,
  ExternalLink,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";

interface StaffShellProps {
  role: "kasir" | "apoteker" | "admin_gudang" | "pemilik";
  userName: string;
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

const ROLE_META = {
  kasir: {
    label: "Kasir Apotek",
    badgeBg: "bg-[#EBFBF3] text-[#006B3B]",
    nav: [
      { href: "/kasir", label: "Kasir Langsung", icon: ScanBarcode },
      { href: "/kasir/pesanan-online", label: "Pesanan Online", icon: ShoppingBag },
      { href: "/kasir/riwayat", label: "Riwayat Struk", icon: ReceiptText },
    ],
  },
  apoteker: {
    label: "Apoteker Penanggung Jawab",
    badgeBg: "bg-[#FEF3C7] text-[#92400E]",
    nav: [
      { href: "/apoteker/verifikasi-resep", label: "Verifikasi Resep", icon: FileCheck2 },
      { href: "/gudang/persediaan", label: "Pantau Stok Obat", icon: Package },
    ],
  },
  admin_gudang: {
    label: "Admin Gudang",
    badgeBg: "bg-[#FFEDD5] text-[#9A3412]",
    nav: [
      { href: "/gudang/persediaan", label: "Persediaan Stok", icon: Package },
      { href: "/gudang/po", label: "Pengadaan & Retur", icon: Truck },
      { href: "/gudang/opname", label: "Cek Stok Fisik", icon: ClipboardCheck },
      { href: "/gudang/master", label: "Master Data", icon: Database },
      { href: "/laporan", label: "Laporan Bisnis", icon: BarChart3 },
    ],
  },
  pemilik: {
    label: "Pemilik Apotek",
    badgeBg: "bg-[#DBEAFE] text-[#1E40AF]",
    nav: [
      { href: "/laporan", label: "Laporan Bisnis", icon: BarChart3 },
      { href: "/gudang/persediaan", label: "Pantau Stok", icon: Package },
      { href: "/kasir/pesanan-online", label: "Pesanan Online", icon: ShoppingBag },
      { href: "/kasir/riwayat", label: "Riwayat Struk", icon: ReceiptText },
      { href: "/apoteker/verifikasi-resep", label: "Cek Resep", icon: FileCheck2 },
      { href: "/gudang/po", label: "Pengadaan & Retur", icon: Truck },
      { href: "/gudang/opname", label: "Riwayat Opname", icon: ClipboardCheck },
    ],
  },
};

// Simpan posisi indikator terakhir lintas perpindahan halaman pegawai agar selalu meluncur mulus
let lastSidebarRect: { role: string; top: number; height: number } | null = null;
let lastMobileRect: { role: string; left: number; width: number } | null = null;

export function StaffShell({
  role,
  userName,
  title,
  subtitle,
  headerRight,
  children,
}: StaffShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const meta = ROLE_META[role];

  const activeHref =
    meta.nav.find(
      (item) =>
        pathname === item.href || (item.href !== "/kasir" && pathname.startsWith(`${item.href}/`))
    )?.href ?? null;

  const sideRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const mobRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  const [sidePill, setSidePill] = useState<{ top: number; height: number; visible: boolean }>(() =>
    lastSidebarRect && lastSidebarRect.role === role
      ? { top: lastSidebarRect.top, height: lastSidebarRect.height, visible: true }
      : { top: 0, height: 0, visible: false }
  );
  const [mobPill, setMobPill] = useState<{ left: number; width: number; visible: boolean }>(() =>
    lastMobileRect && lastMobileRect.role === role
      ? { left: lastMobileRect.left, width: lastMobileRect.width, visible: true }
      : { left: 0, width: 0, visible: false }
  );
  const [animatePill, setAnimatePill] = useState(Boolean(lastSidebarRect?.role === role));
  const [navCounts, setNavCounts] = useState<Record<string, number>>({});
  const [navUrgent, setNavUrgent] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadCounts() {
      try {
        const res = await fetch("/api/staff/counts", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          counts?: Record<string, number>;
          urgent?: Record<string, boolean>;
        };
        if (!mounted) return;
        if (data.counts) setNavCounts(data.counts);
        if (data.urgent) setNavUrgent(data.urgent);
      } catch {
        // Abaikan error polling background agar sidebar tetap responsif
      }
    }

    loadCounts();
    const timer = window.setInterval(loadCounts, 30000);
    return () => {
      mounted = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [pathname]);

  const measure = useCallback(() => {
    if (!activeHref) return;
    const sEl = sideRefs.current[activeHref];
    if (sEl && sEl.offsetHeight > 0) {
      const next = { top: sEl.offsetTop, height: sEl.offsetHeight };
      lastSidebarRect = { role, ...next };
      setSidePill({ ...next, visible: true });
    }
    const mEl = mobRefs.current[activeHref];
    if (mEl && mEl.offsetWidth > 0) {
      const next = { left: mEl.offsetLeft, width: mEl.offsetWidth };
      lastMobileRect = { role, ...next };
      setMobPill({ ...next, visible: true });
    }
  }, [activeHref, role]);

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(() => {
      setAnimatePill(true);
      measure();
    });
    return () => cancelAnimationFrame(raf);
  }, [measure]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  async function handleLogout() {
    lastSidebarRect = null;
    lastMobileRect = null;
    await signOut();
    router.push("/pegawai/masuk");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#0F172A]">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        {/* Deep Apothecary Teal Sidebar (Bab 8 Tabel 8.3) - Sticky & viewport-height */}
        <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between overflow-y-auto bg-[#134E4A] px-4 py-5 text-white lg:flex">
          <div>
            {/* Brand */}
            <div className="mb-6 flex items-center gap-3 px-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0F766E] shadow-xs">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z" fill="currentColor" />
                </svg>
              </span>
              <div>
                <p className="text-base font-extrabold leading-tight text-white">MyMedicine</p>
                <p className="text-xs font-medium text-[#CCFBF1]">Ruang Kerja Internal</p>
              </div>
            </div>

            {/* Active Staff Card */}
            <div className="mb-5 rounded-2xl border border-white/15 bg-white/10 p-3.5">
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badgeBg}`}>
                {meta.label}
              </span>
              <p className="mt-2 truncate text-sm font-extrabold text-white">{userName}</p>
            </div>

            {/* Navigation with Gliding Vertical Highlight */}
            <nav aria-label="Navigasi pegawai" className="relative space-y-1">
              {sidePill.visible && (
                <span
                  aria-hidden="true"
                  style={{
                    transform: `translate3d(0, ${sidePill.top}px, 0)`,
                    height: `${sidePill.height}px`,
                    transition: animatePill
                      ? "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), height 340ms cubic-bezier(0.22, 1, 0.36, 1)"
                      : "none",
                  }}
                  className="pointer-events-none absolute inset-x-0 top-0 rounded-xl bg-white/15 will-change-transform"
                >
                  <span className="absolute bottom-2 left-0 top-2 w-1 rounded-r-full bg-[#5EEAD4]" />
                </span>
              )}
              {meta.nav.map((item) => {
                const Icon = item.icon;
                const active = activeHref === item.href;
                return (
                  <Link
                    key={item.href}
                    ref={(el) => {
                      sideRefs.current[item.href] = el;
                    }}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative z-10 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors duration-200 ${
                      active ? "text-white" : "text-[#CCFBF1]/80 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                    {typeof navCounts[item.href] === "number" && (
                      <span
                        className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                          navUrgent[item.href] && navCounts[item.href] > 0
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : active
                              ? "bg-white/25 text-white"
                              : "bg-white/10 text-[#CCFBF1]"
                        }`}
                      >
                        {navCounts[item.href] > 99 ? "99+" : navCounts[item.href]}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-1.5 border-t border-white/15 pt-4">
            <Link
              href="/katalog"
              className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#CCFBF1] transition-colors hover:bg-white/10 hover:text-white"
            >
              <span>Lihat Etalase Pelanggan</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#FECACA] transition-colors hover:bg-[#991B1B]/40 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar Akun Pegawai</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col pb-24 lg:pb-0">
          <header className="no-print sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 px-4 py-4 backdrop-blur-md sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="mb-1 flex items-center gap-2 lg:hidden">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.badgeBg}`}>
                    {meta.label}
                  </span>
                  <span className="text-xs font-semibold text-[#525C6A]">{userName}</span>
                </div>
                <h1 className="text-xl font-extrabold tracking-tight text-[#212121] sm:text-2xl">
                  {title}
                </h1>
                {subtitle && <p className="mt-0.5 text-sm text-[#525C6A]">{subtitle}</p>}
              </div>
              <div className="flex items-center gap-2.5">
                {headerRight}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] lg:hidden"
                  aria-label="Keluar"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-8">{children}</main>
        </div>
      </div>

      {/* Mobile Bottom Nav for Staff with Gliding Indicator */}
      <nav
        aria-label="Navigasi bawah pegawai"
        className="no-print fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#E5E7EB] bg-white/95 px-2 py-2 backdrop-blur-md lg:hidden"
      >
        {mobPill.visible && (
          <span
            aria-hidden="true"
            style={{
              transform: `translate3d(${mobPill.left}px, 0, 0)`,
              width: `${mobPill.width}px`,
              transition: animatePill
                ? "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), width 340ms cubic-bezier(0.22, 1, 0.36, 1)"
                : "none",
            }}
            className="pointer-events-none absolute bottom-2 left-0 top-2 rounded-xl bg-[#EBFBF3] will-change-transform"
          />
        )}
        {meta.nav.map((item) => {
          const Icon = item.icon;
          const active = activeHref === item.href;
          return (
            <Link
              key={item.href}
              ref={(el) => {
                mobRefs.current[item.href] = el;
              }}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative z-10 flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors duration-200 active:scale-95 ${
                active ? "text-[#006B3B]" : "text-[#525C6A]"
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {typeof navCounts[item.href] === "number" && navCounts[item.href] > 0 && (
                  <span
                    className={`absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full px-1 text-center text-[10px] font-extrabold leading-4 tabular-nums ${
                      navUrgent[item.href]
                        ? "bg-[#F59E0B] text-[#0F172A]"
                        : "bg-[#134E4A] text-white"
                    }`}
                  >
                    {navCounts[item.href] > 99 ? "99+" : navCounts[item.href]}
                  </span>
                )}
              </span>
              <span className="max-w-[82px] truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
