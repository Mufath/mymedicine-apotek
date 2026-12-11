const WIB_TIMEZONE = "Asia/Jakarta";

/**
 * Mengembalikan string tanggal kalender Indonesia Barat (YYYY-MM-DD)
 * agar perbandingan kedaluwarsa & laporan harian tidak meleset di server UTC.
 */
export function getWibDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Mengembalikan batas awal hari ini dalam UTC midnight untuk dibandingkan dengan
 * kolom MySQL DATE (`tgl_kedaluwarsa`), sesuai tanggal kalender WIB.
 */
export function getWibTodayDate(date: Date = new Date()): Date {
  return new Date(`${getWibDateString(date)}T00:00:00.000Z`);
}

/**
 * Mengembalikan Date untuk N bulan dari hari ini (WIB) untuk batas peringatan ED 3 bulan.
 */
export function getWibMonthsFromToday(months: number, baseDate: Date = new Date()): Date {
  const today = getWibTodayDate(baseDate);
  today.setUTCMonth(today.getUTCMonth() + months);
  return today;
}

/**
 * Mengembalikan rentang awal–akhir hari WIB (+07:00) dari parameter YYYY-MM-DD.
 * Default: 30 hari terakhir hingga hari ini (WIB).
 */
export function getWibDateRange(
  startStr?: string | null,
  endStr?: string | null
): { start: Date; end: Date } {
  const todayStr = getWibDateString();
  const isValidDate = (v?: string | null): v is string =>
    Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()));

  const endDay = isValidDate(endStr) ? endStr.trim() : todayStr;
  const end = new Date(`${endDay}T23:59:59.999+07:00`);

  let startDay: string;
  if (isValidDate(startStr)) {
    startDay = startStr.trim();
  } else {
    const startRef = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    startDay = getWibDateString(startRef);
  }
  const start = new Date(`${startDay}T00:00:00.000+07:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    const fallbackEnd = new Date(`${todayStr}T23:59:59.999+07:00`);
    const fallbackStart = new Date(`${getWibDateString(new Date(fallbackEnd.getTime() - 30 * 24 * 60 * 60 * 1000))}T00:00:00.000+07:00`);
    return { start: fallbackStart, end: fallbackEnd };
  }

  return { start, end };
}

/**
 * Mengekstrak komponen tanggal & waktu pada zona waktu Asia/Jakarta (WIB).
 */
export function getWibParts(date: Date): {
  year: number;
  monthIndex: number;
  day: number;
  hour: string;
  minute: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const hourRaw = pick("hour");
  return {
    year: Number(pick("year")),
    monthIndex: Math.max(0, Number(pick("month")) - 1),
    day: Number(pick("day")),
    hour: hourRaw === "24" ? "00" : hourRaw.padStart(2, "0"),
    minute: pick("minute").padStart(2, "0"),
  };
}
