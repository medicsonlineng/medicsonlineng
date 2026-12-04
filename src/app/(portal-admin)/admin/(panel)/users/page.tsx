"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import RichTextEditor from "@/components/admin/RichTextEditor";

interface UserRow {
  _id: string;
  firstname: string;
  lastname?: string;
  username: string;
  email: string;
  mobile_code?: string;
  mobile?: string;
  full_mobile?: string;
  image?: string;
  image_url?: string;
  status: boolean;
  email_verified: boolean;
  sms_verified: boolean;
  kyc_verified: number;
  two_factor_verified?: boolean;
  two_factor_status?: boolean;
  address?: { country?: string; state?: string; city?: string; zip?: string; address?: string };
  createdAt: string;
}

interface LoginLog {
  _id: string;
  ip?: string;
  mac?: string;
  country?: string;
  city?: string;
  browser?: string;
  os?: string;
  createdAt: string;
}

interface MailLog {
  _id: string;
  method?: string;
  subject: string;
  message?: string;
  createdAt: string;
}

interface UserKpis {
  totalBookings: number;
  completedBookings: number;
  pendingBookings: number;
  canceledBookings: number;
  serviceBookingsCount: number;
  totalSpent: number;
}

interface CountryOpt {
  id: number;
  name: string;
  phone_code?: string;
}

const PAGE_SIZE = 12;

