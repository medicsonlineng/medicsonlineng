"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getKycStatusInfo } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

interface HospitalRow {
  _id: string;
  hospital_name: string;
  username: string;
  email: string;
  status: boolean;
  email_verified: boolean;
  kyc_verified: number;
  address?: { country?: string; state?: string; city?: string; address?: string };
  kyc_data?: {
    data?: Array<{ type: string; label: string; value?: string }>;
    reject_reason?: string;
  };
}

interface WalletRow {
  _id: string;
  balance: number;
  currency_id?: { code?: string };
}

interface LogItem {
  _id: string;
  user_ip?: string;
  browser?: string;
  os?: string;
  subject?: string;
  createdAt: string;
}

function AdminHospitalsInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") || "all";
  const [tab, setTab] = useState(tabParam);
  const [q, setQ] = useState("");
  const [hospitals, setHospitals] = useState<HospitalRow[]>([]);
  const [selected, setSelected] = useState<HospitalRow | null>(null);
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [loginLogs, setLoginLogs] = useState<LogItem[]>([]);
  const [mailLogs, setMailLogs] = useState<LogItem[]>([]);
  const [rejectReason, setRejectReason] = useState("");
  const [walletId, setWalletId] = useState("");
  const [balType, setBalType] = useState<"add" | "subtract">("add");
  const [balAmount, setBalAmount] = useState("");
  const [balRemark, setBalRemark] = useState("");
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
    if (tab === "email-hospitals") return;
    fetch(`/api/admin/hospitals?tab=${tab}&q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => setHospitals(j?.data?.hospitals || []));
  };

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q]);

  const inspect = async (username: string) => {
    const res = await fetch(`/api/admin/hospitals?username=${encodeURIComponent(username)}`);
    const json = await res.json();
    if (json?.data?.hospital) {
      setSelected(json.data.hospital);
      const ws: WalletRow[] = json.data.wallets || [];
      setWallets(ws);
      setLoginLogs(json.data.loginLogs || []);
      setMailLogs(json.data.mailLogs || []);
      if (ws[0]) setWalletId(ws[0]._id);
    }
  };

  const updateHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const res = await fetch("/api/admin/hospitals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "update",
        username: selected.username,
        hospital_name: selected.hospital_name,
        status: selected.status,
        email_verified: selected.email_verified,
        kyc_verified: selected.kyc_verified,
      }),
    });
    if (res.ok) {
      toast.success("Hospital details updated!");
      load();
      inspect(selected.username);
    } else toast.error("Failed to update hospital.");
  };

  const kycAction = async (op: "kyc-approve" | "kyc-reject") => {
    if (!selected) return;
    const res = await fetch("/api/admin/hospitals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, username: selected.username, reason: rejectReason }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed.");
    toast.success(json?.message?.success?.[0] || "Updated!");
    setRejectReason("");
    inspect(selected.username);
    load();
  };

  const adjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !walletId) return;
    const res = await fetch("/api/admin/hospitals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "wallet-balance",
        username: selected.username,
        wallet_id: walletId,
        type: balType,
        amount: Number(balAmount),
        remark: balRemark,
      }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Adjustment failed.");
    toast.success("Wallet balance updated!");
    setBalAmount("");
    setBalRemark("");
    inspect(selected.username);
  };

  const sendSingleMail = async (username: string) => {
    if (!mailSubject.trim() || !mailBody.trim()) {
      return toast.error("Subject and message are required.");
    }
    setSending(true);
    try {
      const res = await fetch("/api/admin/hospitals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "send-mail", username, subject: mailSubject, message: mailBody }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "Email sent!");
        setMailSubject("");
        setMailBody("");
        inspect(username);
      } else toast.error(json?.message?.error?.[0] || "Email failed.");
    } finally {
      setSending(false);
    }
  };

  const sendBulkMail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/admin/hospitals", {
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
      } else toast.error(json?.message?.error?.[0] || "Broadcast failed.");
    } finally {
      setSending(false);
    }
  };

  const impersonate = async (username: string) => {
    const res = await fetch("/api/auth/admin/impersonate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "hospital", username }),
    });
    const json = await res.json();
    if (res.ok && json?.data?.redirect) window.open(json.data.redirect, "_blank");
  };

  return (
    <div>
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h5 className="title mb-0">Hospital Care</h5>
          <div className="d-flex flex-wrap gap-2">
            {([
              ["all", "ALL"],
              ["active", "ACTIVE"],
              ["kyc-unverified", "KYC UNVERIFIED"],
              ["email-unverified", "EMAIL UNVERIFIED"],
              ["banned", "BANNED"],
              ["email-hospitals", "EMAIL TO HOSPITALS"],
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
            {tab !== "email-hospitals" && (
              <input
                className="form--control"
                style={{ width: "220px" }}
                placeholder="Search hospital..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            )}
          </div>
        </div>

        {tab === "email-hospitals" ? (
          <form onSubmit={sendBulkMail} className="p-4 bg-light border rounded">
            <h6 className="mb-3">Email To All / Selected Hospitals</h6>
            <div className="row g-3">
              <div className="col-md-4">
                <label className="small fw-bold">Recipient Group</label>
                <select className="form--control" value={bulkGroup} onChange={(e) => setBulkGroup(e.target.value)}>
                  <option value="all">All Hospitals</option>
                  <option value="active">Active Hospitals</option>
                  <option value="kyc-unverified">KYC Unverified Hospitals</option>
                  <option value="email-unverified">Email Unverified Hospitals</option>
                  <option value="banned">Banned Hospitals</option>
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
                  <th>Hospital Name</th>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Email Status</th>
                  <th>KYC Status</th>
                  <th>Account</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {hospitals.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4">No hospitals found.</td>
                  </tr>
                ) : (
                  hospitals.map((h) => {
                    const kyc = getKycStatusInfo(h.kyc_verified);
                    return (
                      <tr key={h._id}>
                        <td>{h.hospital_name}</td>
                        <td>@{h.username}</td>
                        <td>{h.email}</td>
                        <td>
                          <span className={`badge ${h.email_verified ? "badge--success" : "badge--warning"}`}>
                            {h.email_verified ? "Verified" : "Unverified"}
                          </span>
                        </td>
                        <td><span className={kyc.class}>{kyc.value}</span></td>
                        <td>
                          <span className={`badge ${h.status ? "badge--success" : "badge--danger"}`}>
                            {h.status ? "Active" : "Banned"}
                          </span>
                        </td>
                        <td>
                          <button type="button" className="btn btn-sm btn--base me-1" onClick={() => inspect(h.username)} title="Inspect Hospital">
                            <i className="las la-info-circle" />
                          </button>
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => impersonate(h.username)} title="Login as Hospital">
                            <i className="las la-sign-in-alt" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="mt-4 p-4 bg-white rounded border">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Hospital Details — {selected.hospital_name}</h5>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-sm btn--primary"
                onClick={async () => {
                  const res = await fetch("/api/auth/admin/impersonate", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ type: "hospital", username: selected.username }),
                  });
                  const json = await res.json();
                  if (res.ok && json?.data?.redirect) {
                    window.open(json.data.redirect, "_blank");
                  } else {
                    toast.error(json?.message?.error?.[0] || "Could not login as hospital.");
                  }
                }}
              >
                <i className="las la-sign-in-alt me-1" /> Login as Hospital
              </button>
              <button type="button" className="btn btn-sm btn--secondary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>

          <form onSubmit={updateHospital} className="row g-3 mb-4 pb-3 border-bottom">
            <div className="col-md-4">
              <label className="small fw-bold">Hospital Name</label>
              <input className="form--control" value={selected.hospital_name} onChange={(e) => setSelected({ ...selected, hospital_name: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold d-block mb-1">Account Status</label>
              <SlidingSwitch checked={selected.status} activeLabel="Active" inactiveLabel="Banned" onChange={() => setSelected({ ...selected, status: !selected.status })} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold d-block mb-1">Email Verification</label>
              <SlidingSwitch checked={selected.email_verified} activeLabel="Verified" inactiveLabel="Unverified" onChange={() => setSelected({ ...selected, email_verified: !selected.email_verified })} />
            </div>
            <div className="col-md-2 d-flex align-items-end">
              <button type="submit" className="btn--base w-100">Save Changes</button>
            </div>
          </form>

          <div className="row g-4 mb-4">
            <div className="col-lg-6">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="mb-0">KYC Documents & Review</h6>
                <span className={getKycStatusInfo(selected.kyc_verified).class}>
                  {getKycStatusInfo(selected.kyc_verified).value}
                </span>
              </div>
              {selected.kyc_data?.reject_reason && (
                <div className="alert alert-danger py-2 small mb-2">
                  <strong>Last Reject Reason:</strong> {selected.kyc_data.reject_reason}
                </div>
              )}
              <div className="p-3 bg-light rounded mb-3">
                {(selected.kyc_data?.data || []).length === 0 ? (
                  <p className="small text-muted mb-0">No KYC documents submitted yet.</p>
                ) : (
                  (selected.kyc_data?.data || []).map((f, idx) => {
                    const fileUrl = f.value
                      ? `/api/files/signed?key=${encodeURIComponent(f.value)}`
                      : "";
                    const isImg = /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(String(f.value || ""));
                    return (
                      <div key={idx} className="mb-3 small">
                        <strong className="d-block mb-1">{f.label}:</strong>
                        {f.type === "file" && f.value ? (
                          <div>
                            {isImg && (
                              <a href={fileUrl} target="_blank" rel="noreferrer" className="d-block mb-1">
                                <img
                                  src={fileUrl}
                                  alt={f.label}
                                  style={{
                                    maxWidth: "160px",
                                    maxHeight: "100px",
                                    objectFit: "cover",
                                    borderRadius: "6px",
                                    border: "1px solid #ddd",
                                  }}
                                />
                              </a>
                            )}
                            <a
                              href={fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-outline-primary"
                            >
                              View Secure KYC File
                            </a>
                          </div>
                        ) : (
                          <span>{f.value || "N/A"}</span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              {(selected.kyc_data?.data || []).length > 0 && selected.kyc_verified !== 1 && (
                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn--success"
                    onClick={() => {
                      if (window.confirm(`Approve KYC for ${selected.hospital_name}?`)) {
                        kycAction("kyc-approve");
                      }
                    }}
                  >
                    Approve KYC
                  </button>
                  {selected.kyc_verified !== 3 && (
                    <>
                      <input
                        className="form--control"
                        style={{ maxWidth: "220px" }}
                        placeholder="Reject reason..."
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn--danger"
                        onClick={() => kycAction("kyc-reject")}
                      >
                        Reject KYC
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="col-lg-6">
              <h6>Wallet Balance Add / Subtract</h6>
              <form onSubmit={adjustBalance} className="row g-2">
                <div className="col-md-6">
                  <select className="form--control" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                    {wallets.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.currency_id?.code || "NGN"} (Bal: {Number(w.balance).toFixed(2)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <select className="form--control" value={balType} onChange={(e) => setBalType(e.target.value as "add" | "subtract")}>
                    <option value="add">Add Balance (+)</option>
                    <option value="subtract">Subtract Balance (-)</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <input type="number" step="0.01" className="form--control" required placeholder="Amount" value={balAmount} onChange={(e) => setBalAmount(e.target.value)} />
                </div>
                <div className="col-md-6">
                  <input className="form--control" required placeholder="Remark" value={balRemark} onChange={(e) => setBalRemark(e.target.value)} />
                </div>
                <div className="col-12">
                  <button type="submit" className="btn--base w-100">Update Wallet Balance</button>
                </div>
              </form>
            </div>
          </div>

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
                <p className="small text-muted">No admin mails sent to this hospital yet.</p>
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

export default function AdminHospitalsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading hospitals...</div>}>
      <AdminHospitalsInner />
    </Suspense>
  );
}
