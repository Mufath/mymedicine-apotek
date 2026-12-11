import { requireRole } from "@/lib/rbac";
import { PoClient } from "@/components/gudang/PoClient";

export default async function GudangPoPage() {
  const user = await requireRole(["admin_gudang", "pemilik"]);
  return <PoClient userName={user.name} role={user.peran as "admin_gudang" | "pemilik"} />;
}
