"use client";

import React from "react";
import { CommissionsWorkspace } from "@/components/backend/CommissionsWorkspace";

export default function CommissionsPage() {
  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Commission Settings & Platform Margin</h4>
        <p className="text-muted small mb-0">
          Configure loss-proof MedicsOnline platform cuts, doctor revenue shares, and pharmacy profit commissions
        </p>
      </div>
      <CommissionsWorkspace />
    </div>
  );
}
