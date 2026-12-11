"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShoppingBag,
  Pill,
  ClipboardList,
  Clock,
  User,
  LogOut,
  LogIn,
  ShieldCheck,
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { signOut, useSession } from "@/lib/auth-client";
import { getDefaultRouteByRole } from "@/lib/rbac-client";

const NAV_LINKS = [
  { href: "/katalog", label: "Katalog", icon: Pill },
  { href: "/pesanan", label: "Pesanan Saya", icon: ClipboardList },
  { href: "/riwayat", label: "Riwayat", icon: Clock },
  { href: "/profil", label: "Profil", icon: User },
];

export function CustomerNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { totalItems, openDrawer } = useCart();
  const { data: session } = useSession();

  const user = session?.user as
    | { name?: string; email?: string; peran?: string }
    | undefined;
  const isStaff = Boolean(user?.peran && user.peran !== "pelanggan");

  const activeHref =
    NAV_LINKS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
      ?.href ?? null;

  // Desktop sliding pill indicator
  const desktopNavRef = useRef<HTMLElement>(null);
  const desktopLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [desktopPill, setDesktopPill] = useState({ left: 0, width: 0, visible: false });
  const [desktopAnimated, setDesktopAnimated] = useState(false);

  // Mobile bottom nav sliding indicator
  const mobileNavRef = useRef<HTMLElement>(null);
  const mobileLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [mobilePill, setMobilePill] = useState({ left: 0, width: 0, visible: false });
  const [mobileAnimated, setMobileAnimated] = useState(false);

  const measureIndicators = useCallback(() => {
    if (!activeHref) {
      setDesktopPill((p) => ({ ...p, visible: false }));
      setMobilePill((p) => ({ ...p, visible: false }));
      return;
    }
    const dEl = desktopLinkRefs.current[activeHref];
    if (dEl && dEl.offsetWidth > 0) {
      setDesktopPill({
        left: dEl.offsetLeft,
        width: dEl.offsetWidth,
        visible: true,
      });
    }
    const mEl = mobileLinkRefs.current[activeHref];
    if (mEl && mEl.offsetWidth > 0) {
      setMobilePill({
        left: mEl.offsetLeft,
        width: mEl.offsetWidth,
        visible: true,
      });
    }
  }, [activeHref]);

  useLayoutEffect(() => {
    measureIndicators();
    const raf = requestAnimationFrame(() => {
      setDesktopAnimated(true);
      setMobileAnimated(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [measureIndicators]);

  useEffect(() => {
    const onResize = () => measureIndicators();
    window.addEventListener("resize", onResize);
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => measureIndicators()) : null;
    if (ro && desktopNavRef.current) ro.observe(desktopNavRef.current);
    if (ro && mobileNavRef.current) ro.observe(mobileNavRef.current);
    return () => {
      window.removeEventListener("resize", onResize);
      ro?.disconnect();
    };
  }, [measureIndicators]);

  async function handleSignOut() {
    await signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#00874B] focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>

      <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6">
          {/* Brand Logo MyMedicine */}
          <Link
            href="/katalog"
            className="group flex min-w-0 items-center gap-2.5 rounded-xl py-0.5 transition-opacity hover:opacity-90"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#00874B] text-white shadow-xs transition-transform duration-200 group-hover:scale-105 sm:h-10 sm:w-10">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4z" fill="#FFFFFF" />
              </svg>
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block truncate text-base font-extrabold tracking-tight text-[#212121] sm:text-lg">
                MyMedicine
              </span>
              <span className="hidden text-xs font-medium text-[#525C6A] sm:block">
                Apotek resmi berlisensi
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Pills with Smooth Gliding Active Indicator */}
          <nav
            ref={desktopNavRef}
            aria-label="Navigasi utama"
            className="relative hidden items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F4F6F9] p-1 lg:flex"
          >
            {desktopPill.visible && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translate3d(${desktopPill.left}px, 0, 0)`,
                  width: `${desktopPill.width}px`,
                  transition: desktopAnimated
                    ? "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), width 340ms cubic-bezier(0.22, 1, 0.36, 1)"
                    : "none",
                }}
                className="pointer-events-none absolute bottom-1 left-0 top-1 rounded-full bg-white shadow-xs will-change-transform"
              />
            )}
            {NAV_LINKS.map((item) => {
              const active = activeHref === item.href;
              return (
                <Link
                  key={item.href}
                  ref={(el) => {
                    desktopLinkRefs.current[item.href] = el;
                  }}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative z-10 rounded-full px-4 py-2 text-sm font-bold transition-colors duration-200 ${
                    active ? "text-[#006B3B]" : "text-[#525C6A] hover:text-[#212121]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: Cart + Auth */}
          <div className="flex shrink-0 items-center gap-2">
            {isStaff && user?.peran && (
              <Link
                href={getDefaultRouteByRole(user.peran)}
                className="hidden items-center gap-1.5 rounded-xl border border-[#A7F3D0] bg-[#EBFBF3] px-3 py-2 text-xs font-bold text-[#006B3B] transition-colors hover:bg-[#D1FAE5] sm:inline-flex"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Ruang Kerja</span>
              </Link>
            )}

            <button
              type="button"
              onClick={openDrawer}
              className="btn-secondary-brand relative gap-2 rounded-xl px-3 py-2 text-sm sm:px-4"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span className="sr-only sm:not-sr-only">Keranjang</span>
              <span
                key={totalItems}
                className="animate-badge-pop tabular-nums flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#00874B] px-1.5 text-[11px] font-extrabold text-white"
              >
                {totalItems}
              </span>
            </button>

            {user ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Link
                  href="/profil"
                  className="hidden items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-bold text-[#212121] transition-colors hover:border-[#00874B] xl:inline-flex"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#00874B] text-[11px] font-extrabold text-white">
                    {(user.name ?? "P").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-[110px] truncate">{user.name}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#525C6A] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                  title="Keluar akun"
                  aria-label="Keluar akun"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="btn-secondary gap-1.5 rounded-xl px-3 py-2 text-sm sm:px-4"
              >
                <LogIn className="h-4 w-4 shrink-0 text-[#00874B]" />
                <span>Masuk</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Bottom Nav with Gliding Indicator */}
      <nav
        ref={mobileNavRef}
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#E5E7EB] bg-white/95 px-2 py-2 backdrop-blur-md lg:hidden"
      >
        {mobilePill.visible && (
          <span
            aria-hidden="true"
            style={{
              transform: `translate3d(${mobilePill.left}px, 0, 0)`,
              width: `${mobilePill.width}px`,
              transition: mobileAnimated
                ? "transform 340ms cubic-bezier(0.22, 1, 0.36, 1), width 340ms cubic-bezier(0.22, 1, 0.36, 1)"
                : "none",
            }}
            className="pointer-events-none absolute bottom-2 left-0 top-2 rounded-xl bg-[#EBFBF3] will-change-transform"
          />
        )}
        {NAV_LINKS.map((item) => {
          const Icon = item.icon;
          const active = activeHref === item.href;
          return (
            <Link
              key={item.href}
              ref={(el) => {
                mobileLinkRefs.current[item.href] = el;
              }}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative z-10 flex min-w-[72px] flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors duration-200 active:scale-95 ${
                active ? "text-[#006B3B]" : "text-[#525C6A] hover:text-[#212121]"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
