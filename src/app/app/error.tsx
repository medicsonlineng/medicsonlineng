"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function BackendErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[MedicsOnline Backend Error]", error);
  }, [error]);

  return (
    <div className="py-5 text-center">
      <div className="card border-0 shadow-sm mx-auto p-4" style={{ maxWidth: 480 }}>
        <i className="ph ph-warning-circle text-danger mb-2" style={{ fontSize: 48 }} />
        <h5 className="fw-bold mb-2">Unable to load dashboard view</h5>
        <p className="text-muted small mb-3">
          {error?.message || "Please retry or return to your dashboard."}
        </p>
        <div className="d-flex justify-content-center gap-2">
          <button type="button" onClick={() => reset()} className="btn btn-primary btn-sm">
            Retry
          </button>
          <Link href="/app" className="btn btn-light btn-sm">
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
