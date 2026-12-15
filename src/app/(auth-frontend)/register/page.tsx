"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { appendRedirectParam, sanitizeRedirectPath } from "@/lib/redirect";

type SignupRole = "user" | "vendor" | "doctor" | "pharma";

function PatientRegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { branding, theme, refreshAuth, flags } = useApp();
  const redirectParam = sanitizeRedirectPath(
    searchParams.get("redirect") || searchParams.get("next") || searchParams.get("intended"),
    "/"
  );

  const [role, setRole] = useState<SignupRole>("user");
  const [clinics, setClinics] = useState<Array<{ id: number; name: string }>>([]);
  const [specializations, setSpecializations] = useState<Array<{ id: number; name: string }>>([]);
  const [countries, setCountries] = useState<Array<{ id: number; name: string }>>([]);
  const [states, setStates] = useState<Array<{ id: number; name: string }>>([]);
  const [cities, setCities] = useState<Array<{ id: number; name: string }>>([]);
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
    gender: "male",
    date_of_birth: "",
    clinic_id: "",
    clinic_name: "",
    clinic_specialty: "",
    clinic_specialty_id: "",
    clinic_country: "",
    clinic_state: "",
    clinic_city: "",
    clinic_address: "",
    clinic_contact_number: "",
    experience: "",
    address: "",
    password: "",
    confirm_password: "",
  });
  const [availabilityMsg, setAvailabilityMsg] = useState<{
    email?: string;
    mobile?: string;
  }>({});
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [pendingApproval, setPendingApproval] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const qRole = new URLSearchParams(window.location.search).get("role")?.toLowerCase();
      if (qRole === "vendor" || qRole === "doctor" || qRole === "pharma" || qRole === "user") {
        setRole(qRole);
      }
    }
    fetch("/api/auth/check-availability?clinics=1")
      .then((r) => r.json())
      .then((d) => {
        if (d.status && Array.isArray(d.clinics)) {
          setClinics(d.clinics);
        }
      })
      .catch(() => undefined);

    fetch("/api/auth/check-availability?meta=1")
      .then((r) => r.json())
      .then((d) => {
        if (d.status) {
          if (Array.isArray(d.specializations)) setSpecializations(d.specializations);
          if (Array.isArray(d.countries)) {
            setCountries(d.countries);
            const ng = d.countries.find((c: { id: number; name: string }) => /nigeria/i.test(c.name));
            if (ng) {
              setForm((prev) => ({ ...prev, clinic_country: prev.clinic_country || String(ng.id) }));
            }
          }
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!form.clinic_country) {
      setStates([]);
      return;
    }
    fetch(`/api/auth/check-availability?meta=1&country_id=${form.clinic_country}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status && Array.isArray(d.states)) setStates(d.states);
      })
      .catch(() => undefined);
  }, [form.clinic_country]);

  useEffect(() => {
    if (!form.clinic_state) {
      setCities([]);
      return;
    }
    fetch(`/api/auth/check-availability?meta=1&country_id=${form.clinic_country}&state_id=${form.clinic_state}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status && Array.isArray(d.cities)) setCities(d.cities);
      })
      .catch(() => undefined);
  }, [form.clinic_country, form.clinic_state]);

  const checkFieldAvailability = async (field: "email" | "mobile", val: string) => {
    const clean = val.trim();
    if (!clean) {
      setAvailabilityMsg((prev) => ({ ...prev, [field]: undefined }));
      return;
    }
    try {
      const res = await fetch("/api/auth/check-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: clean }),
      });
      const d = await res.json();
      if (field === "email" && d.email_available === false) {
        setAvailabilityMsg((prev) => ({ ...prev, email: "This email is already registered." }));
      } else if (field === "mobile" && d.mobile_available === false) {
        setAvailabilityMsg((prev) => ({ ...prev, mobile: "This phone number is already registered." }));
      } else {
        setAvailabilityMsg((prev) => ({ ...prev, [field]: undefined }));
      }
    } catch {
      // ignore offline check
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (form.password !== form.confirm_password) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    if (availabilityMsg.email || availabilityMsg.mobile) {
      setErrorMsg(availabilityMsg.email || availabilityMsg.mobile || "Duplicate contact details.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          user_type: role,
          clinic_id: form.clinic_id ? Number(form.clinic_id) : undefined,
          redirect_to: redirectParam,
        }),
      });
      const data = await res.json();
      if (!data.status) {
        setErrorMsg(data.message || "Registration failed.");
        return;
      }
      if (data.pending_verification) {
        setPendingApproval(true);
        toast.success(data.message || "Partner application submitted for verification.");
        return;
      }
      await refreshAuth();
      toast.success("Account created! Welcome to MedicsOnline.");
      router.push(data.redirect || redirectParam || "/");
      router.refresh();
    } catch {
      setErrorMsg("Unable to register right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const roleTabs: Array<{ key: SignupRole; label: string; icon: string; show: boolean }> = [
    { key: "user", label: "Patient", icon: "ph-user", show: true },
    { key: "vendor", label: "Clinic Admin", icon: "ph-hospital", show: flags.multiVendor },
    { key: "doctor", label: "Doctor", icon: "ph-stethoscope", show: true },
    { key: "pharma", label: "Pharmacist", icon: "ph-pill", show: flags.pharmaActive },
  ];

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
        <div className="row h-100 min-vh-100 align-items-center justify-content-center justify-content-lg-start">
          <div className="col-xl-6 col-lg-7 col-md-8 my-5">
            <div className="auth-card">
              <div className="text-center mb-4">
                <Link href="/" className="navbar-brand text-primary">
                  <img
                    src={theme === "dark" ? branding.dark_logo : branding.logo}
                    height={46}
                    alt={branding.app_name}
                  />
                </Link>
                <h5 className="mt-3 mb-1">
                  {role === "user"
                    ? "Create Patient Account"
                    : role === "vendor"
                    ? "Clinic Partner Registration"
                    : role === "doctor"
                    ? "Join as a Medical Doctor"
                    : "Pharmacist Onboarding"}
                </h5>
                <p className="text-body font-size-14 mb-0">
                  {role === "user"
                    ? "Book appointments and track your care effortlessly"
                    : "Partner accounts are reviewed and verified by MedicsOnline Admin"}
                </p>
              </div>

              {pendingApproval ? (
                <div className="text-center py-3">
                  <div className="mb-3 text-success fs-1">
                    <i className="ph-fill ph-check-circle" />
                  </div>
                  <h5 className="fw-bold mb-2">Application Submitted!</h5>
                  <p className="text-body font-size-14 mb-4">
                    Thank you for registering as a{" "}
                    <strong className="text-capitalize">{role === "vendor" ? "Clinic Admin" : role}</strong>.
                    Your profile is currently pending administrator verification. Once verified, you can sign in to your management portal.
                  </p>
                  <div className="d-flex justify-content-center gap-2 flex-wrap">
                    <Link href="/admin/login" className="btn btn-primary px-4">
                      Go to Staff Portal Login
                    </Link>
                    <Link href="/" className="btn btn-outline-secondary px-4">
                      Back to Home
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {/* Role Selector Pills */}
                  <div className="d-flex flex-wrap justify-content-center gap-2 mb-4" role="tablist">
                    {roleTabs
                      .filter((rt) => rt.show)
                      .map((rt) => {
                        const active = role === rt.key;
                        return (
                          <button
                            key={rt.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                              setRole(rt.key);
                              setErrorMsg("");
                            }}
                            className={`btn btn-sm py-2 px-3 rounded-pill d-inline-flex align-items-center gap-1 fw-semibold ${
                              active ? "btn-primary text-white shadow-sm" : "btn-outline-secondary"
                            }`}
                          >
                            <i className={`ph ${rt.icon}`} /> {rt.label}
                          </button>
                        );
                      })}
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
                          <span className="input-group-text">
                            <i className="ph ph-user" />
                          </span>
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
                          <span className="input-group-text">
                            <i className="ph ph-user" />
                          </span>
                        </div>
                      </div>

                      <div className="col-12">
                        <div className="input-group custom-input-group">
                          <input
                            type="email"
                            className="form-control"
                            placeholder="Email Address"
                            value={form.email}
                            onChange={(e) => {
                              setForm({ ...form, email: e.target.value });
                              setAvailabilityMsg((prev) => ({ ...prev, email: undefined }));
                            }}
                            onBlur={(e) => checkFieldAvailability("email", e.target.value)}
                            required
                          />
                          <span className="input-group-text">
                            <i className="ph ph-envelope-simple" />
                          </span>
                        </div>
                        {availabilityMsg.email && (
                          <small className="text-danger">{availabilityMsg.email}</small>
                        )}
                      </div>

                      <div className="col-sm-7">
                        <div className="input-group custom-input-group">
                          <input
                            type="tel"
                            className="form-control"
                            placeholder="Mobile Number (+234...)"
                            value={form.mobile}
                            onChange={(e) => {
                              setForm({ ...form, mobile: e.target.value });
                              setAvailabilityMsg((prev) => ({ ...prev, mobile: undefined }));
                            }}
                            onBlur={(e) => checkFieldAvailability("mobile", e.target.value)}
                            required
                          />
                          <span className="input-group-text">
                            <i className="ph ph-phone" />
                          </span>
                        </div>
                        {availabilityMsg.mobile && (
                          <small className="text-danger">{availabilityMsg.mobile}</small>
                        )}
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

                      {(role === "doctor" || role === "pharma") && (
                        <div className="col-12">
                          <select
                            className="form-select"
                            value={form.clinic_id}
                            onChange={(e) => setForm({ ...form, clinic_id: e.target.value })}
                            required
                          >
                            <option value="">Select Hospital / Clinic *</option>
                            {clinics.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {role === "doctor" && (
                        <div className="col-12">
                          <input
                            type="text"
                            className="form-control"
                            placeholder="Qualification & Experience (e.g. MBBS, FWACP — 8 Years)"
                            value={form.experience}
                            onChange={(e) => setForm({ ...form, experience: e.target.value })}
                          />
                        </div>
                      )}

                      {role === "vendor" && (
                        <>
                          <div className="col-12">
                            <div className="small fw-semibold text-primary text-uppercase mt-1">
                              Hospital / Clinic Details
                            </div>
                          </div>
                          <div className="col-sm-6">
                            <input
                              type="text"
                              className="form-control"
                              placeholder="Hospital / Clinic Name"
                              value={form.clinic_name}
                              onChange={(e) => setForm({ ...form, clinic_name: e.target.value })}
                              required
                            />
                          </div>
                          <div className="col-sm-6">
                            {specializations.length > 0 ? (
                              <select
                                className="form-select"
                                value={form.clinic_specialty_id}
                                onChange={(e) => {
                                  const selected = specializations.find(
                                    (s) => String(s.id) === e.target.value
                                  );
                                  setForm({
                                    ...form,
                                    clinic_specialty_id: e.target.value,
                                    clinic_specialty: selected?.name || "",
                                  });
                                }}
                                required
                              >
                                <option value="">Select Primary Specialty</option>
                                {specializations.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Primary Specialty (e.g. Cardiology)"
                                value={form.clinic_specialty}
                                onChange={(e) => setForm({ ...form, clinic_specialty: e.target.value })}
                              />
                            )}
                          </div>
                          <div className="col-sm-4">
                            <select
                              className="form-select"
                              value={form.clinic_country}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  clinic_country: e.target.value,
                                  clinic_state: "",
                                  clinic_city: "",
                                })
                              }
                            >
                              <option value="">Country</option>
                              {countries.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-sm-4">
                            <select
                              className="form-select"
                              value={form.clinic_state}
                              onChange={(e) =>
                                setForm({ ...form, clinic_state: e.target.value, clinic_city: "" })
                              }
                            >
                              <option value="">State</option>
                              {states.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-sm-4">
                            <select
                              className="form-select"
                              value={form.clinic_city}
                              onChange={(e) => setForm({ ...form, clinic_city: e.target.value })}
                            >
                              <option value="">City</option>
                              {cities.map((ct) => (
                                <option key={ct.id} value={ct.id}>
                                  {ct.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-sm-6">
                            <input
                              type="text"
                              className="form-control"
                              placeholder="Clinic Address"
                              value={form.clinic_address}
                              onChange={(e) => setForm({ ...form, clinic_address: e.target.value })}
                              required
                            />
                          </div>
                          <div className="col-sm-6">
                            <input
                              type="tel"
                              className="form-control"
                              placeholder="Clinic Contact Number"
                              value={form.clinic_contact_number}
                              onChange={(e) =>
                                setForm({ ...form, clinic_contact_number: e.target.value })
                              }
                            />
                          </div>
                        </>
                      )}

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
                          <span className="input-group-text">
                            <i className="ph ph-lock" />
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn btn-secondary w-100 mt-4"
                    >
                      {submitting
                        ? "Creating account..."
                        : role === "user"
                        ? "Sign Up"
                        : "Submit Application"}
                    </button>

                    <div className="text-center mt-4 font-size-14">
                      <span className="text-body">Already have an account? </span>
                      <Link
                        href={
                          role === "user"
                            ? appendRedirectParam("/login", redirectParam)
                            : "/admin/login"
                        }
                        className="text-secondary fw-bold"
                      >
                        Sign In
                      </Link>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PatientRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-vh-100 d-flex align-items-center justify-content-center">
          Loading...
        </div>
      }
    >
      <PatientRegisterForm />
    </Suspense>
  );
}
