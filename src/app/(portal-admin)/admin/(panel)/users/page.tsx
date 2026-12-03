"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

interface UserRow {
  _id: string;
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  status: boolean;
  email_verified: boolean;
  createdAt: string;
}

export default function AdminUsersPage() {
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [mailSubject, setMailSubject] = useState("");
  const [mailBody, setMailBody] = useState("");

  const load = () => {
    fetch(`/api/admin/users?tab=${tab}&q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => setUsers(j?.data?.users || []));
  };

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q]);

  const updateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "update", ...selected }),
    });
    if (res.ok) {
      toast.success("User updated!");
      load();
    } else toast.error("Failed to update user.");
  };

  const sendMail = async (username?: string) => {
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        username
          ? { op: "send-mail", username, subject: mailSubject, message: mailBody }
          : { op: "bulk-mail", user_type: tab, subject: mailSubject, message: mailBody }
      ),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(json?.message?.success?.[0] || "Email sent!");
      setMailSubject("");
      setMailBody("");
    } else toast.error(json?.message?.error?.[0] || "Email failed.");
  };

  const impersonate = async (username: string) => {
    const res = await fetch("/api/auth/admin/impersonate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "user", username }),
    });
    const json = await res.json();
    if (res.ok && json?.data?.redirect) {
      window.open(json.data.redirect, "_blank");
    }
  };

  return (
    <div>
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h5 className="title mb-0">User Care</h5>
          <div className="d-flex flex-wrap gap-2">
            {(["all", "active", "email-unverified", "banned"] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`}
                onClick={() => setTab(t)}
              >
                {t.replace("-", " ").toUpperCase()}
              </button>
            ))}
            <input
              className="form--control"
              style={{ width: "220px" }}
              placeholder="Search user..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Full Name</th>
                <th>Email</th>
                <th>Email Status</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>@{u.username}</td>
                  <td>{u.firstname} {u.lastname}</td>
                  <td>{u.email}</td>
                  <td>
                    <span className={`badge ${u.email_verified ? "badge--success" : "badge--warning"}`}>
                      {u.email_verified ? "Verified" : "Unverified"}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${u.status ? "badge--success" : "badge--danger"}`}>
                      {u.status ? "Active" : "Banned"}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="btn btn-sm text-white me-1" style={{ background: "#7367f0" }} onClick={() => setSelected(u)}>
                      <i className="las la-info-circle" />
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => impersonate(u.username)} title="Login as User">
                      <i className="las la-sign-in-alt" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="mt-4 p-4 bg-white rounded">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">User Details — @{selected.username}</h5>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setSelected(null)}>Close</button>
          </div>
          <form onSubmit={updateUser} className="row g-3 mb-4">
            <div className="col-md-4">
              <label className="small fw-bold">First Name</label>
              <input className="form--control" value={selected.firstname} onChange={(e) => setSelected({ ...selected, firstname: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Last Name</label>
              <input className="form--control" value={selected.lastname} onChange={(e) => setSelected({ ...selected, lastname: e.target.value })} />
            </div>
            <div className="col-md-2 d-flex align-items-end gap-2">
              <label className="small fw-bold d-flex align-items-center gap-1">
                <input type="checkbox" checked={selected.status} onChange={(e) => setSelected({ ...selected, status: e.target.checked })} />
                Active
              </label>
            </div>
            <div className="col-md-2 d-flex align-items-end gap-2">
              <label className="small fw-bold d-flex align-items-center gap-1">
                <input type="checkbox" checked={selected.email_verified} onChange={(e) => setSelected({ ...selected, email_verified: e.target.checked })} />
                Email Verified
              </label>
            </div>
            <div className="col-12">
              <button type="submit" className="btn--base">Update User</button>
            </div>
          </form>

          <div className="border-top pt-3">
            <h6>Send Email to {selected.email}</h6>
            <div className="row g-2">
              <div className="col-md-4">
                <input className="form--control" placeholder="Subject" value={mailSubject} onChange={(e) => setMailSubject(e.target.value)} />
              </div>
              <div className="col-md-6">
                <input className="form--control" placeholder="Message..." value={mailBody} onChange={(e) => setMailBody(e.target.value)} />
              </div>
              <div className="col-md-2">
                <button type="button" className="btn--base w-100" onClick={() => sendMail(selected.username)}>Send</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
