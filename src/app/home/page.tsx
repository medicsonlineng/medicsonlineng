import { redirect } from "next/navigation";
import { getSessionUser, getRoleDashboardPath } from "@/lib/auth";

export default async function HomeRedirectPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  redirect(getRoleDashboardPath(user.roles, user.user_type));
}
