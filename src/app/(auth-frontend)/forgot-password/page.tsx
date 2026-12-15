"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { appendRedirectParam, sanitizeRedirectPath } from "@/lib/redirect";

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const { branding } = useApp();
  const redirectParam = sanitizeRedirectPath(
    searchParams.get("redirect") || searchParams.get("next") || searchParams.get("intended"),
    "/"
  );
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, portal: "frontend" }),
      });
      const data = await res.json();
      if (data.status) {
        setSent(true);
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="auth-container"
      style={{
        backgroundImage: "url('/img/frontend/auth-bg.png')",
        backgroundPosition: "center center",
        backgroundSize: "cover",
      }}
    >
      <div className="container min-vh-100 d-flex align-items-center">
        <div className="col-xl-4 col-lg-5 col-md-6 my-5">
          <div className="auth-card text-center">
            <Link href="/">
              <img src={branding.logo} height={46} alt={branding.app_name} className="mb-3" />
            </Link>
            <h5 className="mb-2">Forgot Password</h5>
            <p className="font-size-14 text-body mb-4">
              Enter your email address and we will email you a password reset link.
            </p>
            {sent ? (
              <div className="alert alert-success font-size-14">
                Check your inbox for the reset link.
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <div className="input-group custom-input-group mb-3">
                  <input
                    type="email"
                    className="form-control"
                    placeholder="Enter Email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <span className="input-group-text"><i className="ph ph-envelope-simple" /></span>
                </div>
                <button type="submit" disabled={submitting} className="btn btn-secondary w-100">
                  {submitting ? "Sending..." : "Email Password Reset Link"}
                </button>
              </form>
            )}
            <div className="mt-4">
              <Link
                href={appendRedirectParam("/login", redirectParam)}
                className="font-size-14 fw-semibold"
              >
                Back to Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-vh-100 d-flex align-items-center justify-content-center">
          Loading...
        </div>
      }
    >
      <ForgotPasswordForm />
    </Suspense>
  );
}
