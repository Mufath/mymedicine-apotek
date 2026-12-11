import { requireRole } from "@/lib/rbac";
import { OpnameClient } from "@/components/gudang/OpnameClient";

export default async function GudangOpnamePage() {
  const user = await requireRole(["admin_gudang", "pemilik"]);
  return <OpnameClient userName={user.name} role={user.peran as "admin_gudang" | "pemilik"} />;
}
