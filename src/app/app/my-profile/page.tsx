"use client";

import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export default function StaffMyProfilePage() {
  const { user, refreshAuth } = useApp();
  const [profile, setProfile] = useState({
    first_name: "",
    last_name: "",
    mobile: "",
    gender: "male",
    date_of_birth: "",
    address: "",
  });
  const [pwd, setPwd] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setProfile({
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      mobile: user.mobile || "",
      gender: user.gender || "male",
      date_of_birth: user.date_of_birth || "",
      address: "",
    });
  }, [user]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/frontend/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_profile", ...profile }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success("Profile updated.");
        await refreshAuth();
      } else {
        toast.error(d.message || "Update failed.");
      }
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
    const res = await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "change_password",
        old_password: pwd.current_password,
        new_password: pwd.new_password,
      }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Password changed.");
      setPwd({ current_password: "", new_password: "", confirm_password: "" });
    } else {
      toast.error(d.message || "Password change failed.");
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">My Profile</h4>
        <p className="text-muted small mb-0">Manage your staff account details, security credentials & Google Calendar integration</p>
      </div>

      <div className="row g-4">
        <div className="col-lg-7">
          <form onSubmit={saveProfile} className="card border-0 shadow-sm">
            <div className="card-header bg-transparent fw-bold">Personal Information</div>
            <div className="card-body row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">First Name</label>
                <input
                  className="form-control"
                  value={profile.first_name}
                  onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Last Name</label>
                <input
                  className="form-control"
                  value={profile.last_name}
                  onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Email</label>
                <input className="form-control" value={user?.email || ""} disabled />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Mobile</label>
                <input
                  className="form-control"
                  value={profile.mobile}
                  onChange={(e) => setProfile({ ...profile, mobile: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Gender</label>
                <select
                  className="form-select"
                  value={profile.gender}
                  onChange={(e) => setProfile({ ...profile, gender: e.target.value })}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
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
              <div className="col-12 d-flex justify-content-end pt-2">
                <button type="submit" disabled={saving} className="btn btn-primary px-4">
                  {saving ? "Saving..." : "Update Profile"}
                </button>
              </div>
            </div>
          </form>
        </div>

        <div className="col-lg-5 d-flex flex-column gap-4">
          <form onSubmit={changePassword} className="card border-0 shadow-sm">
            <div className="card-header bg-transparent fw-bold">Change Password</div>
            <div className="card-body d-flex flex-column gap-3">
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
              <button type="submit" className="btn btn-primary">Update Password</button>
            </div>
          </form>

          <div className="card border-0 shadow-sm">
            <div className="card-header bg-transparent fw-bold">Google Calendar & Meet Sync</div>
            <div className="card-body">
              <p className="small text-muted">
                Connect your Google account to automatically generate Google Meet consultation links for online video appointments.
              </p>
              <a href="/api/auth/google" className="btn btn-outline-primary btn-sm">
                <i className="ph ph-google-logo me-1" /> Connect Google Account
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
