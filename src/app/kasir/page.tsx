import { requireRole } from "@/lib/rbac";
import { KasirPosClient } from "@/components/kasir/KasirPosClient";

export default async function KasirPage() {
  const user = await requireRole(["kasir"]);
  return <KasirPosClient userName={user.name} />;
}
