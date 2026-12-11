import { requireRole } from "@/lib/rbac";
import { MasterClient } from "@/components/gudang/MasterClient";

export default async function GudangMasterPage() {
  const user = await requireRole(["admin_gudang", "pemilik"]);
  return <MasterClient userName={user.name} role={user.peran as "admin_gudang" | "pemilik"} />;
}
