"use client";
import React from "react";
import { ReportView } from "@/components/backend/ReportView";

export default function PharmaPayoutReportPage() {
  return (
    <ReportView
      reportType="pharma-payout"
      title="Pharma Payout Report"
      subtitle="Historical profit-share payouts settled to pharmacy staff"
    />
  );
}
