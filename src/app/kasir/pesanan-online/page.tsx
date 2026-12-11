import { requireRole } from "@/lib/rbac";
import { PesananOnlineClient } from "@/components/kasir/PesananOnlineClient";

export default async function KasirPesananOnlinePage() {
  const user = await requireRole(["kasir", "pemilik", "apoteker"]);
  return (
    <PesananOnlineClient
      userName={user.name}
      role={user.peran as "kasir" | "pemilik" | "apoteker"}
    />
  );
}
