import { redirect } from "next/navigation";
import { getSessionUser, getRoleDashboardPath } from "@/lib/auth";

export default async function DashboardRedirectPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  const isPatient = user.roles.includes("user") && user.roles.length === 1;
  if (isPatient) {
    redirect("/patient-dashboard");
  }
  redirect(getRoleDashboardPath(user.roles, user.user_type));
}
