"use client";
import React from "react";
import { ReportView } from "@/components/backend/ReportView";

export default function VendorPayoutReportPage() {
  return (
    <ReportView
      reportType="vendor-payout"
      title="Clinic Admin (Vendor) Payout Report"
      subtitle="Historical payout disbursements settled to clinic vendors"
    />
  );
}
