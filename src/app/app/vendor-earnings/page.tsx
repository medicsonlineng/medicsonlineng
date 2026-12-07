"use client";
import React from "react";
import { EarningsView } from "@/components/backend/EarningsView";

export default function VendorEarningsPage() {
  return (
    <EarningsView
      roleType="vendor"
      title="Clinic Admin (Vendor) Earnings"
      subtitle="Multi-vendor revenue share ledger & payout management"
    />
  );
}
