"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function AdminProfilePage() {
  const [tab, setTab] = useState<"profile" | "password" | "2fa">("profile");
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [twoFa, setTwoFa] = useState({ secret: "", qrSvg: "", status: false });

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
      });
    fetch("/api/auth/admin/2fa-info")
      .then((r) => r.json())
      .then((j) => j?.data && setTwoFa(j.data));
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("firstname", firstname);
    fd.append("lastname", lastname);
    fd.append("phone", phone);
    fd.append("country", country);
    fd.append("city", city);
    fd.append("address", address);
    if (imageFile) fd.append("image", imageFile);
    const res = await fetch("/api/admin/profile", { method: "POST", body: fd });
    if (res.ok) toast.success("Admin profile updated!");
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
        <h5 className="title mb-0">Admin Profile & Security</h5>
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
          <div className="col-md-6"><label className="small fw-bold">First Name</label><input className="form--control" value={firstname} onChange={(e) => setFirstname(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold">Last Name</label><input className="form--control" value={lastname} onChange={(e) => setLastname(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold">Phone</label><input className="form--control" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold">Country</label><input className="form--control" value={country} onChange={(e) => setCountry(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold">City</label><input className="form--control" value={city} onChange={(e) => setCity(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold">Address</label><input className="form--control" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold">Avatar Image</label><input type="file" accept="image/*" className="form--control" onChange={(e) => setImageFile(e.target.files?.[0] || null)} /></div>
          <div className="col-12"><button type="submit" className="btn--base w-100">Update Profile</button></div>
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
