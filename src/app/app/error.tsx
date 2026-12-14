"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { isChunkLoadError, recoverFromChunkError } from "@/lib/chunk-recovery";

export default function BackendErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunkErr = isChunkLoadError(error);

  useEffect(() => {
    console.error("[MedicsOnline Backend Error]", error);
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
    <div className="py-5 text-center">
      <div className="card border-0 shadow-sm mx-auto p-4" style={{ maxWidth: 480 }}>
        <i className="ph ph-warning-circle text-danger mb-2" style={{ fontSize: 48 }} />
        <h5 className="fw-bold mb-2">
          {isChunkErr ? "New version available" : "Unable to load dashboard view"}
        </h5>
        <p className="text-muted small mb-3">
          {isChunkErr
            ? "MedicsOnline was just updated. Refresh to load the latest dashboard assets."
            : error?.message || "Please retry or return to your dashboard."}
        </p>
        <div className="d-flex justify-content-center gap-2">
          <button type="button" onClick={handleRetry} className="btn btn-primary btn-sm">
            {isChunkErr ? "Refresh Page" : "Retry"}
          </button>
          <Link href="/app" className="btn btn-light btn-sm">
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
