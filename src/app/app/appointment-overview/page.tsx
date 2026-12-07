"use client";
import React from "react";
import { ReportView } from "@/components/backend/ReportView";

export default function AppointmentOverviewReportPage() {
  return (
    <ReportView
      reportType="appointment-overview"
      title="Appointment Overview Report"
      subtitle="Date-filtered overview of all bookings, clinical statuses & billed revenue"
      showDateFilter
    />
  );
}
