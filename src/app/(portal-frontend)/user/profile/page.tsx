"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";

interface Country {
  id: number;
  name: string;
  phone_code?: string;
}

interface StateOpt {
  id: number;
  name: string;
}

interface CityOpt {
  id: number;
  name: string;
}

function formatDialCode(raw?: string): string {
  const cleaned = (raw || "").trim().replace(/^\++/, "");
  return cleaned ? `+${cleaned}` : "+234";
}

export default function UserProfilePage() {
  const router = useRouter();
  const { t } = useI18n();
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
  const [states, setStates] = useState<StateOpt[]>([]);
  const [cities, setCities] = useState<CityOpt[]>([]);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
        setPhoneCode(formatDialCode(u.mobile_code || "+234"));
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

  // Cascade Country -> States
  useEffect(() => {
    const matched = countries.find((c) => c.name === country);
    if (!matched) {
      setStates([]);
      return;
    }
    fetch(`/api/global?type=states&country_id=${matched.id}`)
      .then((r) => r.json())
      .then((j) => setStates(j?.data?.states || []))
      .catch(() => setStates([]));
  }, [country, countries]);

  // Cascade State -> Cities
  useEffect(() => {
    const matched = states.find((s) => s.name === stateName);
    if (!matched) {
      setCities([]);
      return;
    }
    fetch(`/api/global?type=cities&state_id=${matched.id}`)
      .then((r) => r.json())
      .then((j) => setCities(j?.data?.cities || []))
      .catch(() => setCities([]));
  }, [stateName, states]);

  useEffect(() => {
    if (!imageFile) return;
    const objUrl = URL.createObjectURL(imageFile);
    setAvatarPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [imageFile]);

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
        toast.error(json?.message?.error?.[0] || t("Update failed."));
        return;
      }
      if (json?.data?.image_url) {
        setAvatarPreview(json.data.image_url);
      }
      setImageFile(null);
      toast.success(t("Profile updated successfully!"));
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error(t("Password confirmation does not match."));
      return;
    }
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
        toast.error(json?.message?.error?.[0] || t("Password change failed."));
        return;
      }
      toast.success(t("Password updated!"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } finally {
      setChangingPw(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await fetch("/api/user/delete-account", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not delete account."));
        return;
      }
      toast.success(t("Account deactivated."));
      setDeleteOpen(false);
      router.push("/login");
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="row mb-20-none">
      <div className="col-xl-6 col-lg-6 mb-20">
        <div className="custom-card mt-10">
          <div className="dashboard-header-wrapper">
            <h4 className="title">{t("Profile Settings")}</h4>
            <div className="account-delate">
              <button
                type="button"
                className="btn--danger btn"
                onClick={() => setDeleteOpen(true)}
              >
                {t("Delete Account")}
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
                        accept=".png,.jpg,.jpeg,.webp,.svg"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setImageFile(f);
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
                      {t("First Name")}
                      <span>*</span>
                    </label>
                    <input
                      className="form--control"
                      required
                      maxLength={60}
                      value={firstname}
                      onChange={(e) => setFirstname(e.target.value)}
                      placeholder={t("Enter First Name")}
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>
                      {t("Last Name")}
                      <span>*</span>
                    </label>
                    <input
                      className="form--control"
                      required
                      maxLength={60}
                      value={lastname}
                      onChange={(e) => setLastname(e.target.value)}
                      placeholder={t("Enter Last Name")}
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>{t("Country")}</label>
                    <select
                      className="form--control"
                      value={country}
                      onChange={(e) => {
                        setCountry(e.target.value);
                        setStateName("");
                        setCity("");
                        const c = countries.find((item) => item.name === e.target.value);
                        if (c?.phone_code) setPhoneCode(formatDialCode(c.phone_code));
                      }}
                    >
                      <option value="">{t("Select country")}</option>
                      {countries.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>{t("Phone")}</label>
                    <div className="input-group">
                      <div className="input-group-text phone-code">{phoneCode || "+234"}</div>
                      <input
                        className="form--control"
                        placeholder={t("Enter Phone")}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>{t("State")}</label>
                    {states.length > 0 ? (
                      <select
                        className="form--control"
                        value={stateName}
                        onChange={(e) => {
                          setStateName(e.target.value);
                          setCity("");
                        }}
                      >
                        <option value="">{t("Select State")}</option>
                        {states.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="form--control"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder={t("Enter State")}
                      />
                    )}
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>{t("City")}</label>
                    {cities.length > 0 ? (
                      <select
                        className="form--control"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      >
                        <option value="">{t("Select City")}</option>
                        {cities.map((ct) => (
                          <option key={ct.id} value={ct.name}>
                            {ct.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="form--control"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder={t("Enter City")}
                      />
                    )}
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>{t("Zip Code")}</label>
                    <input
                      className="form--control"
                      value={zipCode}
                      onChange={(e) => setZipCode(e.target.value)}
                      placeholder={t("Enter Zip")}
                    />
                  </div>
                  <div className="col-xl-6 col-lg-6 form-group">
                    <label>{t("Address")}</label>
                    <input
                      className="form--control"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t("Enter Address")}
                    />
                  </div>
                </div>
                <div className="col-xl-12 col-lg-12">
                  <button type="submit" className="btn--base w-100" disabled={saving}>
                    {saving ? t("Updating...") : t("Update")}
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
            <h4 className="title">{t("Change Password")}</h4>
          </div>
          <div className="card-body">
            <form className="card-form" onSubmit={handlePasswordChange}>
              <div className="row">
                <div className="col-xl-12 col-lg-12 form-group show_hide_password">
                  <label>
                    {t("Current Password")}
                    <span>*</span>
                  </label>
                  <div className="position-relative">
                    <input
                      type={showCurrentPw ? "text" : "password"}
                      className="form--control"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder={t("Enter Password...")}
                    />
                    <a
                      href="#toggle-current"
                      className="show-pass profile"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowCurrentPw((v) => !v);
                      }}
                    >
                      <i className={`fa ${showCurrentPw ? "fa-eye" : "fa-eye-slash"}`} />
                    </a>
                  </div>
                </div>
                <div className="col-xl-12 col-lg-12 form-group show_hide_password">
                  <label>
                    {t("New Password")}
                    <span>*</span>
                  </label>
                  <div className="position-relative">
                    <input
                      type={showNewPw ? "text" : "password"}
                      className="form--control"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t("Enter Password...")}
                    />
                    <a
                      href="#toggle-new"
                      className="show-pass profile"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowNewPw((v) => !v);
                      }}
                    >
                      <i className={`fa ${showNewPw ? "fa-eye" : "fa-eye-slash"}`} />
                    </a>
                  </div>
                </div>
                <div className="col-xl-12 col-lg-12 form-group show_hide_password">
                  <label>
                    {t("Confirm Password")}
                    <span>*</span>
                  </label>
                  <div className="position-relative">
                    <input
                      type={showConfirmPw ? "text" : "password"}
                      className="form--control"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t("Enter Password...")}
                    />
                    <a
                      href="#toggle-confirm"
                      className="show-pass profile"
                      onClick={(e) => {
                        e.preventDefault();
                        setShowConfirmPw((v) => !v);
                      }}
                    >
                      <i className={`fa ${showConfirmPw ? "fa-eye" : "fa-eye-slash"}`} />
                    </a>
                  </div>
                </div>
              </div>
              <div className="col-xl-12 col-lg-12">
                <button type="submit" className="btn--base w-100" disabled={changingPw}>
                  {changingPw ? t("Changing...") : t("Change")}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t("Are you sure you want to delete your account?")}
        description={t(
          "If you do not think you will use this account again and would like it deleted, we can take care of this for you. Keep in mind that you will not be able to reactivate your account or retrieve any of the content or information you have added."
        )}
        confirmLabel={t("Delete Account")}
        loading={deleting}
        onConfirm={handleDeleteAccount}
      />
    </div>
  );
}
