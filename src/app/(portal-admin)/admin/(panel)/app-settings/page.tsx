"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import AdminModal from "@/components/admin/AdminModal";

interface OnboardRow {
  _id: string;
  title: string;
  sub_title: string;
  image: string;
  type: "USER" | "HOSPITAL";
  status: boolean;
}

function AdminAppSettingsInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab = tabParam === "onboard" ? "onboard" : "splash";
  const [tab, setTab] = useState<"splash" | "onboard">(initialTab);
  const [version, setVersion] = useState("1.0.1");
  const [hospitalVersion, setHospitalVersion] = useState("1.0.1");
  const [androidUrl, setAndroidUrl] = useState("");
  const [iosUrl, setIosUrl] = useState("");
  const [splashUserImg, setSplashUserImg] = useState("");
  const [splashHospitalImg, setSplashHospitalImg] = useState("");
  const [screens, setScreens] = useState<OnboardRow[]>([]);
  const [screenModalOpen, setScreenModalOpen] = useState(false);
  const [editingScreen, setEditingScreen] = useState<OnboardRow | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newSub, setNewSub] = useState("");
  const [newType, setNewType] = useState<"USER" | "HOSPITAL">("USER");
  const [newImage, setNewImage] = useState("");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = () => {
    fetch("/api/admin/app-settings")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.appSettings) {
          setVersion(j.data.appSettings.version || "1.0.1");
          setHospitalVersion(j.data.appSettings.hospital_version || "1.0.1");
          setAndroidUrl(j.data.appSettings.android_url || "");
          setIosUrl(j.data.appSettings.iso_url || "");
          setSplashUserImg(j.data.appSettings.splash_screen_image || "");
          setSplashHospitalImg(j.data.appSettings.hospital_splash_screen_image || "");
        }
        setScreens(j?.data?.screens || []);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const uploadAppImage = async (file: File | undefined, onDone: (key: string) => void) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", "app-images");
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    const json = await res.json();
    if (res.ok && json?.data?.key) {
      onDone(json.data.key);
      toast.success("Image uploaded!");
    } else toast.error("Image upload failed.");
  };

  const resolveAppImg = (val?: string) => {
    if (!val) return "/backend/images/default/default.webp";
    if (val.startsWith("http") || val.startsWith("/")) return val;
    return `/backend/images/app/${val}`;
  };

  const saveSplash = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/admin/app-settings", { method: "POST", body: fd });
    if (res.ok) {
      toast.success("App splash & store URLs saved!");
      load();
    } else toast.error("Failed to update app settings.");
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
      load();
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <div className="custom-card p-4 bg-white rounded">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
          <h5 className="title mb-0">App Settings</h5>
          <div className="btn-group">
            {(["splash", "onboard"] as const).map((t) => (
              <button key={t} type="button" className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab(t)}>
                {t === "splash" ? "Splash Screens & URLs" : "Onboard Screens"}
              </button>
            ))}
          </div>
        </div>

        {tab === "splash" && (
          <form onSubmit={saveSplash} className="row g-3">
            <div className="col-md-3">
              <label className="small fw-bold">User App Version</label>
              <input name="version" className="form--control" value={version} onChange={(e) => setVersion(e.target.value)} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">Hospital App Version</label>
              <input name="hospital_version" className="form--control" value={hospitalVersion} onChange={(e) => setHospitalVersion(e.target.value)} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">Android Store URL</label>
              <input name="android_url" className="form--control" value={androidUrl} onChange={(e) => setAndroidUrl(e.target.value)} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">iOS App Store URL</label>
              <input name="iso_url" className="form--control" value={iosUrl} onChange={(e) => setIosUrl(e.target.value)} />
            </div>
            <div className="col-md-6">
              <label className="small fw-bold d-block">User Splash Image (414×896)</label>
              {splashUserImg && (
                <img src={resolveAppImg(splashUserImg)} alt="User Splash" className="mb-2 rounded border" style={{ height: "120px", objectFit: "cover" }} />
              )}
              <input type="file" name="splash_screen_image" accept="image/*" className="form--control" style={{ height: "auto" }} />
            </div>
            <div className="col-md-6">
              <label className="small fw-bold d-block">Hospital Splash Image (414×896)</label>
              {splashHospitalImg && (
                <img src={resolveAppImg(splashHospitalImg)} alt="Hospital Splash" className="mb-2 rounded border" style={{ height: "120px", objectFit: "cover" }} />
              )}
              <input type="file" name="hospital_splash_screen_image" accept="image/*" className="form--control" style={{ height: "auto" }} />
            </div>
            <div className="col-12">
              <button type="submit" className="btn--base w-100">Update App Settings</button>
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
              <form
                onSubmit={async (e) => {
                  await addOrUpdateScreen(e);
                  setScreenModalOpen(false);
                }}
                className="row g-3"
              >
                <div className="col-md-5 text-center">
                  <label className="small fw-bold d-block mb-2">Screen Image</label>
                  <div className="border rounded p-3 bg-light">
                    {newImage && (
                      <img
                        src={resolveAppImg(newImage)}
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
                      onChange={(e) => uploadAppImage(e.target.files?.[0], setNewImage)}
                    />
                  </div>
                </div>
                <div className="col-md-7">
                  <div className="mb-3">
                    <label className="small fw-bold mb-1">Portal Type *</label>
                    <select className="form--control" value={newType} onChange={(e) => setNewType(e.target.value as "USER" | "HOSPITAL")}>
                      <option value="USER">USER</option>
                      <option value="HOSPITAL">HOSPITAL</option>
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="small fw-bold mb-1">Screen Title *</label>
                    <input className="form--control" required placeholder="Screen Title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
                  </div>
                  <div className="mb-3">
                    <label className="small fw-bold mb-1">Subtitle *</label>
                    <textarea className="form--control" rows={3} required placeholder="Subtitle" value={newSub} onChange={(e) => setNewSub(e.target.value)} />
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
                  <tr><th>Image</th><th>Type</th><th>Title</th><th>Subtitle</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {screens.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <img src={resolveAppImg(s.image)} alt={s.title} style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "6px" }} />
                      </td>
                      <td><span className="badge badge--info">{s.type}</span></td>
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
                              load();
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
