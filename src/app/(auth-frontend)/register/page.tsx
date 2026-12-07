"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export default function PatientRegisterPage() {
  const router = useRouter();
  const { branding, theme, refreshAuth } = useApp();

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
    gender: "male",
    password: "",
    confirm_password: "",
  });
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (form.password !== form.confirm_password) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!data.status) {
        setErrorMsg(data.message || "Registration failed.");
        return;
      }
      await refreshAuth();
      toast.success("Account created! Welcome to MedicsOnline.");
      router.push("/");
      router.refresh();
    } catch {
      setErrorMsg("Unable to register right now.");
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
        backgroundRepeat: "no-repeat",
        backgroundSize: "cover",
      }}
    >
      <div className="container h-100 min-vh-100">
        <div className="row h-100 min-vh-100 align-items-center">
          <div className="col-xl-5 col-lg-6 col-md-7 my-5">
            <div className="auth-card">
              <div className="text-center mb-4">
                <Link href="/" className="navbar-brand text-primary">
                  <img src={theme === "dark" ? branding.dark_logo : branding.logo} height={46} alt={branding.app_name} />
                </Link>
                <h5 className="mt-3 mb-1">Create Patient Account</h5>
                <p className="text-body font-size-14 mb-0">Book appointments and track your care effortlessly</p>
              </div>

              {errorMsg && <div className="alert alert-danger py-2 font-size-14">{errorMsg}</div>}

              <form onSubmit={handleSubmit}>
                <div className="row g-3">
                  <div className="col-sm-6">
                    <div className="input-group custom-input-group">
                      <input
                        type="text"
                        className="form-control"
                        placeholder="First Name"
                        value={form.first_name}
                        onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                        required
                      />
                      <span className="input-group-text"><i className="ph ph-user" /></span>
                    </div>
                  </div>
                  <div className="col-sm-6">
                    <div className="input-group custom-input-group">
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Last Name"
                        value={form.last_name}
                        onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                        required
                      />
                      <span className="input-group-text"><i className="ph ph-user" /></span>
                    </div>
                  </div>
                  <div className="col-12">
                    <div className="input-group custom-input-group">
                      <input
                        type="email"
                        className="form-control"
                        placeholder="Email Address"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        required
                      />
                      <span className="input-group-text"><i className="ph ph-envelope-simple" /></span>
                    </div>
                  </div>
                  <div className="col-sm-7">
                    <div className="input-group custom-input-group">
                      <input
                        type="tel"
                        className="form-control"
                        placeholder="Mobile Number"
                        value={form.mobile}
                        onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                        required
                      />
                      <span className="input-group-text"><i className="ph ph-phone" /></span>
                    </div>
                  </div>
                  <div className="col-sm-5">
                    <select
                      className="form-select"
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div className="col-sm-6">
                    <div className="input-group custom-input-group">
                      <input
                        type={showPass ? "text" : "password"}
                        className="form-control"
                        placeholder="Password (min 8 chars)"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        required
                        minLength={8}
                      />
                      <span
                        className="input-group-text cursor-pointer"
                        onClick={() => setShowPass((p) => !p)}
                      >
                        <i className={`ph ${showPass ? "ph-eye" : "ph-eye-slash"}`} />
                      </span>
                    </div>
                  </div>
                  <div className="col-sm-6">
                    <div className="input-group custom-input-group">
                      <input
                        type={showPass ? "text" : "password"}
                        className="form-control"
                        placeholder="Confirm Password"
                        value={form.confirm_password}
                        onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                        required
                        minLength={8}
                      />
                      <span className="input-group-text"><i className="ph ph-lock" /></span>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-secondary w-100 mt-4"
                >
                  {submitting ? "Creating account..." : "Sign Up"}
                </button>

                <div className="text-center mt-4 font-size-14">
                  <span className="text-body">Already have an account? </span>
                  <Link href="/login" className="text-secondary fw-bold">
                    Sign In
                  </Link>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
