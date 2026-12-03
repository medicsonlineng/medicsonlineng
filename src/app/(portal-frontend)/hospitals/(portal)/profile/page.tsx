"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";

export default function HospitalProfilePage() {
  const router = useRouter();
  const [hospitalName, setHospitalName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneCode, setPhoneCode] = useState("+234");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("Nigeria");
  const [countries, setCountries] = useState<Array<{ id: number; name: string; phone_code?: string }>>([]);
  const [stateName, setStateName] = useState("");
  const [city, setCity] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [address, setAddress] = useState("");
  const [avatarPreview, setAvatarPreview] = useState("/backend/images/default/profile-default.webp");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/hospital/me")
      .then((r) => r.json())
      .then((j) => {
        const h = j?.data?.hospital;
        if (!h) return;
        setHospitalName(h.hospital_name || "");
        setUsername(h.username || "");
        setEmail(h.email || "");
        setPhoneCode(h.mobile_code || "+234");
        setPhone(h.mobile || "");
        setCountry(h.address?.country || "Nigeria");
        setStateName(h.address?.state || "");
        setCity(h.address?.city || "");
        setZipCode(h.address?.zip || "");
        setAddress(h.address?.address || "");
        if (h.image_url) {
          setAvatarPreview(h.image_url);
        } else if (h.image) {
          setAvatarPreview(
            h.image.startsWith("http") || h.image.startsWith("/")
              ? h.image
              : `/frontend/user/${h.image.split("/").pop()}`
          );
        }
      });

    fetch("/api/global?type=countries")
      .then((r) => r.json())
      .then((j) => setCountries(j?.data?.countries || []));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("hospital_name", hospitalName);
      fd.append("phone_code", phoneCode);
      fd.append("phone", phone);
      fd.append("country", country);
      fd.append("state", stateName);
      fd.append("city", city);
      fd.append("zip_code", zipCode);
      fd.append("address", address);
      if (imageFile) fd.append("image", imageFile);
      const res = await fetch("/api/hospitals/profile", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Update failed.");
        return;
      }
      if (json?.data?.image_url) {
        setAvatarPreview(json.data.image_url);
      }
      setImageFile(null);
      toast.success("Hospital profile updated!");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hospitals/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || "Password change failed.");
      return;
    }
    toast.success("Password updated!");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleDelete = async () => {
    const res = await fetch("/api/hospitals/delete-account", { method: "POST" });
    if (res.ok) {
      toast.success("Hospital account deactivated.");
      router.push("/hospitals/login");
      router.refresh();
    }
  };

  return (
    <div className="row mb-20-none">
      <div className="col-xl-6 col-lg-6 mb-20">
        <div className="custom-card mt-10">
          <div className="dashboard-header-wrapper">
            <h4 className="title">Hospital Profile Settings</h4>
            <div className="account-delate">
              <button type="button" className="btn--danger btn" onClick={() => setDeleteOpen(true)}>
                Delete Account
              </button>
            </div>
          </div>

          <div className="card-body profile-body-wrapper">
            <form className="card-form" onSubmit={handleSave}>
              <div className="profile-settings-wrapper">
                <div className="preview-thumb profile-wallpaper">
                  <div className="avatar-preview">
                    <div
                      className="profilePicPreview bg_img"
                      style={{ backgroundImage: "url(/frontend/images/element/profile-thumb.webp)" }}
                    />
                  </div>
                </div>
                <div className="profile-thumb-content">
                  <div className="preview-thumb profile-thumb">
                    <div className="avatar-preview">
                      <div
                        className="profilePicPreview bg_img"
                        style={{
                          backgroundImage: `url(${avatarPreview})`,
                          backgroundPosition: "center",
                        }}
                      />
                    </div>
                    <div className="avatar-edit">
                      <input
                        type="file"
                        className="profilePicUpload"
                        id="hospitalProfilePicUpload"
                        accept=".png,.jpg,.jpeg,.webp"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            setImageFile(f);
                            setAvatarPreview(URL.createObjectURL(f));
                          }
                        }}
                      />
                      <label htmlFor="hospitalProfilePicUpload">
                        <i className="las la-upload" />
                      </label>
                    </div>
                  </div>
                  <div className="profile-content">
                    <h6 className="username">{hospitalName || username}</h6>
                    <ul className="user-info-list">
                      <li>
                        <i className="las la-envelope" />
                        {email}
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="profile-form-area">
                <div className="row">
                  <div className="col-xl-12 col-lg-12 form-group">
                    <label>
                      Hospital Name<span>*</span>
                    </label>
                    <input
                      className="form--control"
                      required
                      value={hospitalName}
                      onChange={(e) => setHospitalName(e.target.value)}
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>Country</label>
                    <select
                      className="form--control"
                      value={country}
                      onChange={(e) => {
                        setCountry(e.target.value);
                        const c = countries.find((item) => item.name === e.target.value);
                        if (c?.phone_code) setPhoneCode(`+${c.phone_code}`);
                      }}
                    >
                      <option value="">Select country</option>
                      {countries.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>Phone</label>
                    <div className="input-group">
                      <div className="input-group-text phone-code">{phoneCode || "+234"}</div>
                      <input
                        className="form--control"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>State</label>
                    <input className="form--control" value={stateName} onChange={(e) => setStateName(e.target.value)} />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>City</label>
                    <input className="form--control" value={city} onChange={(e) => setCity(e.target.value)} />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>Zip Code</label>
                    <input className="form--control" value={zipCode} onChange={(e) => setZipCode(e.target.value)} />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>Address</label>
                    <input className="form--control" value={address} onChange={(e) => setAddress(e.target.value)} />
                  </div>
                </div>
                <div className="col-xl-12 col-lg-12">
                  <button type="submit" className="btn--base w-100" disabled={saving}>
                    {saving ? "Updating..." : "Update"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div className="col-xl-6 col-lg-6 mb-20">
        <div className="custom-card mt-10">
          <div className="dashboard-header-wrapper">
            <h4 className="title">Change Password</h4>
          </div>
          <div className="card-body">
            <form className="card-form" onSubmit={handlePasswordChange}>
              <div className="row">
                <div className="col-xl-12 col-lg-12 form-group">
                  <label>
                    Current Password<span>*</span>
                  </label>
                  <input
                    type="password"
                    className="form--control"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter Password..."
                  />
                </div>
                <div className="col-xl-12 col-lg-12 form-group">
                  <label>
                    New Password<span>*</span>
                  </label>
                  <input
                    type="password"
                    className="form--control"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter Password..."
                  />
                </div>
                <div className="col-xl-12 col-lg-12 form-group">
                  <label>
                    Confirm Password<span>*</span>
                  </label>
                  <input
                    type="password"
                    className="form--control"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Enter Password..."
                  />
                </div>
              </div>
              <div className="col-xl-12 col-lg-12">
                <button type="submit" className="btn--base w-100">
                  Change
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Hospital Account?"
        description="This will deactivate your hospital account and log you out immediately."
        confirmLabel="Delete Account"
        onConfirm={handleDelete}
      />
    </div>
  );
}
