"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { branding, flags, theme, refreshAuth } = useApp();

  const [email, setEmail] = useState(flags.dummyCredentials ? "admin@medicsonline.ng" : "");
  const [password, setPassword] = useState(flags.dummyCredentials ? "12345678" : "");
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [selectedDemo, setSelectedDemo] = useState("");

  const handleDemoSelect = (val: string) => {
    setSelectedDemo(val);
    if (!val) {
      setEmail("");
      setPassword("");
      return;
    }
    const [pwd, em] = val.split(",");
    setEmail(em || "");
    setPassword(pwd || "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, portal: "admin", remember }),
      });
      const data = await res.json();
      if (!data.status) {
        setErrorMsg(data.message || "Invalid credentials.");
        toast.error(data.message || "Invalid credentials.");
        return;
      }
      await refreshAuth();
      toast.success(`Signed in as ${data.user?.full_name || "Staff"}`);
      const redirectTo = searchParams.get("redirect") || data.redirect || "/app";
      router.push(redirectTo);
      router.refresh();
    } catch {
      setErrorMsg("Sign in failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center py-5" style={{ background: "var(--bs-body-bg)" }}>
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-7 col-lg-5 col-xl-4">
            <div className="card shadow-sm border-0">
              <div className="card-body p-4 p-sm-5">
                <div className="text-center mb-4">
                  <Link href="/">
                    <img src={theme === "dark" ? branding.dark_logo : branding.logo} height={46} alt={branding.app_name} />
                  </Link>
                  <h5 className="mt-3 mb-1 fw-semibold">Staff &amp; Admin Portal</h5>
                  <p className="text-muted small mb-0">Sign in to manage {branding.app_name}</p>
                </div>

                {errorMsg && <div className="alert alert-danger py-2 small">{errorMsg}</div>}

                <form onSubmit={handleSubmit}>
                  <div className="mb-3">
                    <label htmlFor="email" className="form-label fw-medium">Email</label>
                    <input
                      id="email"
                      type="email"
                      className="form-control"
                      placeholder="Enter Email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="mb-3">
                    <label htmlFor="password" className="form-label fw-medium">Password</label>
                    <div className="input-group">
                      <input
                        id="password"
                        type={showPass ? "text" : "password"}
                        className="form-control"
                        placeholder="Enter Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setShowPass((p) => !p)}
                      >
                        <i className={`ph ${showPass ? "ph-eye" : "ph-eye-slash"}`} />
                      </button>
                    </div>
                  </div>

                  <div className="d-flex justify-content-between align-items-center mb-4">
                    <label className="form-check-label d-inline-flex align-items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="form-check-input me-2"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                      />
                      <span className="small">Remember Me</span>
                    </label>
                    <Link href="/admin/forgot-password" className="small text-primary text-decoration-none">
                      Forgot Password?
                    </Link>
                  </div>

                  <button type="submit" disabled={submitting} className="btn btn-primary w-100">
                    {submitting ? "Signing in..." : "Login"}
                  </button>
                </form>

                {flags.dummyCredentials && (
                  <div className="mt-4 pt-3 border-top">
                    <h6 className="text-center small text-uppercase text-muted fw-semibold mb-2">
                      Demo Accounts
                    </h6>
                    <select
                      className="form-select"
                      value={selectedDemo}
                      onChange={(e) => handleDemoSelect(e.target.value)}
                    >
                      <option value="">Select Role</option>
                      <option value="12345678,admin@medicsonline.ng">Super Admin (admin@medicsonline.ng)</option>
                      <option value="12345678,demo@medicsonline.ng">Demo Admin (demo@medicsonline.ng)</option>
                      {flags.multiVendor && (
                        <option value="12345678,vendor@medicsonline.ng">Clinic Admin / Vendor (vendor@medicsonline.ng)</option>
                      )}
                      <option value="12345678,doctor@medicsonline.ng">Doctor (doctor@medicsonline.ng)</option>
                      <option value="12345678,receptionist@medicsonline.ng">Receptionist (receptionist@medicsonline.ng)</option>
                      {flags.pharmaActive && (
                        <option value="12345678,pharma@medicsonline.ng">Pharma (pharma@medicsonline.ng)</option>
                      )}
                    </select>
                  </div>
                )}

                <div className="text-center mt-4 pt-3 border-top d-flex flex-column gap-2">
                  <div className="small text-muted">
                    {flags.multiVendor
                      ? "Want to register your clinic or join as medical staff?"
                      : "Joining our clinic as a doctor?"}{" "}
                    <Link
                      href={flags.multiVendor ? "/register?role=vendor" : "/register?role=doctor"}
                      className="text-primary fw-semibold text-decoration-none"
                    >
                      Register Here
                    </Link>
                  </div>
                  <Link href="/login" className="small text-secondary fw-semibold text-decoration-none">
                    <i className="ph ph-arrow-left me-1" /> Patient Login Portal
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-vh-100 d-flex align-items-center justify-content-center">Loading...</div>}>
      <AdminLoginForm />
    </Suspense>
  );
}
