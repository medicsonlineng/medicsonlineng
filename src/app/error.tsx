"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { isChunkLoadError, recoverFromChunkError } from "@/lib/chunk-recovery";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunkErr = isChunkLoadError(error);

  useEffect(() => {
    console.error("[MedicsOnline Error Boundary]", error);
    if (isChunkErr) {
      recoverFromChunkError(false);
    }
  }, [error, isChunkErr]);

  const handleRetry = () => {
    if (isChunkErr) {
      recoverFromChunkError(true);
      return;
    }
    reset();
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-4">
      <div className="card border-0 shadow-sm text-center p-4 p-md-5" style={{ maxWidth: 480 }}>
        <div className="mb-3">
          <i className="ph ph-warning-circle text-danger" style={{ fontSize: 56 }} />
        </div>
        <h4 className="fw-bold mb-2">
          {isChunkErr ? "New version available" : "Something went wrong"}
        </h4>
        <p className="text-muted small mb-4">
          {isChunkErr
            ? "MedicsOnline was just updated. Refresh the page to load the latest version."
            : error?.message || "An unexpected error occurred while loading this page."}
        </p>
        <div className="d-flex justify-content-center gap-2">
          <button type="button" onClick={handleRetry} className="btn btn-primary btn-sm px-4">
            {isChunkErr ? "Refresh Page" : "Try Again"}
          </button>
          <Link href="/" className="btn btn-light btn-sm px-4">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
