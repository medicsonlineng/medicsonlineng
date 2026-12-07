"use client";

import React, { useState, use } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export default function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const searchParams = useSearchParams();
  const router = useRouter();
  const { branding } = useApp();

  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      toast.error("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, email, password }),
      });
      const data = await res.json();
      if (data.status) {
        toast.success(data.message);
        router.push("/login");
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
      <div className="container min-vh-100 d-flex align-items-center justify-content-center">
        <div className="col-xl-4 col-lg-5 col-md-6 my-5">
          <div className="auth-card text-center">
            <Link href="/">
              <img src={branding.logo} height={46} alt={branding.app_name} className="mb-3" />
            </Link>
            <h5 className="mb-3">Reset Password</h5>
            <form onSubmit={handleSubmit}>
              <div className="mb-3 text-start">
                <label className="form-label">Email</label>
                <input
                  type="email"
                  className="form-control"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="mb-3 text-start">
                <label className="form-label">New Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <div className="mb-3 text-start">
                <label className="form-label">Confirm Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <button type="submit" disabled={submitting} className="btn btn-secondary w-100">
                {submitting ? "Updating..." : "Reset Password"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
