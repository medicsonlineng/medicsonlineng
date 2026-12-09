"use client";

import React, { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { useApp } from "@/components/providers/AppProvider";
import { LocationPickerMap } from "@/components/common/LocationPickerMap";

interface GeoOption {
  id: number;
  name: string;
  country_id?: number;
  state_id?: number;
}

export default function StaffMyProfilePage() {
  const { user, refreshAuth, hasRole } = useApp();
  const isDoctor = hasRole("doctor");
  const isAdminOrVendor = hasRole(["admin", "demo_admin", "vendor"]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sigInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"info" | "password" | "bank" | "google">("info");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [countries, setCountries] = useState<GeoOption[]>([]);
  const [states, setStates] = useState<GeoOption[]>([]);
  const [cities, setCities] = useState<GeoOption[]>([]);

  const [profile, setProfile] = useState({
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
    gender: "male",
    date_of_birth: "",
    address: "",
    country: "160",
    state: "",
    city: "",
    pincode: "",
    latitude: "",
    longitude: "",
    show_in_calender: 1,
    profile_image: "/img/avatar/avatar.webp",
    has_custom_photo: false,
    about_self: "",
    expert: "",
    experience: "",
    signature: "",
    facebook_link: "",
    instagram_link: "",
    twitter_link: "",
    dribbble_link: "",
  });

  const [pwd, setPwd] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [bank, setBank] = useState({
    payout_method: "bank_transfer",
    bank_name: "",
    account_number: "",
    account_name: "",
    bank_code: "",
    payout_notes: "",
  });
  const [googleStatus, setGoogleStatus] = useState<{
    connected: boolean;
    calendar_scope_missing: boolean;
    has_client_config: boolean;
    google_email?: string | null;
  }>({ connected: false, calendar_scope_missing: false, has_client_config: false, google_email: null });
  const [meetInviteEmail, setMeetInviteEmail] = useState("");
  const [savingInviteEmail, setSavingInviteEmail] = useState(false);
  const [googleOAuthError, setGoogleOAuthError] = useState<string>("");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/backend/profile", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/backend/telemed/google", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([profRes, gRes]) => {
        if (profRes?.status && profRes.data) {
          const d = profRes.data;
          setProfile({
            first_name: String(d.first_name || ""),
            last_name: String(d.last_name || ""),
            email: String(d.email || ""),
            mobile: String(d.mobile || ""),
            gender: String(d.gender || "male"),
            date_of_birth: String(d.date_of_birth || ""),
            address: String(d.address || ""),
            country: String(d.country || "160"),
            state: String(d.state || ""),
            city: String(d.city || ""),
            pincode: String(d.pincode || ""),
            latitude: String(d.latitude || ""),
            longitude: String(d.longitude || ""),
            show_in_calender: Number(d.show_in_calender ?? 1),
            profile_image: String(d.profile_image || "/img/avatar/avatar.webp"),
            has_custom_photo: Boolean(d.has_custom_photo),
            about_self: String(d.about_self || ""),
            expert: String(d.expert || ""),
            experience: String(d.experience || ""),
            signature: String(d.signature || ""),
            facebook_link: String(d.facebook_link || ""),
            instagram_link: String(d.instagram_link || ""),
            twitter_link: String(d.twitter_link || ""),
            dribbble_link: String(d.dribbble_link || ""),
          });
          setBank({
            payout_method: String(d.payout_method || "bank_transfer"),
            bank_name: String(d.bank_name || ""),
            account_number: String(d.account_number || ""),
            account_name: String(d.account_name || ""),
            bank_code: String(d.bank_code || ""),
            payout_notes: String(d.payout_notes || ""),
          });
          setMeetInviteEmail(String(d.google_meet_invite_email || ""));
          setCountries(profRes.options?.countries || []);
          setStates(profRes.options?.states || []);
          setCities(profRes.options?.cities || []);
        }
        if (gRes?.status) {
          setGoogleStatus({
            connected: Boolean(gRes.connected),
            calendar_scope_missing: Boolean(gRes.calendar_scope_missing),
            has_client_config: Boolean(gRes.has_client_config),
            google_email: gRes.google_email || null,
          });
        }
      })
      .finally(() => setLoading(false));

    if (typeof window !== "undefined") {
      const qs = new URLSearchParams(window.location.search);
      const tabParam = qs.get("tab");
      if (tabParam === "google" || tabParam === "password" || tabParam === "bank" || tabParam === "info") {
        setActiveTab(tabParam);
      }
      if (qs.get("google_connected") === "1") {
        setActiveTab("google");
        setGoogleOAuthError("");
        toast.success("Google Calendar connected for Google Meet consultations!");
      } else if (qs.get("google_error") === "missing_credentials") {
        setActiveTab("google");
        setGoogleOAuthError("missing_credentials");
        toast.error("Google OAuth Client ID & Secret are not configured in Admin Telemed Settings yet.");
      } else if (qs.get("google_error") === "missing_calendar_scope") {
        setActiveTab("google");
        setGoogleOAuthError("missing_calendar_scope");
        toast.error("Google Calendar permission was not ticked on the Google consent screen. Click Reconnect and check the Calendar permission box.");
      } else if (qs.get("google_error")) {
        const errCode = String(qs.get("google_error") || "");
        setActiveTab("google");
        setGoogleOAuthError(errCode);
        toast.error(
          errCode === "access_denied"
            ? "Google blocked authorization (unverified / Testing mode restriction)."
            : "Google Calendar authorization failed."
        );
      }
    }
  }, []);

  const filteredStates = states.filter(
    (s) => !profile.country || String(s.country_id || 160) === String(profile.country)
  );
  const filteredCities = cities.filter(
    (c) => !profile.state || String(c.state_id || "") === String(profile.state)
  );

  const handleStateChange = async (nextStateId: string) => {
    setProfile((prev) => ({ ...prev, state: nextStateId, city: "" }));
    if (!nextStateId) return;
    const res = await fetch(`/api/backend/profile?state_id=${encodeURIComponent(nextStateId)}`);
    const d = await res.json();
    if (d.status && Array.isArray(d.cities)) {
      setCities((prev) => {
        const merged = new Map<number, GeoOption>();
        for (const c of prev) merged.set(Number(c.id), c);
        for (const c of d.cities as GeoOption[]) merged.set(Number(c.id), c);
        return Array.from(merged.values());
      });
    }
  };

  const handlePhotoUpload = async (file: File) => {
    const confirm = await Swal.fire({
      title: "Upload profile photo?",
      text: "Your avatar will be updated across dashboards and consultation views.",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, upload it",
    });
    if (!confirm.isConfirmed) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "avatars");
      if (user?.id) {
        fd.append("model_type", "App\\Models\\User");
        fd.append("model_id", String(user.id));
        fd.append("collection_name", "profile_image");
        fd.append("replace", "1");
      }
      const upRes = await fetch("/api/media/upload", { method: "POST", body: fd });
      const upJson = await upRes.json();
      if (!upJson.status || !upJson.data?.url) {
        toast.error(upJson.message || "Photo upload failed.");
        return;
      }

      const saveRes = await fetch("/api/backend/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_photo", profile_image: upJson.data.url }),
      });
      const saveJson = await saveRes.json();
      if (saveJson.status) {
        setProfile((prev) => ({
          ...prev,
          profile_image: saveJson.profile_image || upJson.data.url,
          has_custom_photo: true,
        }));
        await refreshAuth();
        toast.success("Profile photo updated successfully!");
      } else {
        toast.error(saveJson.message || "Could not save profile photo.");
      }
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemovePhoto = async () => {
    const confirm = await Swal.fire({
      title: "Remove profile photo?",
      text: "Your profile will revert to the default MedicsOnline avatar.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#858482",
      confirmButtonText: "Yes, remove it",
    });
    if (!confirm.isConfirmed) return;

    setUploadingPhoto(true);
    try {
      const res = await fetch("/api/backend/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_photo", remove: true }),
      });
      const d = await res.json();
      if (d.status) {
        setProfile((prev) => ({
          ...prev,
          profile_image: "/img/avatar/avatar.webp",
          has_custom_photo: false,
        }));
        await refreshAuth();
        toast.success("Profile photo removed.");
      }
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSignatureUpload = async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "signatures");
    const res = await fetch("/api/backend/upload", { method: "POST", body: fd });
    const d = await res.json();
    if (d.status && d.url) {
      setProfile((prev) => ({ ...prev, signature: d.url }));
      toast.success("Signature uploaded. Click Save Changes to persist.");
    } else {
      toast.error(d.message || "Signature upload failed.");
    }
    if (sigInputRef.current) sigInputRef.current.value = "";
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/backend/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_profile", ...profile }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message || "Personal information updated.");
        await refreshAuth();
      } else {
        toast.error(d.message || "Update failed.");
      }
    } finally {
      setSaving(false);
    }
  };

  const saveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/backend/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_bank_details", ...bank }),
      });
      const d = await res.json();
      if (d.status) toast.success(d.message || "Payout bank details saved.");
      else toast.error(d.message || "Failed to save payout bank details.");
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.new_password !== pwd.confirm_password) {
      toast.error("Passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/backend/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          old_password: pwd.current_password,
          new_password: pwd.new_password,
          confirm_password: pwd.confirm_password,
        }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message || "Password changed.");
        setPwd({ current_password: "", new_password: "", confirm_password: "" });
      } else {
        toast.error(d.message || "Password change failed.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">My Profile</h4>
        <p className="text-muted small mb-0">
          Update your personal details, profile photo, password, and consultation integrations
        </p>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" />
        </div>
      ) : (
        <div className="row g-4">
          {/* Exact PHP ProfileLayout Left Sidebar Navigation */}
          <div className="col-md-4 col-lg-3">
            <div className="card border-0 shadow-sm">
              <div className="card-body d-flex flex-column gap-2">
                <div className="text-center pb-3 mb-2 border-bottom">
                  <img
                    src={profile.profile_image || "/img/avatar/avatar.webp"}
                    alt={user?.full_name || "Profile"}
                    width={76}
                    height={76}
                    className="rounded-circle object-fit-cover border shadow-sm mb-2"
                  />
                  <div className="fw-semibold text-truncate">{user?.full_name}</div>
                  <span className="badge bg-primary-subtle text-primary text-capitalize mt-1">
                    {user?.roles?.[0] || user?.user_type || "staff"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("info")}
                  className={`btn text-start d-flex align-items-center gap-2 ${
                    activeTab === "info" ? "btn-primary" : "btn-outline-light text-body border"
                  }`}
                >
                  <i className="ph ph-user fs-5" />
                  <span>Personal Information</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("password")}
                  className={`btn text-start d-flex align-items-center gap-2 ${
                    activeTab === "password" ? "btn-primary" : "btn-outline-light text-body border"
                  }`}
                >
                  <i className="ph ph-key fs-5" />
                  <span>Change Password</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("bank")}
                  className={`btn text-start d-flex align-items-center gap-2 ${
                    activeTab === "bank" ? "btn-primary" : "btn-outline-light text-body border"
                  }`}
                >
                  <i className="ph ph-bank fs-5" />
                  <span>Payout Bank Account</span>
                </button>
                {(isDoctor || isAdminOrVendor) && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("google")}
                    className={`btn text-start d-flex align-items-center gap-2 ${
                      activeTab === "google" ? "btn-primary" : "btn-outline-light text-body border"
                    }`}
                  >
                    <i className="ph ph-google-logo fs-5" />
                    <span>Google Calendar &amp; Meet</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Panel */}
          <div className="col-md-8 col-lg-9">
            {activeTab === "info" && (
              <form onSubmit={saveProfile} className="card border-0 shadow-sm">
                <div className="card-header bg-transparent fw-bold d-flex align-items-center gap-2 py-3">
                  <i className="ph ph-user text-primary fs-5" />
                  <span>Personal Information</span>
                </div>
                <div className="card-body">
                  <div className="row g-4">
                    {/* Left Form Fields (Exact PHP InformationPage.vue Order) */}
                    <div className="col-lg-8">
                      <div className="row g-3">
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">
                            First Name <span className="text-danger">*</span>
                          </label>
                          <input
                            className="form-control"
                            required
                            value={profile.first_name}
                            onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">
                            Last Name <span className="text-danger">*</span>
                          </label>
                          <input
                            className="form-control"
                            required
                            value={profile.last_name}
                            onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">
                            Email <span className="text-danger">*</span>
                          </label>
                          <input
                            type="email"
                            className="form-control"
                            required
                            value={profile.email}
                            onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Contact Number</label>
                          <input
                            className="form-control"
                            placeholder="+234 800 000 0000"
                            value={profile.mobile}
                            onChange={(e) => setProfile({ ...profile, mobile: e.target.value })}
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Date of Birth</label>
                          <input
                            type="date"
                            className="form-control"
                            value={profile.date_of_birth}
                            onChange={(e) => setProfile({ ...profile, date_of_birth: e.target.value })}
                          />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label small fw-semibold d-block">Gender</label>
                          <div className="d-flex gap-3 pt-2">
                            {(["male", "female", "other"] as const).map((g) => (
                              <label key={g} className="form-check-label d-inline-flex align-items-center gap-1 text-capitalize">
                                <input
                                  type="radio"
                                  className="form-check-input"
                                  name="gender"
                                  value={g}
                                  checked={profile.gender === g}
                                  onChange={() => setProfile({ ...profile, gender: g })}
                                />
                                <span>{g}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="col-12">
                          <LocationPickerMap
                            label="Address & Map Location"
                            height={220}
                            address={profile.address}
                            latitude={profile.latitude}
                            longitude={profile.longitude}
                            countryName={
                              countries.find((c) => String(c.id) === String(profile.country))?.name || "Nigeria"
                            }
                            stateName={states.find((s) => String(s.id) === String(profile.state))?.name || ""}
                            cityName={cities.find((c) => String(c.id) === String(profile.city))?.name || ""}
                            onChangeLocation={(patch) => {
                              setProfile((prev) => ({
                                ...prev,
                                ...(patch.address !== undefined ? { address: patch.address } : {}),
                                ...(patch.latitude !== undefined ? { latitude: patch.latitude } : {}),
                                ...(patch.longitude !== undefined ? { longitude: patch.longitude } : {}),
                                ...(patch.pincode ? { pincode: patch.pincode } : {}),
                                ...(patch.country_id ? { country: String(patch.country_id) } : {}),
                                ...(patch.state_id ? { state: String(patch.state_id) } : {}),
                                ...(patch.city_id ? { city: String(patch.city_id) } : {}),
                              }));
                              if (patch.state_id) {
                                fetch(`/api/backend/profile?state_id=${encodeURIComponent(String(patch.state_id))}`)
                                  .then((r) => r.json())
                                  .then((d) => {
                                    if (d.status && Array.isArray(d.cities)) {
                                      setCities((prev) => {
                                        const merged = new Map<number, GeoOption>();
                                        for (const c of prev) merged.set(Number(c.id), c);
                                        for (const c of d.cities as GeoOption[]) merged.set(Number(c.id), c);
                                        return Array.from(merged.values());
                                      });
                                    }
                                  })
                                  .catch(() => {});
                              }
                            }}
                          />
                        </div>

                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">Country</label>
                          <select
                            className="form-select"
                            value={profile.country}
                            onChange={(e) => setProfile({ ...profile, country: e.target.value, state: "", city: "" })}
                          >
                            <option value="">Select Country</option>
                            {countries.map((c) => (
                              <option key={c.id} value={String(c.id)}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">State</label>
                          <select
                            className="form-select"
                            value={profile.state}
                            onChange={(e) => handleStateChange(e.target.value)}
                          >
                            <option value="">Select State</option>
                            {filteredStates.map((s) => (
                              <option key={s.id} value={String(s.id)}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-md-4">
                          <label className="form-label small fw-semibold">City</label>
                          <select
                            className="form-select"
                            value={profile.city}
                            onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                          >
                            <option value="">Select City</option>
                            {filteredCities.map((c) => (
                              <option key={c.id} value={String(c.id)}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-md-6">
                          <label className="form-label small fw-semibold">Postal Code</label>
                          <input
                            className="form-control"
                            placeholder="e.g. 101233"
                            value={profile.pincode}
                            onChange={(e) => setProfile({ ...profile, pincode: e.target.value })}
                          />
                        </div>

                        {isDoctor && (
                          <div className="col-md-6 d-flex align-items-end pb-2">
                            <label className="form-check-label d-inline-flex align-items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                className="form-check-input"
                                checked={profile.show_in_calender === 1}
                                onChange={(e) =>
                                  setProfile({ ...profile, show_in_calender: e.target.checked ? 1 : 0 })
                                }
                              />
                              <span className="small fw-semibold">Show in Appointment Calendar</span>
                            </label>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Avatar Box (Exact PHP Profile Photo Upload + Remove) */}
                    <div className="col-lg-4 text-center">
                      <div className="p-3 rounded border bg-body-tertiary">
                        <div className="small fw-semibold mb-3 text-muted">Profile Photo</div>
                        <img
                          src={profile.profile_image || "/img/avatar/avatar.webp"}
                          alt="Profile Avatar"
                          width={128}
                          height={128}
                          className="rounded-circle object-fit-cover border shadow-sm mb-3"
                        />
                        <div className="d-flex justify-content-center gap-2 flex-wrap">
                          <input
                            ref={fileInputRef}
                            type="file"
                            id="staffProfilePhotoInput"
                            accept=".jpeg,.jpg,.png,.webp,.gif"
                            className="d-none"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handlePhotoUpload(f);
                            }}
                          />
                          <label
                            htmlFor="staffProfilePhotoInput"
                            className={`btn btn-sm btn-primary ${uploadingPhoto ? "disabled" : ""}`}
                          >
                            <i className="ph ph-upload-simple me-1" />
                            {uploadingPhoto ? "Uploading..." : "Upload"}
                          </label>
                          {profile.has_custom_photo && (
                            <button
                              type="button"
                              disabled={uploadingPhoto}
                              onClick={handleRemovePhoto}
                              className="btn btn-sm btn-danger"
                            >
                              <i className="ph ph-trash me-1" /> Remove
                            </button>
                          )}
                        </div>
                        <small className="text-muted d-block mt-2" style={{ fontSize: 11 }}>
                          Accepted: JPG, PNG, WEBP up to 10MB
                        </small>
                      </div>
                    </div>

                    {/* Doctor / Staff Professional Bio & Signature Section */}
                    <div className="col-12 pt-2 border-top">
                      <h6 className="fw-bold mb-3">
                        {isDoctor ? "Doctor Professional Details & Signature" : "Bio & Social Profile"}
                      </h6>
                      <div className="row g-3">
                        {isDoctor && (
                          <>
                            <div className="col-md-6">
                              <label className="form-label small fw-semibold">Experience / Qualification</label>
                              <input
                                className="form-control"
                                placeholder="e.g. 15 years • MBBS, FWACP"
                                value={profile.experience}
                                onChange={(e) => setProfile({ ...profile, experience: e.target.value })}
                              />
                            </div>
                            <div className="col-md-6">
                              <label className="form-label small fw-semibold">Area of Expertise</label>
                              <input
                                className="form-control"
                                placeholder="e.g. Cardiology & Internal Medicine"
                                value={profile.expert}
                                onChange={(e) => setProfile({ ...profile, expert: e.target.value })}
                              />
                            </div>
                            <div className="col-12">
                              <label className="form-label small fw-semibold">Doctor Signature (Image or Title)</label>
                              <div className="d-flex flex-wrap align-items-center gap-2">
                                <input
                                  className="form-control flex-grow-1"
                                  placeholder="Dr. Signature title or uploaded signature image URL"
                                  value={profile.signature}
                                  onChange={(e) => setProfile({ ...profile, signature: e.target.value })}
                                />
                                <input
                                  ref={sigInputRef}
                                  type="file"
                                  id="doctorSigUpload"
                                  accept="image/*"
                                  className="d-none"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleSignatureUpload(f);
                                  }}
                                />
                                <label htmlFor="doctorSigUpload" className="btn btn-sm btn-outline-primary flex-shrink-0">
                                  <i className="ph ph-signature me-1" /> Upload Signature
                                </label>
                              </div>
                            </div>
                          </>
                        )}
                        <div className="col-12">
                          <label className="form-label small fw-semibold">About / Biography</label>
                          <textarea
                            className="form-control"
                            rows={3}
                            placeholder="Write a short professional bio..."
                            value={profile.about_self}
                            onChange={(e) => setProfile({ ...profile, about_self: e.target.value })}
                          />
                        </div>
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Facebook Link</label>
                          <input
                            className="form-control form-control-sm"
                            placeholder="https://facebook.com/..."
                            value={profile.facebook_link}
                            onChange={(e) => setProfile({ ...profile, facebook_link: e.target.value })}
                          />
                        </div>
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Instagram Link</label>
                          <input
                            className="form-control form-control-sm"
                            placeholder="https://instagram.com/..."
                            value={profile.instagram_link}
                            onChange={(e) => setProfile({ ...profile, instagram_link: e.target.value })}
                          />
                        </div>
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">X / Twitter Link</label>
                          <input
                            className="form-control form-control-sm"
                            placeholder="https://x.com/..."
                            value={profile.twitter_link}
                            onChange={(e) => setProfile({ ...profile, twitter_link: e.target.value })}
                          />
                        </div>
                        <div className="col-md-3">
                          <label className="form-label small fw-semibold">Website / Portfolio</label>
                          <input
                            className="form-control form-control-sm"
                            placeholder="https://..."
                            value={profile.dribbble_link}
                            onChange={(e) => setProfile({ ...profile, dribbble_link: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button type="submit" disabled={saving} className="btn btn-primary px-4">
                        {saving ? "Saving..." : "Submit Changes"}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {activeTab === "password" && (
              <form onSubmit={changePassword} className="card border-0 shadow-sm">
                <div className="card-header bg-transparent fw-bold d-flex align-items-center gap-2 py-3">
                  <i className="ph ph-key text-primary fs-5" />
                  <span>Change Password</span>
                </div>
                <div className="card-body d-flex flex-column gap-3" style={{ maxWidth: 520 }}>
                  <div>
                    <label className="form-label small fw-semibold">Current Password</label>
                    <input
                      type="password"
                      required
                      className="form-control"
                      value={pwd.current_password}
                      onChange={(e) => setPwd({ ...pwd, current_password: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label small fw-semibold">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      className="form-control"
                      value={pwd.new_password}
                      onChange={(e) => setPwd({ ...pwd, new_password: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label small fw-semibold">Confirm New Password</label>
                    <input
                      type="password"
                      required
                      className="form-control"
                      value={pwd.confirm_password}
                      onChange={(e) => setPwd({ ...pwd, confirm_password: e.target.value })}
                    />
                  </div>
                  <div className="pt-2">
                    <button type="submit" disabled={saving} className="btn btn-primary px-4">
                      {saving ? "Updating..." : "Update Password"}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {activeTab === "bank" && (
              <form onSubmit={saveBankDetails} className="card border-0 shadow-sm">
                <div className="card-header bg-transparent fw-bold d-flex align-items-center justify-content-between py-3">
                  <span className="d-flex align-items-center gap-2">
                    <i className="ph ph-bank text-primary fs-5" />
                    <span>Payout &amp; Bank Account Details</span>
                  </span>
                  {bank.account_number && (
                    <span className="badge bg-success-subtle text-success">Configured</span>
                  )}
                </div>
                <div className="card-body">
                  <p className="text-muted small mb-3">
                    Provide your bank settlement account where MedicsOnline Super Admin (or your Hospital Clinic Admin) settles your commission payout requests.
                  </p>
                  <div className="row g-3" style={{ maxWidth: 680 }}>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Payout Method</label>
                      <select
                        className="form-select"
                        value={bank.payout_method}
                        onChange={(e) => setBank({ ...bank, payout_method: e.target.value })}
                      >
                        <option value="bank_transfer">Nigerian / Local Bank Transfer</option>
                        <option value="mobile_money">Mobile Money / Fintech Wallet</option>
                        <option value="international_wire">International Wire / Domiciliary</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">
                        Bank / Institution Name <span className="text-danger">*</span>
                      </label>
                      <input
                        list="ng-bank-list"
                        required
                        className="form-control"
                        placeholder="e.g. GTBank, Access Bank, Zenith..."
                        value={bank.bank_name}
                        onChange={(e) => setBank({ ...bank, bank_name: e.target.value })}
                      />
                      <datalist id="ng-bank-list">
                        <option value="Access Bank" />
                        <option value="Guaranty Trust Bank (GTBank)" />
                        <option value="Zenith Bank" />
                        <option value="First Bank of Nigeria" />
                        <option value="United Bank for Africa (UBA)" />
                        <option value="Fidelity Bank" />
                        <option value="Stanbic IBTC Bank" />
                        <option value="Sterling Bank" />
                        <option value="First City Monument Bank (FCMB)" />
                        <option value="Union Bank" />
                        <option value="Wema Bank" />
                        <option value="Providus Bank" />
                        <option value="Moniepoint MFB" />
                        <option value="OPay Digital Services" />
                        <option value="Kuda Bank" />
                      </datalist>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">
                        Account Number <span className="text-danger">*</span>
                      </label>
                      <input
                        required
                        className="form-control"
                        placeholder="10-digit NUBAN e.g. 0123456789"
                        value={bank.account_number}
                        onChange={(e) => setBank({ ...bank, account_number: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">
                        Account Holder Name <span className="text-danger">*</span>
                      </label>
                      <input
                        required
                        className="form-control"
                        placeholder="Exact name matching bank account"
                        value={bank.account_name}
                        onChange={(e) => setBank({ ...bank, account_name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Bank Code / Sort / SWIFT (Optional)</label>
                      <input
                        className="form-control"
                        placeholder="e.g. 058 or GTBINGLA"
                        value={bank.bank_code}
                        onChange={(e) => setBank({ ...bank, bank_code: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Settlement Notes (Optional)</label>
                      <input
                        className="form-control"
                        placeholder="e.g. Hospital corporate settlement account"
                        value={bank.payout_notes}
                        onChange={(e) => setBank({ ...bank, payout_notes: e.target.value })}
                      />
                    </div>
                    <div className="col-12 pt-2">
                      <button type="submit" disabled={saving} className="btn btn-primary px-4">
                        <i className="ph ph-floppy-disk me-1" />
                        {saving ? "Saving..." : "Save Payout Bank Account"}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {activeTab === "google" && (
              <div className="card border-0 shadow-sm">
                <div className="card-header bg-transparent d-flex justify-content-between align-items-center fw-bold py-3">
                  <span className="d-flex align-items-center gap-2">
                    <i className="ph ph-google-logo text-primary fs-5" />
                    Google Calendar &amp; Meet Sync
                  </span>
                  <span
                    className={`badge ${
                      googleStatus.calendar_scope_missing
                        ? "bg-danger"
                        : googleStatus.connected
                        ? "bg-success"
                        : "bg-secondary"
                    }`}
                  >
                    {googleStatus.calendar_scope_missing
                      ? "Missing Calendar Scope"
                      : googleStatus.connected
                      ? "Connected"
                      : "Not Connected"}
                  </span>
                </div>
                <div className="card-body">
                  <p className="small text-muted">
                    Connect your Google account to automatically generate Google Meet consultation links when confirming or booking online telemed appointments.
                  </p>
                  {googleOAuthError && (
                    <div className="alert alert-danger py-2 px-3 small mb-3">
                      <div className="fw-semibold mb-1">
                        <i className="ph ph-warning-circle me-1" />
                        Google OAuth returned: <code>{googleOAuthError}</code>
                      </div>
                      {googleOAuthError === "missing_calendar_scope" ? (
                        <div>
                          You signed into Google, but did <strong>not tick the Google Calendar permission checkbox</strong> (
                          <code>calendar.events</code>). Click <strong>Connect Google Account</strong> again, and on Google&apos;s permission screen check{" "}
                          <strong>&ldquo;See, edit, share, and permanently delete all the calendars you can access using Google Calendar&rdquo;</strong>{" "}
                          before clicking <strong>Continue</strong>.
                        </div>
                      ) : (
                        <div>
                          If Google displays <em>&ldquo;Access blocked: medicsonline.ng has not completed the Google verification process&rdquo;</em>, the Super Admin must either add your Gmail under{" "}
                          <strong>Google Cloud Console → Google Auth Platform → Audience → Test users</strong>, set Google Cloud app type to <strong>Internal</strong> (for organization emails), complete Google OAuth App Verification for <code>calendar.events</code>, or enable{" "}
                          <strong>Clinic / Admin Organizer Fallback</strong> in Telemed Settings.
                        </div>
                      )}
                    </div>
                  )}
                  {googleStatus.connected && googleStatus.calendar_scope_missing && (
                    <div className="alert alert-danger py-2 px-3 small mb-3">
                      <div className="fw-semibold mb-1">
                        <i className="ph ph-warning me-1" />
                        Action Required: Google Calendar Permission Missing ({googleStatus.google_email || "Connected Account"})
                      </div>
                      <div>
                        This account was authorized with profile email only and <strong>cannot create Google Meet links</strong> (<code>insufficientPermissions</code>). Click{" "}
                        <strong>Reconnect &amp; Grant Calendar Permission</strong> below and tick the Google Calendar checkbox on Google&apos;s consent screen.
                      </div>
                    </div>
                  )}
                  {googleStatus.connected && !googleStatus.calendar_scope_missing && googleStatus.google_email && (
                    <div className="alert alert-success py-2 px-3 small mb-3 d-flex align-items-center gap-2">
                      <i className="ph ph-check-circle fs-5" />
                      <span>
                        Synced Calendar Account: <strong>{googleStatus.google_email}</strong> (Calendar &amp; Meet Ready)
                      </span>
                    </div>
                  )}
                  <div className="d-flex flex-wrap gap-2">
                    <a href="/api/backend/telemed/google?redirect=1" className="btn btn-primary btn-sm">
                      <i className="ph ph-google-logo me-1" />{" "}
                      {googleStatus.calendar_scope_missing
                        ? "Reconnect & Grant Calendar Permission"
                        : googleStatus.connected
                        ? "Reconnect Google Account"
                        : "Connect Google Account"}
                    </a>
                    {googleStatus.connected && (
                      <button
                        type="button"
                        className="btn btn-outline-danger btn-sm"
                        onClick={async () => {
                          const res = await fetch("/api/backend/telemed/google", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "disconnect" }),
                          });
                          const d = await res.json();
                          if (d.status) {
                            toast.success(d.message);
                            setGoogleStatus((prev) => ({ ...prev, connected: false }));
                          }
                        }}
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                  {!googleStatus.has_client_config && (
                    <small className="text-warning d-block mt-3">
                      Google OAuth Client ID &amp; Secret must be configured under Super Admin Settings → Telemed Service or Integrations.
                    </small>
                  )}

                  <hr className="my-4" />
                  <div>
                    <label className="form-label small fw-semibold mb-1">
                      Personal Gmail for Calendar Invite (Optional — No Google OAuth Required)
                    </label>
                    <p className="small text-muted mb-2">
                      If your login email (<code>{profile.email}</code>) differs from the Gmail you use in Chrome, enter that Gmail here so Organizer-generated Google Meet calendar invites are sent to the Google account you actually join with.
                    </p>
                    <div className="d-flex flex-wrap gap-2">
                      <input
                        type="email"
                        className="form-control form-control-sm"
                        style={{ maxWidth: 320 }}
                        placeholder="e.g. dr.yourname@gmail.com"
                        value={meetInviteEmail}
                        onChange={(e) => setMeetInviteEmail(e.target.value)}
                      />
                      <button
                        type="button"
                        disabled={savingInviteEmail}
                        className="btn btn-outline-primary btn-sm"
                        onClick={async () => {
                          setSavingInviteEmail(true);
                          try {
                            const res = await fetch("/api/backend/profile", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "save_meet_invite_email",
                                google_meet_invite_email: meetInviteEmail,
                              }),
                            });
                            const d = await res.json();
                            if (d.status) toast.success(d.message);
                            else toast.error(d.message || "Failed to save email.");
                          } finally {
                            setSavingInviteEmail(false);
                          }
                        }}
                      >
                        {savingInviteEmail ? "Saving..." : "Save Consultation Gmail"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
