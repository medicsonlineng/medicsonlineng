"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

export default function AdminSystemMaintenancePage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState(false);

  useEffect(() => {
    fetch("/api/admin/maintenance", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.maintenance) {
          setTitle(j.data.maintenance.title || "");
          setDetails(j.data.maintenance.details || "");
          setStatus(Boolean(j.data.maintenance.status));
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/maintenance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, details, status }),
    });
    if (res.ok) {
      toast.success("System maintenance settings updated!");
      router.refresh();
    } else toast.error("Failed to save.");
  };

  return (
    <div className="custom-card p-4 bg-white rounded">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h5 className="title mb-0">System Maintenance</h5>
        <SlidingSwitch checked={status} activeLabel="Enabled" inactiveLabel="Disabled" onChange={() => setStatus((v) => !v)} />
      </div>
      <form onSubmit={handleSave}>
        <div className="mb-3">
          <label className="small fw-bold">Maintenance Title</label>
          <input className="form--control" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="mb-3">
          <label className="small fw-bold">Details (HTML supported)</label>
          <textarea className="form--control" value={details} onChange={(e) => setDetails(e.target.value)} />
        </div>
        <button type="submit" className="btn--base w-100">Update Maintenance Mode</button>
      </form>
    </div>
  );
}
