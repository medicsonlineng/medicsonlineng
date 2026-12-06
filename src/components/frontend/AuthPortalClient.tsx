"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import OtpInputs, { OtpResendResult } from "@/components/shared/OtpInputs";
import { useI18n } from "@/components/shared/I18nContext";

export function PortalLoginRegisterClient({
  portal,
  initialTab = "login",
  registrationEnabled = true,
  agreePolicy = false,
  securePassword = false,
  redirectTo,
}: {
  portal: "user" | "hospital";
  initialTab?: "login" | "register";
  registrationEnabled?: boolean;
  agreePolicy?: boolean;
  securePassword?: boolean;
  redirectTo?: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [tab, setTab] = useState<"login" | "register">(
    !registrationEnabled ? "login" : initialTab
  );
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  // Login state
  const [credentials, setCredentials] = useState("");
  const [password, setPassword] = useState("");

  // Register state
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [agree, setAgree] = useState(false);

  const apiBase = portal === "hospital" ? "/api/auth/hospital" : "/api/auth/user";
  const forgotHref = portal === "hospital" ? "/hospitals/password/forgot" : "/password/forgot";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credentials, password, redirect: redirectTo }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Login failed. Please try again."));
        return;
      }
      if (json?.data?.emailSent === false) {
        toast.warning(json?.message?.success?.[0] || t("Please verify your email address."));
      } else {
        toast.success(json?.message?.success?.[0] || t("Login successful!"));
      }
      const nextDest =
        json?.data?.redirect ||
        (portal === "hospital" ? "/hospitals/dashboard" : "/user/dashboard");
      router.push(nextDest);
      router.refresh();
    } catch {
      toast.error(t("Network error. Please check your connection and try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (agreePolicy && !agree) {
      toast.error(t("You must agree to the Terms & Privacy Policy."));
      return;
    }
    setLoading(true);
    try {
      const payload =
        portal === "hospital"
          ? { hospital_name: hospitalName, email: regEmail, password: regPassword, agree, redirect: redirectTo }
          : { firstname, lastname, email: regEmail, password: regPassword, agree, redirect: redirectTo };
      const res = await fetch(`${apiBase}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Registration failed. Please try again."));
        return;
      }
      if (json?.data?.emailSent === false) {
        toast.warning(json?.message?.success?.[0] || t("Registration successful! Please click Resend Code."));
      } else {
        toast.success(json?.message?.success?.[0] || t("Registration successful!"));
      }
      const nextDest =
        json?.data?.redirect ||
        (portal === "hospital" ? "/hospitals/dashboard" : "/user/dashboard");
      router.push(nextDest);
      router.refresh();
    } catch {
      toast.error(t("Network error. Please check your connection and try again."));
    } finally {
      setLoading(false);
    }
  };

  const heading =
    portal === "hospital"
      ? tab === "login"
        ? t("Login as Hospital")
        : t("Join as Hospital")
      : tab === "login"
      ? t("Log in and Stay Connected")
      : t("Register for an Account Today");

  return (
    <section
      className={`register-section ${portal === "hospital" ? "hospital-account" : ""} bg-overlay-account bg_img`}
      style={{
        backgroundImage: "url(/frontend/images/banner/account-bg.webp)",
      }}
    >
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-xl-6 col-lg-7 col-md-9">
            <div className="register-form">
              <div className="login-form">
                <div className="login-header-top">
                  <h3 className="title">{heading}</h3>
                </div>

                {registrationEnabled && (
                  <div className="form-hader d-flex justify-content-between">
                    <div className="login-button">
                      <button
                        type="button"
                        onClick={() => setTab("login")}
                        className={`btn login-btn ${tab === "login" ? "active" : ""}`}
                      >
                        {t("Login")}
                      </button>
                    </div>
                    <div className="register-button">
                      <button
                        type="button"
                        onClick={() => setTab("register")}
                        className={`btn register-btn ${tab === "register" ? "active" : ""}`}
                      >
                        {t("Registration")}
                      </button>
                    </div>
                  </div>
                )}

                {!registrationEnabled && (
                  <>
                    <div className="form-hader d-flex justify-content-between">
                      <div className="login-button" style={{ width: "100%" }}>
                        <button type="button" className="btn login-btn active w-100">
                          {t("Login")}
                        </button>
                      </div>
                    </div>
                    {initialTab === "register" && (
                      <div className="alert alert-warning small mt-3 mb-0">
                        {t("Registration Option Currently Off")}
                      </div>
                    )}
                  </>
                )}

                {tab === "login" ? (
                  <form className="account-form" id="login" onSubmit={handleLogin}>
                    <div className="login-information pt-30">
                      <div className="row mb-10-none">
                        <div className="col-lg-12 form-group mb-10">
                          <label>{t("Enter Email")}</label>
                          <input
                            type="text"
                            className="form-control form--control"
                            required
                            value={credentials}
                            onChange={(e) => setCredentials(e.target.value)}
                            placeholder={t("Enter Email...")}
                          />
                        </div>
                        <div className="col-lg-12 form-group show_hide_password mb-10">
                          <label>{t("Enter Password")}</label>
                          <input
                            type={showPass ? "text" : "password"}
                            className="form-control form--control"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={t("Enter Password...")}
                          />
                          <a
                            href="#0"
                            className="show-pass"
                            onClick={(e) => {
                              e.preventDefault();
                              setShowPass((v) => !v);
                            }}
                          >
                            <i className={`fa ${showPass ? "fa-eye" : "fa-eye-slash"}`} aria-hidden="true" />
                          </a>
                        </div>
                        <div className="col-lg-12 form-group">
                          <div className="forgot-item text-end">
                            <label>
                              <Link href={forgotHref} className="text--base">
                                {t("Forgot Password?")}
                              </Link>
                            </label>
                          </div>
                        </div>
                        <div className="col-lg-12 form-group text-center">
                          <button type="submit" className="btn--base w-100" disabled={loading}>
                            {loading ? t("Signing in...") : t("Login Now")}
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                ) : (
                  <form id="register" onSubmit={handleRegister}>
                    <div className="personal-account pt-30 select-account">
                      <div className="row">
                        {portal === "hospital" ? (
                          <div className="col-lg-12 form-group">
                            <label>{t("Hospital Name")}</label>
                            <input
                              type="text"
                              className="form-control form--control"
                              required
                              value={hospitalName}
                              onChange={(e) => setHospitalName(e.target.value)}
                              placeholder={t("Hospital Name")}
                            />
                          </div>
                        ) : (
                          <>
                            <div className="col-lg-6 col-md-6 form-group">
                              <label>{t("First Name")}</label>
                              <input
                                type="text"
                                className="form-control form--control"
                                required
                                value={firstname}
                                onChange={(e) => setFirstname(e.target.value)}
                                placeholder={t("First Name")}
                              />
                            </div>
                            <div className="col-lg-6 col-md-6 form-group">
                              <label>{t("Last Name")}</label>
                              <input
                                type="text"
                                className="form-control form--control"
                                value={lastname}
                                onChange={(e) => setLastname(e.target.value)}
                                placeholder={t("Last Name")}
                              />
                            </div>
                          </>
                        )}
                        <div className={`${portal === "hospital" ? "col-lg-12" : "col-lg-6"} form-group`}>
                          <label>{t("Email Address")}</label>
                          <input
                            type="email"
                            className="form-control form--control"
                            required
                            value={regEmail}
                            onChange={(e) => setRegEmail(e.target.value)}
                            placeholder={t("Email")}
                          />
                        </div>
                        <div className={`${portal === "hospital" ? "col-lg-12" : "col-lg-6"} form-group show_hide_password-2`}>
                          <label>{portal === "hospital" ? t("Enter Password") : t("Password")}</label>
                          <input
                            type={showPass ? "text" : "password"}
                            className="form-control form--control"
                            required
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder={t("Password")}
                          />
                          <a
                            href="#0"
                            className="show-pass-2"
                            onClick={(e) => {
                              e.preventDefault();
                              setShowPass((v) => !v);
                            }}
                          >
                            <i className={`fa ${showPass ? "fa-eye" : "fa-eye-slash"}`} aria-hidden="true" />
                          </a>
                          {securePassword && (
                            <small className="text-muted d-block mt-1" style={{ fontSize: "11px" }}>
                              {t("Min 8 chars with uppercase, lowercase, number & symbol.")}
                            </small>
                          )}
                        </div>
                        {agreePolicy && (
                          <div className="col-lg-12 form-group">
                            <div className="custom-check-group">
                              <input
                                type="checkbox"
                                id={`${portal}-agree-level-1`}
                                checked={agree}
                                onChange={(e) => setAgree(e.target.checked)}
                              />
                              <label htmlFor={`${portal}-agree-level-1`} className="mb-0">
                                {t("I have read agreed with the")}{" "}
                                <Link href="/link/privacy-policy" className="text--base">
                                  {t("Terms & Conditions")}
                                </Link>
                              </label>
                            </div>
                          </div>
                        )}
                        <div className="col-lg-12 form-group text-center">
                          <button type="submit" className="btn--base w-100" disabled={loading}>
                            {loading ? t("Registering...") : t("Register Now")}
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PortalForgotResetClient({
  portal,
  mode,
  token,
  email,
  logoUrl,
  initialCooldownSeconds,
  redirectTo,
}: {
  portal: "user" | "hospital";
  mode: "forgot" | "verify-forgot" | "reset" | "verify-mail" | "verify-2fa";
  token?: string;
  email?: string;
  logoUrl: string;
  initialCooldownSeconds?: number;
  redirectTo?: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [credentials, setCredentials] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [cooldownSync, setCooldownSync] = useState<{ seconds: number; seq: number } | null>(null);

  const apiBase = portal === "hospital" ? "/api/auth/hospital" : "/api/auth/user";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      (mode === "verify-forgot" || mode === "verify-mail" || mode === "verify-2fa") &&
      code.replace(/\D/g, "").length < 6
    ) {
      toast.error(t("Please enter the complete 6-digit verification code."));
      return;
    }
    setLoading(true);
    try {
      const actionMap = {
        forgot: "forgot-send",
        "verify-forgot": "forgot-verify",
        reset: "forgot-reset",
        "verify-mail": "mail-verify",
        "verify-2fa": "2fa-verify",
      };
      const payload =
        mode === "forgot"
          ? { credentials }
          : mode === "reset"
          ? { token, password, password_confirmation: passwordConfirm }
          : mode === "verify-mail"
          ? { token, code, redirect: redirectTo }
          : { token, code };

      const res = await fetch(`${apiBase}/${actionMap[mode]}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Action failed."));
        if (json?.data?.expired) {
          setCode("");
          setCooldownSync((prev) => ({ seconds: 0, seq: (prev?.seq || 0) + 1 }));
        }
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Success!"));
      if (json?.data?.redirect) {
        router.push(json.data.redirect);
        router.refresh();
      }
    } catch {
      toast.error(t("Network error. Please check your connection and try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async (): Promise<OtpResendResult> => {
    const endpoint = mode === "verify-mail" ? `${apiBase}/mail-resend` : `${apiBase}/forgot-resend`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();
      if (res.ok) {
        if (json?.data?.redirect) {
          toast.success(json?.message?.success?.[0] || t("Already verified!"));
          router.push(json.data.redirect);
          router.refresh();
          return { ok: true, waitTime: 0 };
        }
        toast.success(json?.message?.success?.[0] || t("Verification code resent!"));
        setCode("");
        return {
          ok: true,
          waitTime: typeof json?.data?.wait_time === "number" ? json.data.wait_time : 60,
        };
      }
      toast.error(json?.message?.error?.[0] || t("Could not resend."));
      const waitTime = typeof json?.data?.wait_time === "number" ? json.data.wait_time : undefined;
      return { ok: false, waitTime };
    } catch {
      toast.error(t("Network error while resending code."));
      return { ok: false };
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch(`${apiBase}/logout`, { method: "POST" });
      router.push(portal === "hospital" ? "/hospitals/login" : "/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const titles: Record<typeof mode, string> = {
    forgot: t("Forgot Password"),
    "verify-forgot": t("Verify OTP Code"),
    reset: t("Reset Your Password"),
    "verify-mail": t("Please enter the code"),
    "verify-2fa": t("Google 2FA Verification"),
  };

  const loginHref = portal === "hospital" ? "/hospitals/login" : "/login";

  return (
    <section className="forgot-password-section ptb-80">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-xxl-5 col-xl-6 col-lg-7">
            <div
              className="forgot-password-area"
              style={{
                background: "#fcfcfc",
                padding: "40px",
                borderRadius: "10px",
                boxShadow: "rgba(0,0,0,0.15) 0px 3px 7px 0px",
              }}
            >
              <div className="text-center mb-4">
                <Link href="/">
                  <img src={logoUrl} alt="Logo" style={{ maxWidth: "150px" }} />
                </Link>
                <h3 className="title mt-3">{titles[mode]}</h3>
                {mode === "verify-mail" && (
                  <p className="text-muted small mt-2 mb-0">
                    {t("We sent a 6 digit code here")}{" "}
                    {email ? <strong>{email}</strong> : t("to your email address")}
                  </p>
                )}
                {mode === "verify-2fa" && (
                  <p className="text-muted small mt-2 mb-0">
                    {t("Please enter the 6-digit code from your Google Authenticator app.")}
                  </p>
                )}
              </div>

              <form onSubmit={handleSubmit}>
                {mode === "forgot" && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold">{t("Email or Username")} *</label>
                    <input
                      type="text"
                      className="form--control"
                      required
                      value={credentials}
                      onChange={(e) => setCredentials(e.target.value)}
                      placeholder="Enter your email or username"
                    />
                  </div>
                )}

                {(mode === "verify-forgot" || mode === "verify-mail" || mode === "verify-2fa") && (
                  <div className="mb-4">
                    <OtpInputs
                      value={code}
                      onChange={setCode}
                      onResend={mode !== "verify-2fa" ? handleResend : undefined}
                      initialCooldownSeconds={initialCooldownSeconds}
                      cooldownSync={cooldownSync}
                    />
                  </div>
                )}

                {mode === "reset" && (
                  <>
                    <div className="mb-3">
                      <label className="form-label fw-semibold">New Password *</label>
                      <input
                        type="password"
                        className="form--control"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </div>
                    <div className="mb-3">
                      <label className="form-label fw-semibold">Confirm Password *</label>
                      <input
                        type="password"
                        className="form--control"
                        required
                        value={passwordConfirm}
                        onChange={(e) => setPasswordConfirm(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <button type="submit" className="btn--base w-100 mt-2" disabled={loading}>
                  {loading ? t("Processing...") : t("Submit")}
                </button>
                <div className="text-center mt-3 d-flex flex-column gap-1">
                  {mode === "verify-mail" ? (
                    <span className="small text-muted">
                      {t("Wrong email address?")}{" "}
                      <button
                        type="button"
                        onClick={handleSignOut}
                        disabled={signingOut}
                        className="btn btn-link text--base fw-semibold p-0 align-baseline small"
                      >
                        {signingOut ? t("Signing out...") : t("Sign Out")}
                      </button>
                    </span>
                  ) : (
                    <span className="small text-muted">
                      {t("Already Have An Account?")}{" "}
                      <Link href={loginHref} className="text--base fw-semibold">
                        {t("Login Now")}
                      </Link>
                    </span>
                  )}
                  <Link href="/" className="text--base small fw-semibold">
                    {t("Back To Home Page")}
                  </Link>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
