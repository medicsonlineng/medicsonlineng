"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getKycStatusInfo } from "@/lib/constants";

interface HospitalRow {
  _id: string;
  hospital_name: string;
  username: string;
  email: string;
  status: boolean;
  email_verified: boolean;
  kyc_verified: number;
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

export default function AdminHospitalsPage() {
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [hospitals, setHospitals] = useState<HospitalRow[]>([]);
  const [selected, setSelected] = useState<HospitalRow | null>(null);
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [rejectReason, setRejectReason] = useState("");
  const [walletId, setWalletId] = useState("");
  const [balType, setBalType] = useState<"add" | "subtract">("add");
  const [balAmount, setBalAmount] = useState("");
  const [balRemark, setBalRemark] = useState("");

  const load = () => {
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
      if (ws[0]) setWalletId(ws[0]._id);
    }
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
            {(["all", "active", "kyc-unverified", "email-unverified", "banned"] as const).map((t) => (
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
              placeholder="Search hospital..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Hospital Name</th>
                <th>Username</th>
                <th>Email</th>
                <th>KYC Status</th>
                <th>Account</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {hospitals.map((h) => {
                const kyc = getKycStatusInfo(h.kyc_verified);
                return (
                  <tr key={h._id}>
                    <td>{h.hospital_name}</td>
                    <td>@{h.username}</td>
                    <td>{h.email}</td>
                    <td><span className={kyc.class}>{kyc.value}</span></td>
                    <td>
                      <span className={`badge ${h.status ? "badge--success" : "badge--danger"}`}>
                        {h.status ? "Active" : "Banned"}
                      </span>
                    </td>
                    <td>
                      <button type="button" className="btn btn-sm text-white me-1" style={{ background: "#7367f0" }} onClick={() => inspect(h.username)}>
                        <i className="las la-info-circle" />
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => impersonate(h.username)} title="Login as Hospital">
                        <i className="las la-sign-in-alt" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <div className="mt-4 p-4 bg-white rounded">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Hospital Details — {selected.hospital_name}</h5>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setSelected(null)}>Close</button>
          </div>

          <div className="row g-4">
            <div className="col-lg-6">
              <h6>KYC Documents & Review</h6>
              <div className="p-3 bg-light rounded mb-3">
                {(selected.kyc_data?.data || []).length === 0 ? (
                  <p className="small text-muted mb-0">No KYC documents submitted yet.</p>
                ) : (
                  (selected.kyc_data?.data || []).map((f, idx) => (
                    <div key={idx} className="mb-2 small">
                      <strong>{f.label}:</strong>{" "}
                      {f.type === "file" && f.value ? (
                        <a href={`/api/files/signed?key=${encodeURIComponent(f.value)}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary ms-2">
                          View Secure KYC File
                        </a>
                      ) : (
                        f.value
                      )}
                    </div>
                  ))
                )}
              </div>
              <div className="d-flex flex-wrap gap-2">
                <button type="button" className="btn btn-sm btn-success" onClick={() => kycAction("kyc-approve")}>
                  Approve KYC
                </button>
                <input className="form--control" style={{ maxWidth: "220px" }} placeholder="Reject reason..." value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
                <button type="button" className="btn btn-sm btn-danger" onClick={() => kycAction("kyc-reject")}>
                  Reject KYC
                </button>
              </div>
            </div>

            <div className="col-lg-6">
              <h6>Wallet Balance Add / Subtract</h6>
              <form onSubmit={adjustBalance} className="row g-2">
                <div className="col-md-6">
                  <select className="form--control" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                    {wallets.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.currency_id?.code || "USD"} (Bal: {Number(w.balance).toFixed(2)})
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
        </div>
      )}
    </div>
  );
}
