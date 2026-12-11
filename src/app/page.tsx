import { redirect } from "next/navigation";
import { getDefaultRouteByRole, getSessionUser } from "@/lib/rbac";

export default async function HomePage() {
  const user = await getSessionUser();
  if (user && user.peran !== "pelanggan") {
    redirect(getDefaultRouteByRole(user.peran));
  }
  redirect("/katalog");
}
