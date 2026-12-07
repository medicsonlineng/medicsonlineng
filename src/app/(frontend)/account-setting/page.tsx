"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";

export default function AccountSettingPage() {
  const router = useRouter();
  const { refreshAuth } = useApp();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [busy, setBusy] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) return toast.error("Passwords do not match.");
    setBusy(true);
    try {
      const res = await fetch("/api/frontend/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          old_password: oldPassword,
          new_password: newPassword,
        }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message);
        setOldPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else toast.error(d.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm("Are you sure you want to permanently delete your account?")) return;
    const res = await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_account", password: deletePassword }),
    });
    const d = await res.json();
    if (d.status) {
      await refreshAuth();
      toast.success(d.message);
      router.push("/");
    } else toast.error(d.message);
  };

  return (
    <div>
      <Breadcrumb title="Account Settings" />
      <section className="section-spacing">
        <div className="container" style={{ maxWidth: 760 }}>
          <div className="section-bg rounded p-4 mb-4">
            <h5 className="fw-semibold mb-3">Change Password</h5>
            <form onSubmit={handleChangePassword} className="d-flex flex-column gap-3">
              <input type="password" className="form-control" placeholder="Current Password" required value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
              <input type="password" className="form-control" placeholder="New Password (min 8 chars)" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <input type="password" className="form-control" placeholder="Confirm New Password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              <div>
                <button type="submit" disabled={busy} className="btn btn-primary px-4">
                  {busy ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>

          <div className="section-bg rounded p-4 border border-danger">
            <h5 className="fw-semibold text-danger mb-2">Danger Zone — Delete Account</h5>
            <p className="font-size-14 text-muted mb-3">
              Deleting your account disables portal access. Enter your password to confirm.
            </p>
            <form onSubmit={handleDeleteAccount} className="d-flex gap-2">
              <input type="password" className="form-control" placeholder="Confirm Password" required value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
              <button type="submit" className="btn btn-danger flex-shrink-0">Delete Account</button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
