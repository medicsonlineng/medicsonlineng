"use client";

import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";
import { LocationPickerMap } from "@/components/common/LocationPickerMap";

export default function EditProfilePage() {
  const { user, refreshAuth } = useApp();
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
    date_of_birth: "",
    gender: "male",
    address: "",
    pincode: "",
    latitude: "",
    longitude: "",
    profile_image: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        first_name: user.first_name || "",
        last_name: user.last_name || "",
        email: user.email || "",
        mobile: user.mobile || "",
        date_of_birth: user.date_of_birth || "",
        gender: user.gender || "male",
        address: user.address || "",
        pincode: user.pincode || "",
        latitude: user.latitude || "",
        longitude: user.longitude || "",
        profile_image: user.profile_image || "/img/avatar/avatar.webp",
      });
    }
  }, [user]);

  const handleImageUpload = async (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", "avatars");
    if (user) {
      fd.append("model_type", "App\\Models\\User");
      fd.append("model_id", String(user.id));
      fd.append("collection_name", "profile_image");
      fd.append("replace", "1");
    }
    const res = await fetch("/api/media/upload", { method: "POST", body: fd });
    const d = await res.json();
    if (d.status && d.data?.url) {
      setForm((prev) => ({ ...prev, profile_image: d.data.url }));
      await refreshAuth();
      toast.success("Profile photo uploaded.");
    }
  };

  const handleRemoveImage = async () => {
    const res = await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_profile", ...form, remove_profile_image: true, profile_image: null }),
    });
    const d = await res.json();
    if (d.status) {
      setForm((prev) => ({ ...prev, profile_image: "/img/avatar/avatar.webp" }));
      await refreshAuth();
      toast.success("Profile photo removed.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/frontend/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_profile", ...form }),
      });
      const d = await res.json();
      if (d.status) {
        await refreshAuth();
        toast.success(d.message);
      } else toast.error(d.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <Breadcrumb title="Edit Profile" />
      <section className="section-spacing">
        <div className="container" style={{ maxWidth: 820 }}>
          <div className="section-bg rounded p-4 p-md-5">
            <div className="text-center mb-4">
              <img
                src={form.profile_image || "/img/avatar/avatar.webp"}
                alt="Avatar"
                width={110}
                height={110}
                className="rounded-circle object-fit-cover mb-3"
              />
              <div className="d-flex justify-content-center gap-2">
                <label className="btn btn-sm btn-primary cursor-pointer">
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="d-none"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f);
                    }}
                  />
                </label>
                {form.profile_image && !form.profile_image.includes("/img/avatar/avatar.webp") && (
                  <button type="button" onClick={handleRemoveImage} className="btn btn-sm btn-outline-danger">
                    Remove
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">First Name</label>
                  <input className="form-control" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Last Name</label>
                  <input className="form-control" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} required />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Email</label>
                  <input type="email" className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Mobile</label>
                  <input className="form-control" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Date of Birth</label>
                  <input type="date" className="form-control" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Gender</label>
                  <select className="form-select" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="col-12">
                  <LocationPickerMap
                    label="Address & Live Map Pin"
                    height={230}
                    address={form.address}
                    latitude={form.latitude}
                    longitude={form.longitude}
                    onChangeLocation={(patch) =>
                      setForm((prev) => ({
                        ...prev,
                        ...(patch.address !== undefined ? { address: patch.address } : {}),
                        ...(patch.latitude !== undefined ? { latitude: patch.latitude } : {}),
                        ...(patch.longitude !== undefined ? { longitude: patch.longitude } : {}),
                        ...(patch.pincode !== undefined ? { pincode: patch.pincode } : {}),
                      }))
                    }
                  />
                </div>
              </div>
              <button type="submit" disabled={saving} className="btn btn-secondary mt-4 px-5">
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
