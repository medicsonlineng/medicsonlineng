"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

function ConfirmPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { branding } = useApp();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/confirm-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (data.status) {
        toast.success("Password confirmed.");
        router.push(searchParams.get("next") || "/app/permission-role");
      } else {
        toast.error(data.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <link rel="stylesheet" href="/css/libs.min.css" />
      <link rel="stylesheet" href="/css/backend.css" />
      <div className="min-vh-100 d-flex align-items-center justify-content-center">
        <div className="col-md-5 col-lg-4">
          <div className="card shadow-sm border-0">
            <div className="card-body p-4 p-sm-5 text-center">
              <img src={branding.logo} height={42} alt={branding.app_name} className="mb-3" />
              <h5>Confirm Password</h5>
              <p className="text-muted small mb-4">
                This is a protected area. Please confirm your password before continuing.
              </p>
              <form onSubmit={handleSubmit}>
                <input
                  type="password"
                  className="form-control mb-3"
                  placeholder="Current Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button type="submit" disabled={submitting} className="btn btn-primary w-100">
                  {submitting ? "Confirming..." : "Confirm"}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default function ConfirmPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmPasswordInner />
    </Suspense>
  );
}
