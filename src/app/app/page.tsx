import { DashboardView } from "@/components/backend/DashboardView";
export default function AdminDashboardPage() {
  return <DashboardView roleOverride="admin" heading="Admin Dashboard" />;
}
