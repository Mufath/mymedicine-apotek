import { requireRole } from "@/lib/rbac";
import { PersediaanClient } from "@/components/gudang/PersediaanClient";

export default async function GudangPersediaanPage() {
  const user = await requireRole(["admin_gudang", "apoteker", "pemilik"]);
  return (
    <PersediaanClient
      userName={user.name}
      role={user.peran as "admin_gudang" | "apoteker" | "pemilik"}
    />
  );
}
