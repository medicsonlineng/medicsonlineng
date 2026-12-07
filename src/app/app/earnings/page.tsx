"use client";
import React from "react";
import { EarningsView } from "@/components/backend/EarningsView";

export default function DoctorEarningsPage() {
  return (
    <EarningsView
      roleType="doctor"
      title="Doctor Earnings"
      subtitle="Commission ledger & payout settlement for all clinic doctors"
    />
  );
}
