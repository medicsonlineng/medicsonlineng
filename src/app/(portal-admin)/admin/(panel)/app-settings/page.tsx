"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import AdminModal from "@/components/admin/AdminModal";

interface OnboardRow {
  _id: string;
  title: string;
  sub_title: string;
  image: string;
  image_url?: string;
  type: "USER" | "HOSPITAL";
  status: boolean;
}

function AdminAppSettingsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab = tabParam === "onboard" ? "onboard" : "splash";
  const [tab, setTab] = useState<"splash" | "onboard">(initialTab);
  const [version, setVersion] = useState("1.0.1");
  const [hospitalVersion, setHospitalVersion] = useState("1.0.1");
  const [urlTitle, setUrlTitle] = useState("");
  const [androidUrl, setAndroidUrl] = useState("");
  const [iosUrl, setIosUrl] = useState("");
  const [syncHomeQr, setSyncHomeQr] = useState(true);
  const [androidQrPreview, setAndroidQrPreview] = useState("");
  const [iosQrPreview, setIosQrPreview] = useState("");
  const [splashUserImg, setSplashUserImg] = useState("");
  const [splashHospitalImg, setSplashHospitalImg] = useState("");
  const [screens, setScreens] = useState<OnboardRow[]>([]);
  const [screenModalOpen, setScreenModalOpen] = useState(false);
  const [editingScreen, setEditingScreen] = useState<OnboardRow | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newSub, setNewSub] = useState("");
  const [newType, setNewType] = useState<"USER" | "HOSPITAL">("USER");
  const [newImage, setNewImage] = useState("");
  const [newImagePreview, setNewImagePreview] = useState("");
  const [savingSplash, setSavingSplash] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (androidUrl.trim().startsWith("http")) {
      QRCode.toDataURL(androidUrl.trim(), { width: 160, margin: 1 })
        .then(setAndroidQrPreview)
        .catch(() => setAndroidQrPreview(""));
    } else {
      setAndroidQrPreview("");
    }
  }, [androidUrl]);

  useEffect(() => {
    if (iosUrl.trim().startsWith("http")) {
      QRCode.toDataURL(iosUrl.trim(), { width: 160, margin: 1 })
        .then(setIosQrPreview)
        .catch(() => setIosQrPreview(""));
    } else {
      setIosQrPreview("");
    }
  }, [iosUrl]);

  const load = () => {
    fetch("/api/admin/app-settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.appSettings) {
          const a = j.data.appSettings;
          setVersion(a.version || "1.0.1");
          setHospitalVersion(a.hospital_version || "1.0.1");
          setUrlTitle(a.url_title || "");
          setAndroidUrl(a.android_url || "");
          setIosUrl(a.iso_url || "");
          setSplashUserImg(a.splash_screen_image_url || a.splash_screen_image || "");
          setSplashHospitalImg(
            a.hospital_splash_screen_image_url || a.hospital_splash_screen_image || ""
          );
        }
        setScreens(j?.data?.screens || []);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const uploadAppImage = async (
    file: File | undefined,
    onDone: (key: string, previewUrl: string) => void
  ) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", "app-images");
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    const json = await res.json();
    if (res.ok && json?.data?.key) {
      onDone(json.data.key, json.data.url || resolveAppImg(json.data.key));
      toast.success("Image uploaded!");
    } else toast.error(json?.message?.error?.[0] || "Image upload failed.");
  };

  const resolveAppImg = (val?: string) => {
    if (!val) return "/backend/images/default/default.webp";
    if (val.startsWith("http") || val.startsWith("/")) return val;
    const clean = val.replace(/^app\/screens\//, "");
    return `/backend/images/app/${clean}`;
  };

  const saveSplash = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingSplash(true);
    try {
      const fd = new FormData(e.currentTarget);
      fd.set("sync_download_section", syncHomeQr ? "1" : "0");
      const res = await fetch("/api/admin/app-settings", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "App splash & store URLs saved!");
        load();
        router.refresh();
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to update app settings.");
      }
    } finally {
      setSavingSplash(false);
    }
  };

  const addOrUpdateScreen = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/onboard-screens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editingScreen
          ? {
              op: "update",
              id: editingScreen._id,
              title: newTitle,
              sub_title: newSub,
              type: newType,
              image: newImage || editingScreen.image,
            }
          : {
              op: "create",
              title: newTitle,
              sub_title: newSub,
              type: newType,
              image: newImage || undefined,
            }
      ),
    });
    if (res.ok) {
      toast.success(editingScreen ? "Onboard screen updated!" : "Onboard screen added!");
      setEditingScreen(null);
      setNewTitle("");
      setNewSub("");
      setNewImage("");
      setNewImagePreview("");
      setScreenModalOpen(false);
      load();
    } else {
      toast.error("Failed to save onboard screen.");
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <div className="custom-card p-4 bg-white rounded">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
          <div>
            <h5 className="title mb-0">App Settings</h5>
            <small className="text-muted">
              Update mobile app versions, splash screens, store URLs, and home download QR codes.
            </small>
          </div>
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <Link
              href="/admin/setup-sections?section=download-app"
              className="btn btn-sm btn-outline-primary"
            >
              <i className="las la-qrcode me-1" /> Manage Home Download Section &amp; Custom QRs
            </Link>
            <div className="btn-group">
              {(["splash", "onboard"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`}
                  onClick={() => setTab(t)}
                >
                  {t === "splash" ? "Splash Screens & URLs" : "Onboard Screens"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {tab === "splash" && (
          <form onSubmit={saveSplash} className="row g-3">
            <div className="col-md-4">
              <label className="small fw-bold">User App Version</label>
              <input
                name="version"
                className="form--control"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Hospital App Version</label>
              <input
                name="hospital_version"
                className="form--control"
                value={hospitalVersion}
                onChange={(e) => setHospitalVersion(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">URL Section Title</label>
              <input
                name="url_title"
                className="form--control"
                placeholder="e.g. Download Our Mobile App"
                value={urlTitle}
                onChange={(e) => setUrlTitle(e.target.value)}
              />
            </div>

            <div className="col-md-6">
              <label className="small fw-bold">Android Store URL (Google Play)</label>
              <input
                type="url"
                name="android_url"
                className="form--control"
                placeholder="https://play.google.com/store/apps/details?id=..."
                value={androidUrl}
                onChange={(e) => setAndroidUrl(e.target.value)}
              />
              {androidQrPreview && (
                <div className="d-flex align-items-center gap-3 mt-2 p-2 border rounded bg-light">
                  <img
                    src={androidQrPreview}
                    alt="Android QR Preview"
                    style={{ width: "80px", height: "80px", borderRadius: "6px" }}
                  />
                  <div className="small text-muted">
                    <strong className="d-block text-dark">Live Android QR Code</strong>
                    Scans directly to your Android Store URL.
                  </div>
                </div>
              )}
            </div>

            <div className="col-md-6">
              <label className="small fw-bold">iOS App Store URL</label>
              <input
                type="url"
                name="iso_url"
                className="form--control"
                placeholder="https://apps.apple.com/app/..."
                value={iosUrl}
                onChange={(e) => setIosUrl(e.target.value)}
              />
              {iosQrPreview && (
                <div className="d-flex align-items-center gap-3 mt-2 p-2 border rounded bg-light">
                  <img
                    src={iosQrPreview}
                    alt="iOS QR Preview"
                    style={{ width: "80px", height: "80px", borderRadius: "6px" }}
                  />
                  <div className="small text-muted">
                    <strong className="d-block text-dark">Live iOS QR Code</strong>
                    Scans directly to your App Store URL.
                  </div>
                </div>
              )}
            </div>

            <div className="col-12">
              <label className="d-flex align-items-center gap-2 small fw-semibold" style={{ cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={syncHomeQr}
                  onChange={(e) => setSyncHomeQr(e.target.checked)}
                />
                Sync Android &amp; iOS URLs and auto-update QR codes on the Home Page Download App section
              </label>
            </div>

            <div className="col-md-6">
              <label className="small fw-bold d-block">User Splash Image (414×896)</label>
              {splashUserImg && (
                <img
                  src={resolveAppImg(splashUserImg)}
                  alt="User Splash"
                  className="mb-2 rounded border"
                  style={{ height: "120px", objectFit: "cover" }}
                />
              )}
              <input
                type="file"
                name="splash_screen_image"
                accept="image/*"
                className="form--control"
                style={{ height: "auto" }}
              />
            </div>
            <div className="col-md-6">
              <label className="small fw-bold d-block">Hospital Splash Image (414×896)</label>
              {splashHospitalImg && (
                <img
                  src={resolveAppImg(splashHospitalImg)}
                  alt="Hospital Splash"
                  className="mb-2 rounded border"
                  style={{ height: "120px", objectFit: "cover" }}
                />
              )}
              <input
                type="file"
                name="hospital_splash_screen_image"
                accept="image/*"
                className="form--control"
                style={{ height: "auto" }}
              />
            </div>
            <div className="col-12">
              <button type="submit" className="btn--base w-100" disabled={savingSplash}>
                {savingSplash ? "Updating..." : "Update App Settings"}
              </button>
            </div>
          </form>
        )}

        {tab === "onboard" && (
          <div>
            <div className="d-flex justify-content-end mb-3">
              <button
                type="button"
                className="btn btn-sm btn--base"
                onClick={() => {
                  setEditingScreen(null);
                  setNewTitle("");
                  setNewSub("");
                  setNewImage("");
                  setNewImagePreview("");
                  setScreenModalOpen(true);
                }}
              >
                + Add Onboard Screen
              </button>
            </div>

            <AdminModal
              open={screenModalOpen || Boolean(editingScreen)}
              onClose={() => {
                setScreenModalOpen(false);
                setEditingScreen(null);
              }}
              title={editingScreen ? "Edit Onboard Screen" : "Add Onboard Screen"}
              size="lg"
            >
              <form onSubmit={addOrUpdateScreen} className="row g-3">
                <div className="col-md-5 text-center">
                  <label className="small fw-bold d-block mb-2">Screen Image</label>
                  <div className="border rounded p-3 bg-light">
                    {(newImagePreview || newImage) && (
                      <img
                        src={newImagePreview || resolveAppImg(newImage)}
                        alt="Onboard preview"
                        className="rounded border mb-2"
                        style={{ maxHeight: "160px", objectFit: "cover" }}
                      />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="form--control"
                      style={{ height: "auto" }}
                      onChange={(e) =>
                        uploadAppImage(e.target.files?.[0], (key, url) => {
                          setNewImage(key);
                          setNewImagePreview(url);
                        })
                      }
                    />
                  </div>
                </div>
                <div className="col-md-7">
                  <div className="mb-3">
                    <label className="small fw-bold mb-1">Portal Type *</label>
                    <select
                      className="form--control"
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as "USER" | "HOSPITAL")}
                    >
                      <option value="USER">USER</option>
                      <option value="HOSPITAL">HOSPITAL</option>
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="small fw-bold mb-1">Screen Title *</label>
                    <input
                      className="form--control"
                      required
                      placeholder="Screen Title"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                    />
                  </div>
                  <div className="mb-3">
                    <label className="small fw-bold mb-1">Subtitle *</label>
                    <textarea
                      className="form--control"
                      rows={3}
                      required
                      placeholder="Subtitle"
                      value={newSub}
                      onChange={(e) => setNewSub(e.target.value)}
                    />
                  </div>
                </div>
                <div className="col-12 d-flex justify-content-end gap-2 pt-3 border-top">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => {
                      setScreenModalOpen(false);
                      setEditingScreen(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn--base">
                    {editingScreen ? "Update Screen" : "Add Screen"}
                  </button>
                </div>
              </form>
            </AdminModal>

            <div className="table-responsive">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Image</th>
                    <th>Type</th>
                    <th>Title</th>
                    <th>Subtitle</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {screens.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <img
                          src={s.image_url || resolveAppImg(s.image)}
                          alt={s.title}
                          style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "6px" }}
                        />
                      </td>
                      <td>
                        <span className="badge badge--info">{s.type}</span>
                      </td>
                      <td>{String(s.title)}</td>
                      <td>{String(s.sub_title)}</td>
                      <td>
                        <SlidingSwitch
                          checked={Boolean(s.status)}
                          activeLabel="Active"
                          inactiveLabel="Disabled"
                          onChange={async () => {
                            await fetch("/api/admin/onboard-screens", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ op: "status", id: s._id }),
                            });
                            load();
                            router.refresh();
                          }}
                        />
                      </td>
                      <td>
                        <div className="d-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn--base"
                            onClick={() => {
                              setEditingScreen(s);
                              setNewTitle(s.title);
                              setNewSub(s.sub_title);
                              setNewType(s.type);
                              setNewImage(s.image);
                              setNewImagePreview(s.image_url || resolveAppImg(s.image));
                            }}
                          >
                            <i className="las la-pencil-alt" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn--danger"
                            onClick={async () => {
                              await fetch("/api/admin/onboard-screens", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ op: "delete", id: s._id }),
                              });
                              toast.success("Screen deleted.");
                              load();
                              router.refresh();
                            }}
                          >
                            <i className="las la-trash" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminAppSettingsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading app settings...</div>}>
      <AdminAppSettingsInner />
    </Suspense>
  );
}
