"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface Country {
  id: number;
  name: string;
  phone_code?: string;
}

export default function UserProfilePage() {
  const router = useRouter();
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phoneCode, setPhoneCode] = useState("+234");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("Nigeria");
  const [stateName, setStateName] = useState("");
  const [city, setCity] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [address, setAddress] = useState("");
  const [avatarPreview, setAvatarPreview] = useState("/backend/images/default/profile-default.webp");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/user/me")
      .then((r) => r.json())
      .then((j) => {
        const u = j?.data?.user;
        if (!u) return;
        setFirstname(u.firstname || "");
        setLastname(u.lastname || "");
        setUsername(u.username || "");
        setEmail(u.email || "");
        setPhoneCode(u.mobile_code || "+234");
        setPhone(u.mobile || "");
        setCountry(u.address?.country || "Nigeria");
        setStateName(u.address?.state || "");
        setCity(u.address?.city || "");
        setZipCode(u.address?.zip || "");
        setAddress(u.address?.address || "");
        if (u.image_url) {
          setAvatarPreview(u.image_url);
        } else if (u.image) {
          setAvatarPreview(
            u.image.startsWith("http") || u.image.startsWith("/")
              ? u.image
              : `/frontend/user/${u.image.split("/").pop()}`
          );
        }
      });

    fetch("/api/global?type=countries")
      .then((r) => r.json())
      .then((j) => setCountries(j?.data?.countries || []));
  }, []);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("firstname", firstname);
      fd.append("lastname", lastname);
      fd.append("phone_code", phoneCode);
      fd.append("phone", phone);
      fd.append("country", country);
      fd.append("state", stateName);
      fd.append("city", city);
      fd.append("zip_code", zipCode);
      fd.append("address", address);
      if (imageFile) fd.append("image", imageFile);

      const res = await fetch("/api/user/profile", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Update failed.");
        return;
      }
      if (json?.data?.image_url) {
        setAvatarPreview(json.data.image_url);
      }
      setImageFile(null);
      toast.success("Profile updated successfully!");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPw(true);
    try {
      const res = await fetch("/api/user/password", {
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
    } finally {
      setChangingPw(false);
    }
  };

  const handleDeleteAccount = async () => {
    const res = await fetch("/api/user/delete-account", { method: "POST" });
    if (res.ok) {
      toast.success("Account deactivated.");
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <div className="row mb-20-none">
      <div className="col-xl-6 col-lg-6 mb-20">
        <div className="custom-card mt-10">
          <div className="dashboard-header-wrapper">
            <h4 className="title">Profile Settings</h4>
            <div className="account-delate">
              <button
                type="button"
                className="btn--danger btn"
                onClick={() => setDeleteOpen(true)}
              >
                Delete Account
              </button>
            </div>
          </div>

          <div className="card-body profile-body-wrapper">
            <form className="card-form" onSubmit={handleProfileSave}>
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
                        id="profilePicUpload2"
                        accept=".png,.jpg,.jpeg,.webp"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            setImageFile(f);
                            setAvatarPreview(URL.createObjectURL(f));
                          }
                        }}
                      />
                      <label htmlFor="profilePicUpload2">
                        <i className="las la-upload" />
                      </label>
                    </div>
                  </div>
                  <div className="profile-content">
                    <h6 className="username">{username}</h6>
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
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>
                      First Name<span>*</span>
                    </label>
                    <input
                      className="form--control"
                      required
                      value={firstname}
                      onChange={(e) => setFirstname(e.target.value)}
                      placeholder="Enter First Name"
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>
                      Last Name<span>*</span>
                    </label>
                    <input
                      className="form--control"
                      value={lastname}
                      onChange={(e) => setLastname(e.target.value)}
                      placeholder="Enter Last Name"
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
                      <div className="input-group-text phone-code">{phoneCode || "+1"}</div>
                      <input
                        className="form--control"
                        placeholder="Enter Phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>State</label>
                    <input
                      className="form--control"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Enter State"
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>City</label>
                    <input
                      className="form--control"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Enter City"
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>Zip Code</label>
                    <input
                      className="form--control"
                      value={zipCode}
                      onChange={(e) => setZipCode(e.target.value)}
                      placeholder="Enter Zip"
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>Address</label>
                    <input
                      className="form--control"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Enter Address"
                    />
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
                <button type="submit" className="btn--base w-100" disabled={changingPw}>
                  {changingPw ? "Changing..." : "Change"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Your Account?"
        description="This will deactivate your patient account and log you out immediately."
        confirmLabel="Delete Account"
        onConfirm={handleDeleteAccount}
      />
    </div>
  );
}
