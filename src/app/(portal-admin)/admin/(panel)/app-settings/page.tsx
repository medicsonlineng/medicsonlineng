"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

interface OnboardRow {
  _id: string;
  title: string;
  sub_title: string;
  image: string;
  type: "USER" | "HOSPITAL";
  status: boolean;
}

export default function AdminAppSettingsPage() {
  const [version, setVersion] = useState("1.0.1");
  const [hospitalVersion, setHospitalVersion] = useState("1.0.1");
  const [androidUrl, setAndroidUrl] = useState("");
  const [iosUrl, setIosUrl] = useState("");
  const [screens, setScreens] = useState<OnboardRow[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newSub, setNewSub] = useState("");
  const [newType, setNewType] = useState<"USER" | "HOSPITAL">("USER");

  const load = () => {
    fetch("/api/admin/app-settings")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.appSettings) {
          setVersion(j.data.appSettings.version || "1.0.1");
          setHospitalVersion(j.data.appSettings.hospital_version || "1.0.1");
          setAndroidUrl(j.data.appSettings.android_url || "");
          setIosUrl(j.data.appSettings.iso_url || "");
        }
        setScreens(j?.data?.screens || []);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const saveSplash = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/admin/app-settings", { method: "POST", body: fd });
    if (res.ok) toast.success("App splash & store URLs saved!");
    else toast.error("Failed to update app settings.");
  };

  const addScreen = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/onboard-screens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "create", title: newTitle, sub_title: newSub, type: newType }),
    });
    if (res.ok) {
      toast.success("Onboard screen added!");
      setNewTitle("");
      setNewSub("");
      load();
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <div className="custom-card p-4 bg-white rounded">
        <h5 className="title mb-3">Splash Screens (414×896 Crop) & App Store URLs</h5>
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
            <label className="small fw-bold">User Splash Image</label>
            <input type="file" name="splash_screen_image" accept="image/*" className="form--control" />
          </div>
          <div className="col-md-6">
            <label className="small fw-bold">Hospital Splash Image</label>
            <input type="file" name="hospital_splash_screen_image" accept="image/*" className="form--control" />
          </div>
          <div className="col-12">
            <button type="submit" className="btn--base w-100">Update App Settings</button>
          </div>
        </form>
      </div>

      <div className="table-area">
        <h5 className="title mb-3">Mobile Onboarding Screens</h5>
        <form onSubmit={addScreen} className="row g-2 mb-4 p-3 bg-light rounded">
          <div className="col-md-3">
            <input className="form--control" required placeholder="Screen Title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          </div>
          <div className="col-md-5">
            <input className="form--control" required placeholder="Subtitle" value={newSub} onChange={(e) => setNewSub(e.target.value)} />
          </div>
          <div className="col-md-2">
            <select className="form--control" value={newType} onChange={(e) => setNewType(e.target.value as "USER" | "HOSPITAL")}>
              <option value="USER">USER</option>
              <option value="HOSPITAL">HOSPITAL</option>
            </select>
          </div>
          <div className="col-md-2">
            <button type="submit" className="btn--base w-100">+ Add</button>
          </div>
        </form>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr><th>Type</th><th>Title</th><th>Subtitle</th><th>Action</th></tr>
            </thead>
            <tbody>
              {screens.map((s) => (
                <tr key={s._id}>
                  <td><span className="badge badge--info">{s.type}</span></td>
                  <td>{String(s.title)}</td>
                  <td>{String(s.sub_title)}</td>
                  <td>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
