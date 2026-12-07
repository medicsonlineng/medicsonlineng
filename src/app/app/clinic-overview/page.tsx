"use client";
import React from "react";
import { ReportView } from "@/components/backend/ReportView";

export default function ClinicOverviewReportPage() {
  return (
    <ReportView
      reportType="clinic-overview"
      title="Clinic Overview Report"
      subtitle="Clinic-by-clinic appointment volume, completion rate & gross revenue"
    />
  );
}
