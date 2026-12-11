import { requireRole } from "@/lib/rbac";
import { VerifikasiResepClient } from "@/components/apoteker/VerifikasiResepClient";

export default async function ApotekerVerifikasiPage() {
  const user = await requireRole(["apoteker", "pemilik"]);
  return (
    <VerifikasiResepClient
      userName={user.name}
      role={user.peran as "apoteker" | "pemilik"}
    />
  );
}
