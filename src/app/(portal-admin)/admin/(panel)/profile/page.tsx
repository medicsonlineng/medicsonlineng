"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

function AdminProfileInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab: "profile" | "password" | "2fa" =
    tabParam === "password" || tabParam === "2fa" ? tabParam : "profile";

  const [tab, setTab] = useState<"profile" | "password" | "2fa">(initialTab);
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [avatarPreview, setAvatarPreview] = useState("/backend/images/default/profile-default.webp");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [twoFa, setTwoFa] = useState({ secret: "", qrSvg: "", status: false });

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    fetch("/api/auth/admin/me")
      .then((r) => r.json())
      .then((j) => {
        const a = j?.data?.admin;
        if (!a) return;
        setFirstname(a.firstname || "");
        setLastname(a.lastname || "");
        setPhone(a.phone || "");
        setCountry(a.country || "");
        setCity(a.city || "");
        setAddress(a.address || "");
        if (a.image_url) {
          setAvatarPreview(a.image_url);
        } else if (a.image) {
          setAvatarPreview(
            a.image.startsWith("http") || a.image.startsWith("/")
              ? a.image
              : `/backend/images/admin/profile/${a.image.split("/").pop()}`
          );
        }
      });
    fetch("/api/auth/admin/2fa-info")
      .then((r) => r.json())
      .then((j) => j?.data && setTwoFa(j.data));
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("firstname", firstname);
      fd.append("lastname", lastname);
      fd.append("phone", phone);
      fd.append("country", country);
      fd.append("city", city);
      fd.append("address", address);
      if (imageFile) fd.append("image", imageFile);
      const res = await fetch("/api/admin/profile", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed to update admin profile.");
        return;
      }
      if (json?.data?.image_url) {
        setAvatarPreview(json.data.image_url);
      }
      setImageFile(null);
      toast.success("Admin profile updated!");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success("Password changed!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } else toast.error(json?.message?.error?.[0] || "Failed.");
  };

  const toggle2fa = async () => {
    const res = await fetch("/api/auth/admin/2fa-toggle", { method: "POST" });
    const json = await res.json();
    if (res.ok) {
      setTwoFa((p) => ({ ...p, status: Boolean(json?.data?.two_factor_status) }));
      toast.success(json?.message?.success?.[0] || "2FA updated!");
    }
  };

  return (
    <div className="custom-card p-4 bg-white rounded">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h5 className="title mb-0">Admin Profile &amp; Security</h5>
        <div className="btn-group">
          {(["profile", "password", "2fa"] as const).map((t) => (
            <button key={t} type="button" className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab(t)}>
              {t === "profile" ? "Profile" : t === "password" ? "Change Password" : "Google 2FA"}
            </button>
          ))}
        </div>
      </div>

      {tab === "profile" && (
        <form onSubmit={saveProfile} className="row g-3">
          <div className="col-12 d-flex align-items-center gap-3 mb-2">
            <img
              src={avatarPreview}
              alt="Admin Profile"
              style={{
                width: "84px",
                height: "84px",
                borderRadius: "50%",
                objectFit: "cover",
                border: "3px solid #5a5278",
              }}
            />
            <div className="flex-grow-1">
              <label className="small fw-bold d-block mb-1">Profile Image</label>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="form--control"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setImageFile(f);
                    setAvatarPreview(URL.createObjectURL(f));
                  }
                }}
              />
            </div>
          </div>
          <div className="col-md-6"><label className="small fw-bold">First Name</label><input className="form--control" value={firstname} onChange={(e) => setFirstname(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold">Last Name</label><input className="form--control" value={lastname} onChange={(e) => setLastname(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold">Phone</label><input className="form--control" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold">Country</label><input className="form--control" value={country} onChange={(e) => setCountry(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold">City</label><input className="form--control" value={city} onChange={(e) => setCity(e.target.value)} /></div>
          <div className="col-12"><label className="small fw-bold">Address</label><input className="form--control" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div className="col-12"><button type="submit" className="btn--base w-100" disabled={saving}>{saving ? "Updating..." : "Update Profile"}</button></div>
        </form>
      )}

      {tab === "password" && (
        <form onSubmit={changePassword} className="row g-3" style={{ maxWidth: "520px" }}>
          <div className="col-12"><label className="small fw-bold">Current Password</label><input type="password" className="form--control" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
          <div className="col-12"><label className="small fw-bold">New Password</label><input type="password" className="form--control" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
          <div className="col-12"><label className="small fw-bold">Confirm Password</label><input type="password" className="form--control" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
          <div className="col-12"><button type="submit" className="btn--base w-100">Change Password</button></div>
        </form>
      )}

      {tab === "2fa" && (
        <div className="text-center" style={{ maxWidth: "420px", margin: "0 auto" }}>
          <div className="secret-key mb-3">
            <input className="form--control text-center" readOnly value={twoFa.secret} />
          </div>
          {twoFa.qrSvg && <div className="twofa-qr-code my-3" dangerouslySetInnerHTML={{ __html: twoFa.qrSvg }} />}
          <button type="button" className={twoFa.status ? "btn--base bg--warning w-100" : "btn--base w-100"} onClick={toggle2fa}>
            {twoFa.status ? "Disable Google 2FA" : "Enable Google 2FA"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminProfilePage() {
  return (
    <Suspense fallback={<div className="p-4">Loading profile...</div>}>
      <AdminProfileInner />
    </Suspense>
  );
}
