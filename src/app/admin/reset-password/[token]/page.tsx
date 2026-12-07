"use client";

import React, { useState, use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export default function AdminResetPasswordPage({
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
        router.push("/admin/login");
      } else {
        toast.error(data.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center py-5">
      <div className="col-md-5 col-lg-4">
        <div className="card shadow-sm border-0">
          <div className="card-body p-4 p-sm-5">
            <div className="text-center mb-4">
              <img src={branding.logo} height={44} alt={branding.app_name} />
              <h5 className="mt-3">Reset Staff Password</h5>
            </div>
            <form onSubmit={handleSubmit}>
              <input type="email" className="form-control mb-3" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Email" />
              <input type="password" className="form-control mb-3" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="New Password" />
              <input type="password" className="form-control mb-3" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} placeholder="Confirm Password" />
              <button type="submit" disabled={submitting} className="btn btn-primary w-100">
                {submitting ? "Updating..." : "Reset Password"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
