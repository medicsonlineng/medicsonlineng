"use client";

import React from "react";
import Link from "next/link";
import { EarningsView } from "@/components/backend/EarningsView";

export default function PharmaPayoutIndexPage() {
  return (
    <div>
      <div className="d-flex justify-content-end mb-3">
        <Link href="/app/payout/pharma-payout-report" className="btn btn-sm btn-primary-subtle">
          <i className="ph ph-file-text me-1" /> Pharma Payout Report
        </Link>
      </div>
      <EarningsView
        roleType="pharma"
        title="Pharma Commission & Payouts"
        subtitle="Manage medicine profit commission balances & record pharmacist payouts"
      />
    </div>
  );
}
