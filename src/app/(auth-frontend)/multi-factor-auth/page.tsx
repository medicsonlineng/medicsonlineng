"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { appendRedirectParam, sanitizeRedirectPath } from "@/lib/redirect";

function MultiFactorAuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { branding, refreshAuth } = useApp();
  const redirectParam = sanitizeRedirectPath(
    searchParams.get("redirect") || searchParams.get("next") || searchParams.get("intended"),
    "/"
  );
  const [info, setInfo] = useState<{
    mode: "email" | "google2fa";
    email: string;
    is_demo: boolean;
    already_enrolled: boolean;
    qr_image: string | null;
    secret: string | null;
  } | null>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/2fa")
      .then((r) => r.json())
      .then((d) => {
        if (!d.status) {
          router.replace(appendRedirectParam("/login", redirectParam));
          return;
        }
        setInfo(d);
        if (d.is_demo && d.mode === "email") setCode("123456");
      })
      .finally(() => setLoading(false));
  }, [router, redirectParam]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, redirect_to: redirectParam }),
      });
      const data = await res.json();
      if (!data.status) {
        toast.error(data.message || "Invalid verification code");
        return;
      }
      await refreshAuth();
      toast.success("Verified successfully!");
      router.push(data.redirect || redirectParam || "/");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    const res = await fetch("/api/auth/2fa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resend" }),
    });
    const d = await res.json();
    if (d.status) toast.success(d.message);
    else toast.error(d.message);
  };

  if (loading || !info) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center">
        <div className="spinner-border text-primary" />
      </div>
    );
  }

  return (
    <div
      className="auth-container"
      style={{
        backgroundImage: "url('/img/frontend/auth-bg.png')",
        backgroundPosition: "center center",
        backgroundSize: "cover",
      }}
    >
      <div className="container min-vh-100 d-flex align-items-center justify-content-center">
        <div className="col-xl-4 col-lg-5 col-md-7">
          <div className="auth-card text-center">
            <Link href="/">
              <img src={branding.logo} height={46} alt={branding.app_name} className="mb-3" />
            </Link>
            <h5 className="mb-2">
              {info.mode === "google2fa" ? "Google Authenticator Verification" : "Email OTP Verification"}
            </h5>
            <p className="font-size-14 text-body mb-4">
              {info.mode === "google2fa"
                ? info.qr_image
                  ? "Scan this QR code with Google Authenticator and enter the 6-digit code below."
                  : "Enter the 6-digit code from your Google Authenticator app."
                : `Enter the 6-digit OTP sent to ${info.email}${info.is_demo ? " (Demo OTP: 123456)" : ""}.`}
            </p>

            {info.qr_image && (
              <div className="mb-3">
                <img src={info.qr_image} alt="2FA QR Code" width={180} height={180} className="border rounded p-2 keep-bg-white" />
                {info.secret && (
                  <p className="font-size-12 text-muted mt-2 mb-0">
                    Manual Key: <code>{info.secret}</code>
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleVerify}>
              <div className="input-group custom-input-group mb-3">
                <input
                  type="text"
                  className="form-control text-center fw-bold"
                  placeholder="Enter 6-digit code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
                <span className="input-group-text"><i className="ph ph-shield-check" /></span>
              </div>
              <button type="submit" disabled={submitting} className="btn btn-secondary w-100">
                {submitting ? "Verifying..." : "Verify & Continue"}
              </button>
            </form>

            {info.mode === "email" && (
              <button type="button" onClick={handleResend} className="btn btn-link font-size-14 mt-3">
                Resend OTP
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MultiFactorAuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-vh-100 d-flex align-items-center justify-content-center">
          <div className="spinner-border text-primary" />
        </div>
      }
    >
      <MultiFactorAuthContent />
    </Suspense>
  );
}
