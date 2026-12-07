"use client";
import React from "react";
import { ReportView } from "@/components/backend/ReportView";

export default function CommissionRevenuePage() {
  return (
    <ReportView
      reportType="commission-revenue"
      title="Commission Revenue Breakdown"
      subtitle="Audit trail of every appointment & pharma commission split across Doctors, Clinic Admins & Platform"
    />
  );
}
