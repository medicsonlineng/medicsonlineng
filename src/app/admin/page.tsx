import { redirect } from "next/navigation";
import { getSessionUser, getRoleDashboardPath } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminRootPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/admin/login");
  }
  const isOnlyPatient = user.roles.length === 1 && user.roles[0] === "user";
  if (isOnlyPatient) {
    redirect("/admin/login");
  }
  redirect(getRoleDashboardPath(user.roles, user.user_type));
}
