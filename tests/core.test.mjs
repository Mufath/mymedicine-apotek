import test from "node:test";
import assert from "node:assert/strict";

// Mirror logika murni timezone WIB (Asia/Jakarta), format Rupiah, dan alokasi FEFO
function getWibDateString(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getWibTodayDate(date) {
  return new Date(`${getWibDateString(date)}T00:00:00.000Z`);
}

function formatRupiah(value) {
  const safe = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  const prefix = safe < 0 ? "-Rp" : "Rp";
  return `${prefix}${Math.abs(safe).toLocaleString("id-ID")}`;
}

function simulateFefoAllocation(batches, qtyNeeded, baseNow) {
  const today = getWibTodayDate(baseNow);
  const eligible = batches
    .filter((b) => b.stok_batch > 0 && new Date(b.tgl_kedaluwarsa) > today)
    .sort((a, b) => new Date(a.tgl_kedaluwarsa) - new Date(b.tgl_kedaluwarsa) || a.id_batch - b.id_batch);

  let rem = qtyNeeded;
  const allocations = [];
  for (const b of eligible) {
    if (rem <= 0) break;
    const take = Math.min(b.stok_batch, rem);
    allocations.push({ id_batch: b.id_batch, no_batch: b.no_batch, ambil: take });
    rem -= take;
  }
  if (rem > 0) {
    throw new Error(`Stok aktif tidak mencukupi. Kurang ${rem} satuan.`);
  }
  return allocations;
}

test("WIB date boundary tidak mundur ke hari kemarin antara 00:00-06:59 WIB saat server UTC", () => {
  // 2026-12-11T17:30:00.000Z == 2026-12-12 00:30 WIB
  const utcInstant = new Date("2026-12-11T17:30:00.000Z");
  assert.equal(getWibDateString(utcInstant), "2026-12-12");
  assert.equal(getWibTodayDate(utcInstant).toISOString(), "2026-12-12T00:00:00.000Z");
});

test("FEFO mengecualikan batch kedaluwarsa hari ini (WIB) dan memecah lintas batch secara urut", () => {
  const nowWibMorning = new Date("2026-12-11T18:00:00.000Z"); // 2026-12-12 01:00 WIB
  const batches = [
    { id_batch: 1, no_batch: "EXP-TODAY", tgl_kedaluwarsa: "2026-12-12T00:00:00.000Z", stok_batch: 50 },
    { id_batch: 2, no_batch: "PCM-2601", tgl_kedaluwarsa: "2027-02-10T00:00:00.000Z", stok_batch: 18 },
    { id_batch: 3, no_batch: "PCM-2609", tgl_kedaluwarsa: "2028-02-10T00:00:00.000Z", stok_batch: 20 },
  ];

  const alloc = simulateFefoAllocation(batches, 25, nowWibMorning);
  assert.deepEqual(alloc, [
    { id_batch: 2, no_batch: "PCM-2601", ambil: 18 },
    { id_batch: 3, no_batch: "PCM-2609", ambil: 7 },
  ]);
});

test("FEFO melempar error jika total stok aktif kurang dari permintaan", () => {
  const now = new Date("2026-12-12T05:00:00.000Z");
  const batches = [
    { id_batch: 1, no_batch: "IBU-2603", tgl_kedaluwarsa: "2027-06-01T00:00:00.000Z", stok_batch: 7 },
  ];
  assert.throws(() => simulateFefoAllocation(batches, 10, now), /Kurang 3 satuan/);
});

test("formatRupiah mematuhi pedoman tanpa spasi dan pemisah ribuan titik", () => {
  assert.equal(formatRupiah(50500), "Rp50.500");
  assert.equal(formatRupiah(-15000), "-Rp15.000");
  assert.equal(formatRupiah(0), "Rp0");
});
