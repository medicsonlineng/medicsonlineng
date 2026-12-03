"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

interface UserRow {
  _id: string;
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  mobile_code?: string;
  mobile?: string;
  status: boolean;
  email_verified: boolean;
  sms_verified?: boolean;
  kyc_verified?: number;
  address?: {
    country?: string;
    state?: string;
    city?: string;
    zip?: string;
    address?: string;
  };
  createdAt: string;
}

interface LoginLogRow {
  _id: string;
  user_ip?: string;
  city?: string;
  country?: string;
  browser?: string;
  os?: string;
  createdAt: string;
}

interface MailLogRow {
  _id: string;
  subject: string;
  message: string;
  createdAt: string;
}

function AdminUsersInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") || "all";
  const [tab, setTab] = useState(tabParam);
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [loginLogs, setLoginLogs] = useState<LoginLogRow[]>([]);
  const [mailLogs, setMailLogs] = useState<MailLogRow[]>([]);
  const [bookingsCount, setBookingsCount] = useState(0);
  const [mailSubject, setMailSubject] = useState("");
  const [mailBody, setMailBody] = useState("");
  const [bulkGroup, setBulkGroup] = useState("all");
  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkBody, setBulkBody] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setTab(tabParam);
  }, [tabParam]);

  const load = () => {
    if (tab === "email-users") return;
    fetch(`/api/admin/users?tab=${tab}&q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => setUsers(j?.data?.users || []));
  };

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q]);

  const inspectUser = async (username: string) => {
    const res = await fetch(`/api/admin/users?username=${encodeURIComponent(username)}`);
    const json = await res.json();
    if (json?.data?.user) {
      setSelected(json.data.user);
      setLoginLogs(json.data.loginLogs || []);
      setMailLogs(json.data.mailLogs || []);
      setBookingsCount(json.data.bookingsCount || 0);
    }
  };

  const updateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "update",
        username: selected.username,
        firstname: selected.firstname,
        lastname: selected.lastname,
        status: selected.status,
        email_verified: selected.email_verified,
        sms_verified: selected.sms_verified,
        kyc_verified: selected.kyc_verified,
        country: selected.address?.country || "Nigeria",
        state: selected.address?.state || "",
        city: selected.address?.city || "",
        zip: selected.address?.zip || "",
        address: selected.address?.address || "",
      }),
    });
    if (res.ok) {
      toast.success("User updated!");
      load();
      inspectUser(selected.username);
    } else toast.error("Failed to update user.");
  };

  const sendSingleMail = async (username: string) => {
    if (!mailSubject.trim() || !mailBody.trim()) {
      return toast.error("Subject and message are required.");
    }
    setSending(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "send-mail", username, subject: mailSubject, message: mailBody }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "Email sent!");
        setMailSubject("");
        setMailBody("");
        inspectUser(username);
      } else toast.error(json?.message?.error?.[0] || "Email failed.");
    } finally {
      setSending(false);
    }
  };

  const sendBulkMail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "bulk-mail",
          user_type: bulkGroup,
          subject: bulkSubject,
          message: bulkBody,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "Broadcast sent!");
        setBulkSubject("");
        setBulkBody("");
      } else toast.error(json?.message?.error?.[0] || "Email failed.");
    } finally {
      setSending(false);
    }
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
            {([
              ["all", "ALL USERS"],
              ["active", "ACTIVE"],
              ["email-unverified", "EMAIL UNVERIFIED"],
              ["banned", "BANNED"],
              ["email-users", "EMAIL TO USERS"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`btn btn-sm ${tab === key ? "btn--base text-white" : "btn-outline-secondary"}`}
                onClick={() => {
                  setTab(key);
                  setSelected(null);
                }}
              >
                {label}
              </button>
            ))}
            {tab !== "email-users" && (
              <input
                className="form--control"
                style={{ width: "220px" }}
                placeholder="Search user..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            )}
          </div>
        </div>

        {tab === "email-users" ? (
          <form onSubmit={sendBulkMail} className="p-4 bg-light border rounded">
            <h6 className="mb-3">Email To All / Selected Users</h6>
            <div className="row g-3">
              <div className="col-md-4">
                <label className="small fw-bold">Recipient Group</label>
                <select className="form--control" value={bulkGroup} onChange={(e) => setBulkGroup(e.target.value)}>
                  <option value="all">All Users</option>
                  <option value="active">Active Users</option>
                  <option value="email-unverified">Email Unverified Users</option>
                  <option value="banned">Banned Users</option>
                </select>
              </div>
              <div className="col-md-8">
                <label className="small fw-bold">Subject *</label>
                <input className="form--control" required value={bulkSubject} onChange={(e) => setBulkSubject(e.target.value)} placeholder="Write subject..." />
              </div>
              <div className="col-12">
                <label className="small fw-bold">Message *</label>
                <textarea className="form--control" rows={5} required value={bulkBody} onChange={(e) => setBulkBody(e.target.value)} placeholder="Write email message..." />
              </div>
              <div className="col-12">
                <button type="submit" className="btn--base" disabled={sending}>
                  {sending ? "Sending..." : "Send Mail"}
                </button>
              </div>
            </div>
          </form>
        ) : (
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
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4">No users found.</td>
                  </tr>
                ) : (
                  users.map((u) => (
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
                        <button type="button" className="btn btn-sm btn--base me-1" onClick={() => inspectUser(u.username)} title="User Details">
                          <i className="las la-info-circle" />
                        </button>
                        <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => impersonate(u.username)} title="Login as User">
                          <i className="las la-sign-in-alt" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="mt-4 p-4 bg-white rounded border">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 className="mb-0">User Details — @{selected.username}</h5>
              <small className="text-muted">Total Bookings: {bookingsCount}</small>
            </div>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-sm btn--primary"
                onClick={async () => {
                  const res = await fetch("/api/auth/admin/impersonate", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ type: "user", username: selected.username }),
                  });
                  const json = await res.json();
                  if (res.ok && json?.data?.redirect) {
                    window.open(json.data.redirect, "_blank");
                  } else {
                    toast.error(json?.message?.error?.[0] || "Could not login as user.");
                  }
                }}
              >
                <i className="las la-sign-in-alt me-1" /> Login as User
              </button>
              <button type="button" className="btn btn-sm btn--secondary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
          <form onSubmit={updateUser} className="row g-3 mb-4">
            <div className="col-md-4">
              <label className="small fw-bold">First Name</label>
              <input className="form--control" value={selected.firstname} onChange={(e) => setSelected({ ...selected, firstname: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Last Name</label>
              <input className="form--control" value={selected.lastname || ""} onChange={(e) => setSelected({ ...selected, lastname: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Country</label>
              <input
                className="form--control"
                value={selected.address?.country || "Nigeria"}
                onChange={(e) => setSelected({ ...selected, address: { ...selected.address, country: e.target.value } })}
              />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">State</label>
              <input
                className="form--control"
                value={selected.address?.state || ""}
                onChange={(e) => setSelected({ ...selected, address: { ...selected.address, state: e.target.value } })}
              />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">City</label>
              <input
                className="form--control"
                value={selected.address?.city || ""}
                onChange={(e) => setSelected({ ...selected, address: { ...selected.address, city: e.target.value } })}
              />
            </div>
            <div className="col-md-6">
              <label className="small fw-bold">Address</label>
              <input
                className="form--control"
                value={selected.address?.address || ""}
                onChange={(e) => setSelected({ ...selected, address: { ...selected.address, address: e.target.value } })}
              />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold d-block mb-1">Account Status</label>
              <SlidingSwitch checked={selected.status} activeLabel="Active" inactiveLabel="Banned" onChange={() => setSelected({ ...selected, status: !selected.status })} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold d-block mb-1">Email Verification</label>
              <SlidingSwitch checked={selected.email_verified} activeLabel="Verified" inactiveLabel="Unverified" onChange={() => setSelected({ ...selected, email_verified: !selected.email_verified })} />
            </div>
            <div className="col-md-4 d-flex align-items-end">
              <button type="submit" className="btn--base w-100">Update User</button>
            </div>
          </form>

          <div className="border-top pt-3 mb-4">
            <h6>Send Email to {selected.email}</h6>
            <div className="row g-2">
              <div className="col-md-4">
                <input className="form--control" placeholder="Subject" value={mailSubject} onChange={(e) => setMailSubject(e.target.value)} />
              </div>
              <div className="col-md-6">
                <input className="form--control" placeholder="Message..." value={mailBody} onChange={(e) => setMailBody(e.target.value)} />
              </div>
              <div className="col-md-2">
                <button type="button" className="btn--base w-100" disabled={sending} onClick={() => sendSingleMail(selected.username)}>
                  {sending ? "..." : "Send"}
                </button>
              </div>
            </div>
          </div>

          <div className="row g-3 border-top pt-3">
            <div className="col-md-6">
              <h6>Recent Login Logs</h6>
              {loginLogs.length === 0 ? (
                <p className="small text-muted">No login logs recorded.</p>
              ) : (
                <ul className="list-group small">
                  {loginLogs.slice(0, 8).map((l) => (
                    <li key={l._id} className="list-group-item d-flex justify-content-between">
                      <span>{l.user_ip || "N/A"} ({l.browser || "-"} / {l.os || "-"})</span>
                      <span className="text-muted">{new Date(l.createdAt).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="col-md-6">
              <h6>Sent Mail Logs</h6>
              {mailLogs.length === 0 ? (
                <p className="small text-muted">No admin mails sent to this user yet.</p>
              ) : (
                <ul className="list-group small">
                  {mailLogs.slice(0, 8).map((m) => (
                    <li key={m._id} className="list-group-item">
                      <strong>{m.subject}</strong>
                      <div className="text-muted small">{new Date(m.createdAt).toLocaleString()}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading users...</div>}>
      <AdminUsersInner />
    </Suspense>
  );
}