function stripHtml(html?: string): string {
  if (!html) return "-";
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function AdminUsersInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab =
    tabParam === "active" ||
    tabParam === "email-unverified" ||
    tabParam === "banned"
      ? tabParam
      : tabParam === "email-to-users" || tabParam === "email-users"
      ? "email-to-users"
      : "all";

  const [tab, setTab] = useState<"all" | "active" | "email-unverified" | "banned" | "email-to-users">(initialTab);
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [countries, setCountries] = useState<CountryOpt[]>([]);

  // Detail state
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [lastLogin, setLastLogin] = useState<string | null>(null);
  const [kpis, setKpis] = useState<UserKpis | null>(null);
  const [curSymbol, setCurSymbol] = useState("₦");
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [mailLogs, setMailLogs] = useState<MailLog[]>([]);
  const [saving, setSaving] = useState(false);

  // Modals
  const [sendMailOpen, setSendMailOpen] = useState(false);
  const [loginLogsOpen, setLoginLogsOpen] = useState(false);
  const [mailLogsOpen, setMailLogsOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Single user email form
  const [mailSubject, setMailSubject] = useState("");
  const [mailMessage, setMailMessage] = useState("");
  const [sendingMail, setSendingMail] = useState(false);

  // Bulk email form
  const [bulkGroup, setBulkGroup] = useState("all");
  const [bulkSubject, setBulkSubject] = useState("");
  const [bulkMessage, setBulkMessage] = useState("");
  const [sendingBulk, setSendingBulk] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    fetch("/api/global?type=countries")
      .then((r) => r.json())
      .then((j) => setCountries(j?.data?.countries || []))
      .catch(() => {});
  }, []);

  const load = async (activeTab = tab, query = q) => {
    if (activeTab === "email-to-users") return;
    setLoading(true);
    try {
      const r = await fetch(`/api/admin/users?tab=${activeTab}&q=${encodeURIComponent(query)}`);
      const j = await r.json();
      setUsers(j?.data?.users || []);
      setPage(1);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(tab, q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const inspectUser = async (username: string) => {
    const res = await fetch(`/api/admin/users?username=${encodeURIComponent(username)}`);
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || "Failed to load user details.");
      return;
    }
    if (json?.data?.user) {
      setSelected(json.data.user);
      setLastLogin(json.data.lastLogin || null);
      setKpis(json.data.kpis || null);
      if (json.data.currency?.symbol) setCurSymbol(json.data.currency.symbol);
      setLoginLogs(json.data.loginLogs || []);
      setMailLogs(json.data.mailLogs || []);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const saveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "update",
          username: selected.username,
          firstname: selected.firstname,
          lastname: selected.lastname || "",
          mobile_code: selected.mobile_code || "",
          mobile: selected.mobile || "",
          status: selected.status,
          email_verified: selected.email_verified,
          sms_verified: selected.sms_verified,
          kyc_verified: selected.kyc_verified,
          two_factor_verified: Boolean(selected.two_factor_verified),
          two_factor_status: Boolean(selected.two_factor_status),
          country: selected.address?.country || "",
          state: selected.address?.state || "",
          city: selected.address?.city || "",
          zip: selected.address?.zip || "",
          address: selected.address?.address || "",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "User details updated!");
        load();
        inspectUser(selected.username);
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to update user.");
      }
    } finally {
      setSaving(false);
    }
  };

  const sendSingleMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!mailSubject.trim() || !stripHtml(mailMessage)) {
      toast.error("Subject and message are required.");
      return;
    }
    setSendingMail(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "send-mail",
          username: selected.username,
          subject: mailSubject,
          message: mailMessage,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success("Email sent to user!");
        setMailSubject("");
        setMailMessage("");
        setSendMailOpen(false);
        inspectUser(selected.username);
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to send email.");
      }
    } finally {
      setSendingMail(false);
    }
  };

  const sendBulkMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkSubject.trim() || !stripHtml(bulkMessage)) {
      toast.error("Subject and message are required.");
      return;
    }
    setSendingBulk(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "bulk-mail",
          user_type: bulkGroup,
          subject: bulkSubject,
          message: bulkMessage,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "Broadcast sent!");
        setBulkSubject("");
        setBulkMessage("");
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to send broadcast.");
      }
    } finally {
      setSendingBulk(false);
    }
  };

  const impersonate = async (username: string) => {
    const res = await fetch("/api/auth/admin/impersonate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "user", username }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.data?.redirect) {
      window.open(json.data.redirect, "_blank");
    } else {
      toast.error(json?.message?.error?.[0] || "Could not log in as user.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", username: deleteTarget.username }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed to delete user.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "User deleted!");
      if (selected?.username === deleteTarget.username) setSelected(null);
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(users.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageUsers = users.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div>
      {/* User Details Panel (PHP User Care Details Layout) */}
      {selected && (
        <div className="mb-4 d-flex flex-column gap-4">
          {/* KPI Cards */}
          {kpis && (
            <div className="row g-3">
              {[
                { label: "Total Bookings", value: String(kpis.totalBookings), icon: "las la-calendar-check", color: "#7367f0" },
                { label: "Completed", value: String(kpis.completedBookings), icon: "las la-check-circle", color: "#28c76f" },
                { label: "Pending", value: String(kpis.pendingBookings), icon: "las la-clock", color: "#ff9f43" },
                { label: "Home Services", value: String(kpis.serviceBookingsCount), icon: "las la-ambulance", color: "#00cfe8" },
                { label: "Total Spent", value: `${curSymbol}${Number(kpis.totalSpent || 0).toFixed(2)}`, icon: "las la-wallet", color: "#ea5455" },
              ].map((card) => (
                <div key={card.label} className="col-xl col-md-4 col-sm-6">
                  <div className="custom-card p-3 bg-white rounded h-100 d-flex align-items-center justify-content-between">
                    <div>
                      <div className="small text-muted">{card.label}</div>
                      <div className="fs-5 fw-bold mt-1">{card.value}</div>
                    </div>
                    <div
                      style={{
                        width: "42px",
                        height: "42px",
                        borderRadius: "10px",
                        background: `${card.color}18`,
                        color: card.color,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "22px",
                      }}
                    >
                      <i className={card.icon} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PHP 3-Column User Overview Card */}
          <div className="custom-card p-4 bg-white rounded">
            <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
              <h5 className="mb-0">User Overview</h5>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => setSelected(null)}
              >
                <i className="las la-arrow-left me-1" /> Back to User List
              </button>
            </div>
            <div className="row g-4 align-items-center">
              <div className="col-lg-4 d-flex flex-column gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn--info text-start"
                  onClick={() => setLoginLogsOpen(true)}
                >
                  <i className="las la-history me-2" /> Login Logs ({loginLogs.length})
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn--primary text-start"
                  onClick={() => setSendMailOpen(true)}
                >
                  <i className="las la-envelope me-2" /> Send Email
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn--success text-start"
                  onClick={() => impersonate(selected.username)}
                >
                  <i className="las la-sign-in-alt me-2" /> Login as Member
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn--warning text-start"
                  onClick={() => setMailLogsOpen(true)}
                >
                  <i className="las la-mail-bulk me-2" /> Email Logs ({mailLogs.length})
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn--danger text-start"
                  onClick={() => setDeleteTarget(selected)}
                >
                  <i className="las la-trash me-2" /> Delete User
                </button>
              </div>

              <div className="col-lg-4 text-center">
                <img
                  src={selected.image_url || "/backend/images/default/profile-default.webp"}
                  alt={selected.username}
                  style={{
                    width: "120px",
                    height: "120px",
                    borderRadius: "50%",
                    objectFit: "cover",
                    border: "3px solid #e5e7eb",
                  }}
                />
                <h6 className="mt-2 mb-0 fw-bold">
                  {selected.firstname} {selected.lastname || ""}
                </h6>
                <small className="text-muted">@{selected.username}</small>
              </div>

              <div className="col-lg-4">
                <ul className="list-group list-group-flush small">
                  <li className="list-group-item d-flex justify-content-between px-0">
                    <span className="text-muted">Full Name</span>
                    <strong className="text-end">{selected.firstname} {selected.lastname || ""}</strong>
                  </li>
                  <li className="list-group-item d-flex justify-content-between px-0">
                    <span className="text-muted">Username</span>
                    <strong>{selected.username}</strong>
                  </li>
                  <li className="list-group-item d-flex justify-content-between px-0">
                    <span className="text-muted">Email</span>
                    <strong>{selected.email}</strong>
                  </li>
                  <li className="list-group-item d-flex justify-content-between px-0">
                    <span className="text-muted">Status</span>
                    <span className={`badge ${selected.status ? "badge--success" : "badge--danger"}`}>
                      {selected.status ? "Active" : "Banned"}
                    </span>
                  </li>
                  <li className="list-group-item d-flex justify-content-between px-0">
                    <span className="text-muted">Last Login</span>
                    <strong>{lastLogin ? new Date(lastLogin).toLocaleString() : "Never"}</strong>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* PHP Information of User Form */}
          <div className="custom-card p-4 bg-white rounded">
            <h5 className="mb-3 pb-2 border-bottom">Information of User</h5>
            <form onSubmit={saveUser} className="row g-3">
              <div className="col-md-6">
                <label className="small fw-bold">First Name *</label>
                <input
                  className="form--control"
                  required
                  value={selected.firstname}
                  onChange={(e) => setSelected({ ...selected, firstname: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold">Last Name *</label>
                <input
                  className="form--control"
                  required
                  value={selected.lastname || ""}
                  onChange={(e) => setSelected({ ...selected, lastname: e.target.value })}
                />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold">Email</label>
                <input className="form--control" value={selected.email} readOnly />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold">Phone Number</label>
                <div className="input-group">
                  <input
                    className="form--control"
                    style={{ maxWidth: "100px" }}
                    placeholder="+234"
                    value={selected.mobile_code || ""}
                    onChange={(e) => setSelected({ ...selected, mobile_code: e.target.value })}
                  />
                  <input
                    className="form--control"
                    placeholder="Phone number"
                    value={selected.mobile || ""}
                    onChange={(e) => setSelected({ ...selected, mobile: e.target.value })}
                  />
                </div>
              </div>
              <div className="col-md-6">
                <label className="small fw-bold">Address</label>
                <input
                  className="form--control"
                  value={selected.address?.address || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, address: { ...selected.address, address: e.target.value } })
                  }
                />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold">Country</label>
                <select
                  className="form--control"
                  value={selected.address?.country || ""}
                  onChange={(e) => {
                    const c = countries.find((item) => item.name === e.target.value);
                    const dial = c?.phone_code ? `+${c.phone_code.replace(/^\++/, "")}` : selected.mobile_code;
                    setSelected({
                      ...selected,
                      mobile_code: dial,
                      address: { ...selected.address, country: e.target.value },
                    });
                  }}
                >
                  <option value="">Select Country</option>
                  {countries.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-4">
                <label className="small fw-bold">State</label>
                <input
                  className="form--control"
                  value={selected.address?.state || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, address: { ...selected.address, state: e.target.value } })
                  }
                />
              </div>
              <div className="col-md-4">
                <label className="small fw-bold">City</label>
                <input
                  className="form--control"
                  value={selected.address?.city || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, address: { ...selected.address, city: e.target.value } })
                  }
                />
              </div>
              <div className="col-md-4">
                <label className="small fw-bold">Zip / Postal Code</label>
                <input
                  className="form--control"
                  value={selected.address?.zip || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, address: { ...selected.address, zip: e.target.value } })
                  }
                />
              </div>

              <div className="col-md-4">
                <label className="small fw-bold d-block mb-1">User Status</label>
                <SlidingSwitch
                  checked={selected.status}
                  activeLabel="Active"
                  inactiveLabel="Banned"
                  onChange={() => setSelected({ ...selected, status: !selected.status })}
                />
              </div>
              <div className="col-md-4">
                <label className="small fw-bold d-block mb-1">Email Verification</label>
                <SlidingSwitch
                  checked={selected.email_verified}
                  activeLabel="Verified"
                  inactiveLabel="Unverified"
                  onChange={() => setSelected({ ...selected, email_verified: !selected.email_verified })}
                />
              </div>
              <div className="col-md-4">
                <label className="small fw-bold d-block mb-1">2FA Verification</label>
                <SlidingSwitch
                  checked={Boolean(selected.two_factor_verified)}
                  activeLabel="Verified"
                  inactiveLabel="Unverified"
                  onChange={() =>
                    setSelected({
                      ...selected,
                      two_factor_verified: !selected.two_factor_verified,
                    })
                  }
                />
              </div>

              <div className="col-12 pt-2">
                <button type="submit" className="btn--base w-100" disabled={saving}>
                  {saving ? "Updating..." : "Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main User Care List / Bulk Mail Card */}
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h5 className="title mb-0">User Care</h5>
          <div className="btn-group flex-wrap">
            {([
              ["all", "All Users"],
              ["active", "Active"],
              ["email-unverified", "Email Unverified"],
              ["banned", "Banned"],
              ["email-to-users", "Email to Users"],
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
          </div>
        </div>

        {tab === "email-to-users" ? (
          <form onSubmit={sendBulkMail} className="row g-3 p-2">
            <div className="col-md-4">
              <label className="small fw-bold">Recipient Group *</label>
              <select
                className="form--control"
                value={bulkGroup}
                onChange={(e) => setBulkGroup(e.target.value)}
              >
                <option value="all">All Users</option>
                <option value="active">Active Users</option>
                <option value="email-verified">Email Verified Users</option>
                <option value="email-unverified">Email Unverified Users</option>
                <option value="banned">Banned Users</option>
              </select>
            </div>
            <div className="col-md-8">
              <label className="small fw-bold">Subject *</label>
              <input
                className="form--control"
                required
                placeholder="Write subject..."
                value={bulkSubject}
                onChange={(e) => setBulkSubject(e.target.value)}
              />
            </div>
            <div className="col-12">
              <label className="small fw-bold">Message *</label>
              <RichTextEditor value={bulkMessage} onChange={setBulkMessage} />
            </div>
            <div className="col-12">
              <button type="submit" className="btn--base" disabled={sendingBulk}>
                {sendingBulk ? "Sending..." : "Send Email"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <form
              className="d-flex gap-2 mb-3"
              onSubmit={(e) => {
                e.preventDefault();
                load(tab, q);
              }}
            >
              <input
                className="form--control"
                style={{ maxWidth: "360px" }}
                placeholder="Search username, email, phone..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <button type="submit" className="btn--base">
                Search
              </button>
            </form>

            <div className="table-responsive">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Avatar</th>
                    <th>Username</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Email Status</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        Loading users...
                      </td>
                    </tr>
                  ) : pageUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4">
                        No users found.
                      </td>
                    </tr>
                  ) : (
                    pageUsers.map((u) => (
                      <tr key={u._id}>
                        <td>
                          <img
                            src={u.image_url || "/backend/images/default/profile-default.webp"}
                            alt={u.username}
                            style={{ width: "36px", height: "36px", borderRadius: "50%", objectFit: "cover" }}
                          />
                        </td>
                        <td>
                          <div className="fw-semibold">
                            {u.firstname} {u.lastname || ""}
                          </div>
                          <small className="text-muted">@{u.username}</small>
                        </td>
                        <td>{u.email}</td>
                        <td>{u.full_mobile || u.mobile || "-"}</td>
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
                          <div className="d-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-sm btn--base"
                              title="User Details"
                              onClick={() => inspectUser(u.username)}
                            >
                              <i className="las la-info-circle" />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn--info"
                              title="Login as Member"
                              onClick={() => impersonate(u.username)}
                            >
                              <i className="las la-sign-in-alt" />
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn--danger"
                              title="Delete User"
                              onClick={() => setDeleteTarget(u)}
                            >
                              <i className="las la-trash" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="d-flex justify-content-between align-items-center mt-3">
                <span className="small text-muted">
                  Page {safePage} / {totalPages} ({users.length} users)
                </span>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn--base"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Send Email Modal */}
      <AdminModal
        open={sendMailOpen}
        onClose={() => setSendMailOpen(false)}
        title={selected ? `Send Email to ${selected.firstname} (${selected.email})` : "Send Email"}
        size="lg"
      >
        <form onSubmit={sendSingleMail}>
          <div className="mb-3">
            <label className="small fw-bold">Subject *</label>
            <input
              className="form--control"
              required
              placeholder="Write subject..."
              value={mailSubject}
              onChange={(e) => setMailSubject(e.target.value)}
            />
          </div>
          <div className="mb-3">
            <label className="small fw-bold">Message *</label>
            <RichTextEditor value={mailMessage} onChange={setMailMessage} />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setSendMailOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn--base" disabled={sendingMail}>
              {sendingMail ? "Sending..." : "Send Mail"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Login Logs Modal */}
      <AdminModal
        open={loginLogsOpen}
        onClose={() => setLoginLogsOpen(false)}
        title={selected ? `Login Logs — ${selected.username}` : "Login Logs"}
        size="xl"
      >
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>SL</th>
                <th>IP</th>
                <th>MAC</th>
                <th>Location</th>
                <th>Browser | OS</th>
                <th>Login At</th>
              </tr>
            </thead>
            <tbody>
              {loginLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    No login logs found.
                  </td>
                </tr>
              ) : (
                loginLogs.map((l, idx) => (
                  <tr key={l._id}>
                    <td>{idx + 1}</td>
                    <td>{l.ip || "N/A"}</td>
                    <td>{l.mac || "N/A"}</td>
                    <td>{[l.city, l.country].filter(Boolean).join(", ") || "N/A"}</td>
                    <td>
                      {l.browser || "Unknown"} | {l.os || "Unknown"}
                    </td>
                    <td>{new Date(l.createdAt).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </AdminModal>

      {/* Email Logs Modal */}
      <AdminModal
        open={mailLogsOpen}
        onClose={() => setMailLogsOpen(false)}
        title={selected ? `Email Logs — ${selected.username}` : "Email Logs"}
        size="xl"
      >
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Send Date</th>
                <th>Method</th>
                <th>Subject</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {mailLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-4 text-muted">
                    No email logs found.
                  </td>
                </tr>
              ) : (
                mailLogs.map((m) => (
                  <tr key={m._id}>
                    <td>{new Date(m.createdAt).toLocaleString()}</td>
                    <td>
                      <span className="badge badge--info">{m.method || "SMTP"}</span>
                    </td>
                    <td className="fw-semibold">{m.subject}</td>
                    <td className="small text-muted">{stripHtml(m.message).slice(0, 140)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </AdminModal>

      {/* Delete User Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete User Account?"
        description={`Are you sure you want to delete "${deleteTarget?.firstname} ${deleteTarget?.lastname || ""}" (@${deleteTarget?.username})? Their account will be deactivated and removed from active users while preserving booking records.`}
        confirmLabel="Delete User"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading user care...</div>}>
      <AdminUsersInner />
    </Suspense>
  );
}
