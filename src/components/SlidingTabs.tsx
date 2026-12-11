"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface SlidingTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

interface SlidingTabsProps<T extends string = string> {
  items: Array<SlidingTabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  variant?: "emerald" | "surface";
  fullWidth?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function SlidingTabs<T extends string = string>({
  items,
  value,
  onChange,
  variant = "emerald",
  fullWidth = false,
  ariaLabel,
  className = "",
}: SlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    visible: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, visible: false });
  const [animated, setAnimated] = useState(false);

  const measure = useCallback(() => {
    const activeEl = btnRefs.current[value];
    if (!activeEl) return;
    setIndicator({
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      visible: true,
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const raf = requestAnimationFrame(() => setAnimated(true));
    return () => cancelAnimationFrame(raf);
  }, [measure, items.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure]);

  const isSurface = variant === "surface";

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative ${
        fullWidth ? "grid w-full" : "inline-flex flex-wrap"
      } items-center gap-1 rounded-2xl border p-1 ${
        isSurface
          ? "border-[#E5E7EB] bg-[#F4F6F9]"
          : "border-[#E5E7EB] bg-white shadow-2xs"
      } ${className}`}
      style={
        fullWidth
          ? { gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {/* Gliding Active Pill Indicator */}
      {indicator.visible && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${indicator.left}px, ${indicator.top}px, 0)`,
            width: `${indicator.width}px`,
            height: `${indicator.height}px`,
            transition: animated
              ? "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), width 320ms cubic-bezier(0.22, 1, 0.36, 1), height 320ms cubic-bezier(0.22, 1, 0.36, 1)"
              : "none",
          }}
          className={`pointer-events-none absolute left-0 top-0 rounded-xl will-change-transform ${
            isSurface ? "bg-white shadow-xs" : "bg-[#00874B] shadow-xs"
          }`}
        />
      )}

      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative z-10 inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors duration-200 ${
              active
                ? isSurface
                  ? "text-[#00874B]"
                  : "text-white"
                : "text-[#525C6A] hover:text-[#212121]"
            }`}
          >
            {item.icon}
            <span className="whitespace-nowrap">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
