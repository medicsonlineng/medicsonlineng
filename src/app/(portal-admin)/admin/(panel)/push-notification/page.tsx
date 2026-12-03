"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";

function AdminPushNotificationInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") === "send" ? "send" : "config";
  const [tab, setTab] = useState<"config" | "send">(tabParam);
  const [beams, setBeams] = useState({ method: "pusher", instance_id: "", primary_key: "" });
  const [broadcast, setBroadcast] = useState({ method: "pusher", app_id: "", primary_key: "", secret_key: "", cluster: "ap2" });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [records, setRecords] = useState<Array<{ _id: string; message?: { title?: string; body?: string }; createdAt: string }>>([]);

  useEffect(() => {
    setTab(tabParam);
  }, [tabParam]);

  const load = () => {
    fetch("/api/admin/push-notifications")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.config) setBeams((p) => ({ ...p, ...j.data.config }));
        if (j?.data?.broadcast) setBroadcast((p) => ({ ...p, ...j.data.broadcast }));
        setRecords(j?.data?.records || []);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/push-notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "config",
        push_notification_config: beams,
        broadcast_config: broadcast,
      }),
    });
    if (res.ok) toast.success("Pusher Beams & Channels config saved!");
  };

  const sendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/push-notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "send", title, body }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(json?.message?.success?.[0] || "Notification dispatched!");
      setTitle("");
      setBody("");
      load();
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <div className="custom-card p-4 bg-white rounded">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
          <h5 className="title mb-0">Push Notification Center</h5>
          <div className="btn-group">
            <button type="button" className={`btn btn-sm ${tab === "config" ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab("config")}>
              Setup Notification
            </button>
            <button type="button" className={`btn btn-sm ${tab === "send" ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab("send")}>
              Send Notification
            </button>
          </div>
        </div>

        {tab === "send" ? (
          <form onSubmit={sendPush} className="row g-3">
            <div className="col-md-5"><input className="form--control" required placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div className="col-md-5"><input className="form--control" required placeholder="Notification Body" value={body} onChange={(e) => setBody(e.target.value)} /></div>
            <div className="col-md-2"><button type="submit" className="btn--base w-100">Send</button></div>
          </form>
        ) : (
          <form onSubmit={saveConfig} className="row g-3">
            <div className="col-md-6"><label className="small fw-bold">Beams Instance ID</label><input className="form--control" value={beams.instance_id} onChange={(e) => setBeams({ ...beams, instance_id: e.target.value })} /></div>
            <div className="col-md-6"><label className="small fw-bold">Beams Primary Key</label><input className="form--control" value={beams.primary_key} onChange={(e) => setBeams({ ...beams, primary_key: e.target.value })} /></div>
            <div className="col-md-3"><label className="small fw-bold">Pusher App ID</label><input className="form--control" value={broadcast.app_id} onChange={(e) => setBroadcast({ ...broadcast, app_id: e.target.value })} /></div>
            <div className="col-md-3"><label className="small fw-bold">Pusher Key</label><input className="form--control" value={broadcast.primary_key} onChange={(e) => setBroadcast({ ...broadcast, primary_key: e.target.value })} /></div>
            <div className="col-md-3"><label className="small fw-bold">Pusher Secret</label><input className="form--control" value={broadcast.secret_key} onChange={(e) => setBroadcast({ ...broadcast, secret_key: e.target.value })} /></div>
            <div className="col-md-3"><label className="small fw-bold">Cluster</label><input className="form--control" value={broadcast.cluster} onChange={(e) => setBroadcast({ ...broadcast, cluster: e.target.value })} /></div>
            <div className="col-12"><button type="submit" className="btn--base w-100">Save Configuration</button></div>
          </form>
        )}
      </div>

      <div className="table-area">
        <h6 className="title mb-3">Recent Push History</h6>
        <table className="custom-table">
          <thead><tr><th>Title</th><th>Body</th><th>Sent At</th></tr></thead>
          <tbody>
            {records.length === 0 ? (
              <tr><td colSpan={3} className="text-center py-3">No notifications sent yet.</td></tr>
            ) : (
              records.map((r) => (
                <tr key={r._id}>
                  <td>{r.message?.title}</td>
                  <td>{r.message?.body}</td>
                  <td>{new Date(r.createdAt).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminPushNotificationPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading notifications...</div>}>
      <AdminPushNotificationInner />
    </Suspense>
  );
}
