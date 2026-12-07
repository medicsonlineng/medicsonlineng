"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export default function AdminForgotPasswordPage() {
  const { branding } = useApp();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, portal: "admin" }),
      });
      const data = await res.json();
      if (data.status) toast.success(data.message);
      else toast.error(data.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center py-5">
      <div className="col-md-5 col-lg-4">
        <div className="card shadow-sm border-0">
          <div className="card-body p-4 p-sm-5 text-center">
            <img src={branding.logo} height={44} alt={branding.app_name} className="mb-3" />
            <h5 className="mb-2">Staff Password Recovery</h5>
            <p className="text-muted small mb-4">Enter your staff email to receive a reset link.</p>
            <form onSubmit={handleSubmit}>
              <input
                type="email"
                className="form-control mb-3"
                placeholder="Staff Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <button type="submit" disabled={submitting} className="btn btn-primary w-100">
                {submitting ? "Sending..." : "Send Reset Link"}
              </button>
            </form>
            <div className="mt-3">
              <Link href="/admin/login" className="small">Back to Admin Login</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
