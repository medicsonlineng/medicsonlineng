"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

export default function AdminCookiePage() {
  const router = useRouter();
  const [status, setStatus] = useState(true);
  const [link, setLink] = useState("privacy-policy");
  const [desc, setDesc] = useState("");

  useEffect(() => {
    fetch("/api/admin/cookie", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.cookie) {
          setStatus(Boolean(j.data.cookie.status));
          setLink(j.data.cookie.link || "privacy-policy");
          setDesc(j.data.cookie.desc || "");
        }
      });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/cookie", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, link, desc }),
    });
    if (res.ok) {
      toast.success("GDPR Cookie settings updated!");
      router.refresh();
    }
  };

  return (
    <div className="custom-card p-4 bg-white rounded">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h5 className="title mb-0">GDPR Cookie Consent</h5>
        <SlidingSwitch checked={status} activeLabel="Enabled" inactiveLabel="Disabled" onChange={() => setStatus((v) => !v)} />
      </div>
      <form onSubmit={save}>
        <div className="mb-3">
          <label className="small fw-bold">Privacy Policy Link Slug</label>
          <input className="form--control" value={link} onChange={(e) => setLink(e.target.value)} />
        </div>
        <div className="mb-3">
          <label className="small fw-bold">Cookie Notice Text</label>
          <textarea className="form--control" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <button type="submit" className="btn--base w-100">Update Cookie Settings</button>
      </form>
    </div>
  );
}
