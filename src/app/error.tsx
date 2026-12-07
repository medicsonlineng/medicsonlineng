"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[MedicsOnline Error Boundary]", error);
  }, [error]);

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-4">
      <div className="card border-0 shadow-sm text-center p-4 p-md-5" style={{ maxWidth: 480 }}>
        <div className="mb-3">
          <i className="ph ph-warning-circle text-danger" style={{ fontSize: 56 }} />
        </div>
        <h4 className="fw-bold mb-2">Something went wrong</h4>
        <p className="text-muted small mb-4">
          {error?.message || "An unexpected error occurred while loading this page."}
        </p>
        <div className="d-flex justify-content-center gap-2">
          <button type="button" onClick={() => reset()} className="btn btn-primary btn-sm px-4">
            Try Again
          </button>
          <Link href="/" className="btn btn-light btn-sm px-4">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
