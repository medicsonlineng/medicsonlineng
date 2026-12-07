"use client";
import React from "react";
import { EarningsView } from "@/components/backend/EarningsView";

export default function PharmaEarningsPage() {
  return (
    <EarningsView
      roleType="pharma"
      title="Pharma Earnings"
      subtitle="Profit-based pharmacy commission ledger & payout settlement"
    />
  );
}
