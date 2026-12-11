"use client";

import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { X, ShoppingBag, Plus, Minus, Trash2, ArrowRight, RotateCcw, ShieldAlert } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import { BpomBadge } from "@/components/BpomBadge";

export interface CartItem {
  id_obat: number;
  kode_obat: string;
  nama_obat: string;
  golongan: string;
  satuan: string;
  harga_jual: number;
  stok_aktif: number;
  gambar_url: string;
  jumlah: number;
}

interface ToastState {
  message: string;
  undo?: () => void;
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  hasObatKeras: boolean;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<CartItem, "jumlah">, qty?: number) => void;
  updateQty: (idObat: number, qty: number) => void;
  removeItem: (idObat: number) => void;
  clearCart: () => void;
  showToast: (message: string, undo?: () => void) => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "mymedicine_cart_v1";
const LEGACY_STORAGE_KEY = "apotek_sehat_cart_v4";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // Abaikan jika penyimpanan lokal tidak dapat dibaca
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Abaikan error kuota
    }
  }, [items, hydrated]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Tutup drawer dengan tombol Escape
  useEffect(() => {
    if (!isDrawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setIsDrawerOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDrawerOpen]);

  const showToast = useCallback((message: string, undo?: () => void) => {
    setToast({ message, undo });
  }, []);

  const addItem = useCallback(
    (item: Omit<CartItem, "jumlah">, qty = 1) => {
      setItems((prev) => {
        const existing = prev.find((p) => p.id_obat === item.id_obat);
        if (existing) {
          const nextQty = Math.min(item.stok_aktif, existing.jumlah + qty);
          return prev.map((p) =>
            p.id_obat === item.id_obat ? { ...p, ...item, jumlah: nextQty } : p
          );
        }
        return [...prev, { ...item, jumlah: Math.min(item.stok_aktif, qty) }];
      });
      showToast(`${item.nama_obat} masuk ke keranjang.`);
    },
    [showToast]
  );

  const updateQty = useCallback((idObat: number, qty: number) => {
    setItems((prev) => {
      if (qty <= 0) {
        return prev.filter((p) => p.id_obat !== idObat);
      }
      return prev.map((p) =>
        p.id_obat === idObat ? { ...p, jumlah: Math.min(p.stok_aktif, qty) } : p
      );
    });
  }, []);

  const removeItem = useCallback(
    (idObat: number) => {
      setItems((prev) => {
        const removed = prev.find((p) => p.id_obat === idObat);
        if (removed) {
          showToast(`${removed.nama_obat} dihapus dari keranjang.`, () => {
            setItems((cur) => {
              if (cur.some((c) => c.id_obat === removed.id_obat)) return cur;
              return [...cur, removed];
            });
          });
        }
        return prev.filter((p) => p.id_obat !== idObat);
      });
    },
    [showToast]
  );

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const totalItems = items.reduce((acc, i) => acc + i.jumlah, 0);
    const subtotal = items.reduce((acc, i) => acc + i.harga_jual * i.jumlah, 0);
    const hasObatKeras = items.some((i) => i.golongan === "keras");
    return {
      items,
      totalItems,
      subtotal,
      hasObatKeras,
      isDrawerOpen,
      openDrawer: () => setIsDrawerOpen(true),
      closeDrawer: () => setIsDrawerOpen(false),
      addItem,
      updateQty,
      removeItem,
      clearCart,
      showToast,
    };
  }, [items, isDrawerOpen, addItem, updateQty, removeItem, clearCart, showToast]);

  return (
    <CartContext.Provider value={value}>
      {children}

      {/* Slide-over Keranjang Drawer */}
      {isDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-keranjang"
          className="animate-backdrop-in fixed inset-0 z-50 flex justify-end bg-[#111827]/45 backdrop-blur-[2px]"
          onClick={() => setIsDrawerOpen(false)}
        >
          <div
            className="animate-drawer-right flex h-full w-full max-w-md flex-col bg-[#F4F6F9] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EBFBF3] text-[#00874B]">
                  <ShoppingBag className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="judul-keranjang" className="text-base font-extrabold text-[#212121]">
                    Keranjang Belanja
                  </h2>
                  <p className="text-xs text-[#525C6A]">
                    {value.totalItems} item siap dipesan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#525C6A] transition-colors hover:bg-[#F4F6F9] hover:text-[#212121]"
                aria-label="Tutup keranjang"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EBFBF3] text-[#00874B]">
                    <ShoppingBag className="h-8 w-8" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#212121]">Keranjang masih kosong</h3>
                  <p className="mt-1.5 text-sm text-[#525C6A]">
                    Pilih obat atau vitamin sesuai kebutuhan Anda dari katalog MyMedicine.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    className="btn-primary mt-5 rounded-xl px-6 py-3 text-sm"
                  >
                    Lihat Katalog Obat
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {value.hasObatKeras && (
                    <div className="flex items-start gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <p className="leading-relaxed">
                        Keranjang berisi <strong>Obat Resep</strong>. Di langkah berikutnya Anda cukup mengunggah foto resep dokter agar Apoteker bisa memeriksanya sebelum Anda membayar.
                      </p>
                    </div>
                  )}

                  {items.map((item) => (
                    <div
                      key={item.id_obat}
                      className="flex items-center gap-3.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 transition-shadow hover:shadow-xs"
                    >
                      <img
                        src={item.gambar_url}
                        alt={item.nama_obat}
                        width={64}
                        height={64}
                        className="h-16 w-16 shrink-0 rounded-xl bg-[#F4F6F9] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-[#212121]">
                            {item.nama_obat}
                          </h3>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id_obat)}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#6D7588] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            aria-label={`Hapus ${item.nama_obat}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <BpomBadge golongan={item.golongan} compact />
                          <span className="text-xs text-[#525C6A]">per {item.satuan.toLowerCase()}</span>
                        </div>
                        <div className="mt-2.5 flex items-center justify-between">
                          <span className="tabular-nums text-sm font-extrabold text-[#00874B]">
                            {formatRupiah(item.harga_jual * item.jumlah)}
                          </span>
                          <div className="flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F4F6F9] p-1">
                            <button
                              type="button"
                              onClick={() =>
                                item.jumlah <= 1
                                  ? removeItem(item.id_obat)
                                  : updateQty(item.id_obat, item.jumlah - 1)
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#212121] shadow-xs transition-transform active:scale-90 hover:bg-[#E5E7EB]"
                              aria-label="Kurangi jumlah"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="tabular-nums min-w-[24px] text-center text-xs font-extrabold text-[#212121]">
                              {item.jumlah}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.id_obat, item.jumlah + 1)}
                              disabled={item.jumlah >= item.stok_aktif}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00874B] text-white transition-transform active:scale-90 hover:bg-[#00723F] disabled:opacity-40"
                              aria-label="Tambah jumlah"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-[#E5E7EB] bg-white px-5 py-4">
                <div className="mb-3.5 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#525C6A]">Total harga obat</span>
                  <span className="tabular-nums text-xl font-extrabold text-[#212121]">
                    {formatRupiah(value.subtotal)}
                  </span>
                </div>
                <Link
                  href="/checkout"
                  onClick={() => setIsDrawerOpen(false)}
                  className="btn-primary flex w-full gap-2 rounded-xl py-3.5 text-sm"
                >
                  <span>Lanjut ke Checkout</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toast + Undo Notification */}
      <div aria-live="polite" aria-atomic="true">
        {toast && (
          <div className="fixed top-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 lg:top-auto lg:bottom-6">
            <div className="animate-float-up flex items-center justify-between gap-3 rounded-2xl bg-[#212121] px-4 py-3 text-sm font-semibold text-white shadow-xl">
              <span>{toast.message}</span>
              {toast.undo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.undo?.();
                    setToast(null);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#00874B] px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#00723F]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Batalkan
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart harus dipakai di dalam CartProvider");
  return ctx;
}
