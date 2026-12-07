"use client";
import React from "react";
import { ReportView } from "@/components/backend/ReportView";

export default function DoctorPayoutReportPage() {
  return (
    <ReportView
      reportType="doctor-payout"
      title="Doctor Payout Report"
      subtitle="Historical payout disbursements settled to clinic doctors"
    />
  );
}
