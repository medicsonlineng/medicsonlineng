"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function AdminSetupEmailPage() {
  const [cfg, setCfg] = useState({
    method: "smtp",
    host: "",
    port: "465",
    encryption: "ssl",
    username: "",
    password: "",
    from: "",
    app_name: "MedicsOnline",
  });
  const [testEmail, setTestEmail] = useState("");

  useEffect(() => {
    fetch("/api/admin/web-settings")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.basic?.mail_config) {
          setCfg((prev) => ({ ...prev, ...j.data.basic.mail_config }));
        }
      });
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/email-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mail_config: cfg }),
    });
    if (res.ok) toast.success("SMTP configuration saved!");
    else toast.error("Failed to save SMTP config.");
  };

  const sendTest = async () => {
    const res = await fetch("/api/admin/email-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "test", email: testEmail }),
    });
    const json = await res.json();
    if (res.ok) toast.success(json?.message?.success?.[0] || "Test mail sent!");
    else toast.error(json?.message?.error?.[0] || "Test mail failed.");
  };

  return (
    <div className="custom-card p-4 bg-white rounded">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <h5 className="title mb-0">Setup Email (SMTP Configuration)</h5>
        <div className="d-flex gap-2">
          <input className="form--control" placeholder="Test recipient email..." value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
          <button type="button" className="btn--base" onClick={sendTest}>Send Test Mail</button>
        </div>
      </div>

      <form onSubmit={saveConfig} className="row g-3">
        <div className="col-md-4">
          <label className="small fw-bold">Host</label>
          <input className="form--control" value={cfg.host} onChange={(e) => setCfg({ ...cfg, host: e.target.value })} />
        </div>
        <div className="col-md-2">
          <label className="small fw-bold">Port</label>
          <input className="form--control" value={cfg.port} onChange={(e) => setCfg({ ...cfg, port: e.target.value })} />
        </div>
        <div className="col-md-2">
          <label className="small fw-bold">Encryption</label>
          <select
            className="form--control"
            value={cfg.encryption}
            onChange={(e) => {
              const enc = e.target.value;
              setCfg({
                ...cfg,
                encryption: enc,
                port: enc === "ssl" ? "465" : enc === "tls" ? "587" : cfg.port,
              });
            }}
          >
            <option value="ssl">SSL (Port 465)</option>
            <option value="tls">TLS (Port 587)</option>
          </select>
        </div>
        <div className="col-md-4">
          <label className="small fw-bold">App / Sender Name</label>
          <input className="form--control" value={cfg.app_name} onChange={(e) => setCfg({ ...cfg, app_name: e.target.value })} />
        </div>
        <div className="col-md-4">
          <label className="small fw-bold">SMTP Username</label>
          <input className="form--control" value={cfg.username} onChange={(e) => setCfg({ ...cfg, username: e.target.value })} />
        </div>
        <div className="col-md-4">
          <label className="small fw-bold">SMTP Password</label>
          <input type="password" className="form--control" value={cfg.password} onChange={(e) => setCfg({ ...cfg, password: e.target.value })} />
        </div>
        <div className="col-md-4">
          <label className="small fw-bold">Mail From Address</label>
          <input className="form--control" value={cfg.from} onChange={(e) => setCfg({ ...cfg, from: e.target.value })} />
        </div>
        <div className="col-12 mt-3">
          <button type="submit" className="btn--base w-100">Update Email Config</button>
        </div>
      </form>
    </div>
  );
}
