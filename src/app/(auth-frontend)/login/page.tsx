"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { appendRedirectParam, sanitizeRedirectPath } from "@/lib/redirect";

function PatientLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { branding, flags, theme, t, refreshAuth } = useApp();

  const useGoogle2fa = searchParams.get("google2fa") === "1";
  const redirectParam = sanitizeRedirectPath(
    searchParams.get("redirect") || searchParams.get("next") || searchParams.get("intended"),
    "/"
  );
  const urlError = searchParams.get("error");

  const [email, setEmail] = useState(flags.dummyCredentials ? "patient@medicsonline.ng" : "");
  const [password, setPassword] = useState(flags.dummyCredentials ? "12345678" : "");
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(urlError || "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          portal: "frontend",
          remember,
          use_2fa: useGoogle2fa,
          two_fa_mode: useGoogle2fa ? "google2fa" : "email",
          redirect_to: redirectParam,
        }),
      });
      const data = await res.json();
      if (!data.status) {
        setErrorMsg(data.message || "Invalid credentials.");
        toast.error(data.message || "Invalid credentials.");
        return;
      }
      if (data.requires_2fa) {
        router.push(data.redirect || "/multi-factor-auth");
        return;
      }
      await refreshAuth();
      toast.success("Welcome back to MedicsOnline!");
      router.push(data.redirect || "/");
      router.refresh();
    } catch {
      setErrorMsg("Unable to sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="auth-container"
      id="login"
      style={{
        backgroundImage: "url('/img/frontend/auth-bg.png')",
        backgroundPosition: "center center",
        backgroundRepeat: "no-repeat",
        backgroundSize: "cover",
      }}
    >
      <div className="container h-100 min-vh-100">
        <div className="row h-100 min-vh-100 align-items-center">
          <div className="col-xl-4 col-lg-5 col-md-6 my-5">
            <div className="auth-card">
              <div className="text-center">
                <div className="mb-4">
                  <Link href="/" className="navbar-brand text-primary">
                    <img src={theme === "dark" ? branding.dark_logo : branding.logo} height={46} alt={branding.app_name} />
                  </Link>
                </div>

                <div className="auth-card-content mt-3">
                  {errorMsg && <p className="text-danger mb-2 font-size-14">{errorMsg}</p>}
                  {useGoogle2fa && (
                    <div className="alert alert-info py-2 font-size-13">
                      Google Authenticator 2FA mode active
                    </div>
                  )}

                  <form onSubmit={handleSubmit} noValidate>
                    <div className="input-group custom-input-group mb-3">
                      <input
                        type="email"
                        name="email"
                        className="form-control"
                        placeholder="Enter Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoFocus
                      />
                      <span className="input-group-text">
                        <i className="ph ph-envelope-simple" />
                      </span>
                    </div>

                    <div className="input-group custom-input-group mb-3">
                      <input
                        type={showPass ? "text" : "password"}
                        name="password"
                        className="form-control"
                        placeholder="Enter Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <span
                        className="input-group-text cursor-pointer"
                        onClick={() => setShowPass((p) => !p)}
                      >
                        <i className={`ph ${showPass ? "ph-eye" : "ph-eye-slash"}`} />
                      </span>
                    </div>

                    <div className="d-flex justify-content-between flex-wrap gap-3">
                      <label className="d-inline-flex align-items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={remember}
                          onChange={(e) => setRemember(e.target.checked)}
                        />
                        <span className="ms-2 font-size-14">{t("messages.remember_me", "Remember Me")}</span>
                      </label>
                      <Link
                        href={appendRedirectParam("/forgot-password", redirectParam)}
                        className="fw-semibold font-size-14 fst-italic"
                      >
                        {t("messages.forgot_password", "Forgot Password?")}
                      </Link>
                    </div>

                    <div className="d-flex justify-content-between gap-3 mt-5 auth-btn">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn btn-secondary sign-in-btn w-100"
                      >
                        {submitting ? "Signing in..." : t("messages.sign_in", "Sign In")}
                      </button>
                      <a
                        href={appendRedirectParam("/api/auth/google", redirectParam)}
                        className="btn px-3 google-btn"
                        title="Continue with Google"
                      >
                        <img src="/img/logo/google.svg" width={18} height={18} alt="Google" />
                      </a>
                    </div>

                    <div className="d-flex justify-content-center flex-wrap gap-1 mt-4 mb-2">
                      <Link
                        href={appendRedirectParam(
                          useGoogle2fa ? "/login" : "/login?google2fa=1",
                          redirectParam
                        )}
                        className="font-size-14 fw-bold"
                      >
                        {useGoogle2fa
                          ? "Standard Login"
                          : t("messages.secure_login_google2fa", "Secure Login with Google 2FA")}
                      </Link>
                    </div>

                    <div className="d-flex justify-content-center flex-wrap gap-1 mt-4 mb-3">
                      <span className="font-size-14 text-body">
                        {t("messages.not_a_member", "Not a member?")}
                      </span>
                      <Link
                        href={appendRedirectParam("/register", redirectParam)}
                        className="text-secondary font-size-14 fw-bold"
                      >
                        {t("messages.register_now", "Register Now")}
                      </Link>
                    </div>

                    <Link href="/admin/login" className="font-size-14 fw-bold">
                      {t("messages.admin_login", "Admin / Staff Login")}
                    </Link>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PatientLoginPage() {
  return (
    <Suspense fallback={<div className="min-vh-100 d-flex align-items-center justify-content-center">Loading...</div>}>
      <PatientLoginForm />
    </Suspense>
  );
}
