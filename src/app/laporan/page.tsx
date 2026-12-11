import { requireRole } from "@/lib/rbac";
import { LaporanClient } from "@/components/laporan/LaporanClient";

export default async function LaporanPage() {
  const user = await requireRole(["pemilik", "admin_gudang"]);
  return <LaporanClient userName={user.name} role={user.peran as "pemilik" | "admin_gudang"} />;
}
