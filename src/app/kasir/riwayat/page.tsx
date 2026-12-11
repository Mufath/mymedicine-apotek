import { requireRole } from "@/lib/rbac";
import { RiwayatKasirClient } from "@/components/kasir/RiwayatKasirClient";

export default async function KasirRiwayatPage() {
  const user = await requireRole(["kasir", "pemilik"]);
  return <RiwayatKasirClient userName={user.name} role={user.peran as "kasir" | "pemilik"} />;
}
