"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

export default function AdminAuthClient({
  mode,
  token,
  logoUrl,
  siteName,
}: {
  mode: "login" | "forgot" | "reset" | "2fa";
  token?: string;
  logoUrl: string;
  siteName: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [code, setCode] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const action =
        mode === "login"
          ? "login"
          : mode === "forgot"
          ? "forgot-send"
          : mode === "reset"
          ? "forgot-reset"
          : "2fa-verify";
      const payload =
        mode === "login"
          ? { email, password }
          : mode === "forgot"
          ? { email }
          : mode === "reset"
          ? { token, password, password_confirmation: passwordConfirm }
          : { code };

      const res = await fetch(`/api/auth/admin/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Authentication failed.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Success!");
      if (json?.data?.redirect) {
        router.push(json.data.redirect);
        router.refresh();
      }
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="account-section">
      <div className="account-area">
        <ul className="bg-bubbles">
          {Array.from({ length: 10 }).map((_, i) => (
            <li key={i} />
          ))}
        </ul>

        <div className="account-wrapper" style={{ maxWidth: "100%" }}>
          <div className="account-header">
            <div className="site-logo">
              <img src={logoUrl} alt={siteName} />
            </div>
            <span className="inner-title">👋</span>
            <h6 className="sub-title">
              {mode === "login" ? (
                <>
                  Welcome To <span>{siteName} Admin</span>
                </>
              ) : mode === "forgot" ? (
                <>
                  Forgot <span>Password</span>
                </>
              ) : mode === "reset" ? (
                <>
                  Reset <span>Password</span>
                </>
              ) : (
                <>
                  Google <span>2FA Verify</span>
                </>
              )}
            </h6>
          </div>

          <form className="account-form" onSubmit={handleSubmit}>
            {(mode === "login" || mode === "forgot") && (
              <div className="form-group">
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                />
                <label>Email Address</label>
              </div>
            )}

            {(mode === "login" || mode === "reset") && (
              <div className="form-group show_hide_password">
                <input
                  type={showPass ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="show-pass"
                  onClick={() => setShowPass((v) => !v)}
                >
                  <i className={`fa ${showPass ? "fa-eye" : "fa-eye-slash"}`} aria-hidden="true" />
                </button>
                <label>{mode === "reset" ? "New Password" : "Password"}</label>
              </div>
            )}

            {mode === "reset" && (
              <div className="form-group show_hide_password">
                <input
                  type={showPass ? "text" : "password"}
                  required
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                />
                <label>Confirm Password</label>
              </div>
            )}

            {mode === "2fa" && (
              <div className="form-group">
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  style={{ textAlign: "center", letterSpacing: "6px", fontSize: "18px" }}
                />
                <label>6-Digit 2FA Code</label>
              </div>
            )}

            {mode === "login" && (
              <div className="form-group">
                <div className="forgot-item">
                  <p>
                    <Link href="/admin/password/forgot" className="text--base">
                      Forgot Password?
                    </Link>
                  </p>
                </div>
              </div>
            )}

            <button type="submit" disabled={loading} className="btn--base w-100 btn-loading">
              {loading
                ? "Please wait..."
                : mode === "login"
                ? "Login"
                : mode === "forgot"
                ? "Send Reset Link"
                : mode === "reset"
                ? "Update Password"
                : "Verify"}
            </button>

            {mode !== "login" && (
              <div className="text-center mt-3">
                <Link href="/admin/login" className="small text--base">
                  Back to Admin Login
                </Link>
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
