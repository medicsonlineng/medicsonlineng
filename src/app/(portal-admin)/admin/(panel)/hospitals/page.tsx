"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getKycStatusInfo } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import RichTextEditor from "@/components/admin/RichTextEditor";

interface HospitalEarningsSummary {
  onlineBalance: number;
  offlineBalance: number;
  doctorEarnings: number;
  homeServiceEarnings: number;
  totalGross: number;
  platformFees: number;
  bookingsCount: number;
  serviceCount: number;
  doctorsCount: number;
  withdrawalsApproved: number;
  withdrawalsPending: number;
}

interface HospitalRow {
  _id: string;
  hospital_name: string;
  username: string;
  email: string;
  mobile_code?: string | null;
  mobile?: string | null;
  full_mobile?: string | null;
  image?: string | null;
  image_url?: string;
  status: boolean;
  email_verified: boolean;
  kyc_verified: number;
  two_factor_verified?: boolean;
  two_factor_status?: boolean;
  address?: { country?: string; state?: string; city?: string; zip?: string; address?: string };
  kyc_data?: {
    data?: Array<{ type: string; label: string; value?: string | string[] }>;
    reject_reason?: string;
  };
  earnings?: HospitalEarningsSummary;
}

interface WalletRow {
  _id: string;
  balance: number;
  currency_id?: { code?: string; symbol?: string };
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

interface HospitalKpis {
  onlineBalance: number;
  offlineBalance: number;
  doctorsCount: number;
  branchesCount: number;
  departmentsCount: number;
  bookingsCount: number;
  serviceBookingsCount: number;
  withdrawalsTotal: number;
  withdrawalsPending?: number;
  withdrawalsCount: number;
  supportTicketsCount: number;
  doctorOnlineEarnings?: number;
  doctorCashEarnings?: number;
  homeServiceEarnings?: number;
  platformFeesGenerated?: number;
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

function AdminHospitalsInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab =
    tabParam === "active" ||
    tabParam === "email-unverified" ||
    tabParam === "kyc-unverified" ||
    tabParam === "banned" ||
    tabParam === "earnings"
      ? tabParam
      : tabParam === "email-to-hospitals" || tabParam === "email-hospitals"
      ? "email-to-hospitals"
      : "all";

  const [tab, setTab] = useState<
    "all" | "active" | "email-unverified" | "kyc-unverified" | "banned" | "earnings" | "email-to-hospitals"
  >(initialTab);
  const [ledgerTab, setLedgerTab] = useState<"transactions" | "bookings" | "services">("transactions");
  const [detailTransactions, setDetailTransactions] = useState<Array<{ _id: string; trx_id: string; type: string; request_amount: number; request_currency: string; available_balance?: number; remark?: string; status: number; createdAt: string }>>([]);
  const [detailBookings, setDetailBookings] = useState<Array<{ _id: string; trx_id: string; date: string; price: number; total_charge: number; payment_method: string; status: number; doctor_id?: { name?: string } }>>([]);
  const [detailServices, setDetailServices] = useState<Array<{ _id: string; trx_id: string; date: string; price: number; status: number }>>([]);
  const [q, setQ] = useState("");
  const [hospitals, setHospitals] = useState<HospitalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [countries, setCountries] = useState<CountryOpt[]>([]);

  // Detail state
  const [selected, setSelected] = useState<HospitalRow | null>(null);
  const [lastLogin, setLastLogin] = useState<string | null>(null);
  const [kpis, setKpis] = useState<HospitalKpis | null>(null);
  const [curSymbol, setCurSymbol] = useState("₦");
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [mailLogs, setMailLogs] = useState<MailLog[]>([]);
  const [saving, setSaving] = useState(false);

  // Modals
  const [balanceModalOpen, setBalanceModalOpen] = useState(false);
  const [sendMailOpen, setSendMailOpen] = useState(false);
  const [loginLogsOpen, setLoginLogsOpen] = useState(false);
  const [mailLogsOpen, setMailLogsOpen] = useState(false);
  const [rejectKycOpen, setRejectKycOpen] = useState(false);
  const [approveKycOpen, setApproveKycOpen] = useState(false);
  const [kycBusy, setKycBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HospitalRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form states
  const [rejectReason, setRejectReason] = useState("");
  const [walletId, setWalletId] = useState("");
  const [balType, setBalType] = useState<"add" | "subtract">("add");
  const [balAmount, setBalAmount] = useState("");
  const [balRemark, setBalRemark] = useState("");
  const [updatingBal, setUpdatingBal] = useState(false);

  const [mailSubject, setMailSubject] = useState("");
  const [mailMessage, setMailMessage] = useState("");
  const [sendingMail, setSendingMail] = useState(false);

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
    if (activeTab === "email-to-hospitals") return;
    setLoading(true);
    try {
      const r = await fetch(`/api/admin/hospitals?tab=${activeTab}&q=${encodeURIComponent(query)}`);
      const j = await r.json();
      if (j?.data?.currency?.symbol) setCurSymbol(j.data.currency.symbol);
      setHospitals(j?.data?.hospitals || []);
      setPage(1);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(tab, q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const inspect = async (username: string) => {
    const res = await fetch(`/api/admin/hospitals?username=${encodeURIComponent(username)}`);
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || "Failed to load hospital details.");
      return;
    }
    if (json?.data?.hospital) {
      setSelected(json.data.hospital);
      setLastLogin(json.data.lastLogin || null);
      setKpis(json.data.kpis || null);
      if (json.data.currency?.symbol) setCurSymbol(json.data.currency.symbol);
      const ws: WalletRow[] = json.data.wallets || [];
      setWallets(ws);
      setWalletId(ws[0]?._id || "offline");
      setLoginLogs(json.data.loginLogs || []);
      setMailLogs(json.data.mailLogs || []);
      setDetailTransactions(json.data.transactions || []);
      setDetailBookings(json.data.recentBookings || []);
      setDetailServices(json.data.recentServiceBookings || []);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/hospitals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "update",
          username: selected.username,
          hospital_name: selected.hospital_name,
          mobile_code: selected.mobile_code || "",
          mobile: selected.mobile || "",
          status: selected.status,
          email_verified: selected.email_verified,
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
        toast.success(json?.message?.success?.[0] || "Hospital details updated!");
        load();
        inspect(selected.username);
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to update hospital.");
      }
    } finally {
      setSaving(false);
    }
  };

  const kycAction = async (op: "kyc-approve" | "kyc-reject") => {
    if (!selected) return;
    setKycBusy(true);
    try {
      const res = await fetch("/api/admin/hospitals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op, username: selected.username, reason: rejectReason }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Updated!");
      setRejectReason("");
      setRejectKycOpen(false);
      setApproveKycOpen(false);
      inspect(selected.username);
      load();
    } finally {
      setKycBusy(false);
    }
  };

  const adjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !walletId) {
      toast.error("Please select a hospital wallet.");
      return;
    }
    setUpdatingBal(true);
    try {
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
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Balance update failed.");
        return;
      }
      toast.success("Wallet balance adjusted!");
      setBalAmount("");
      setBalRemark("");
      setBalanceModalOpen(false);
      inspect(selected.username);
    } finally {
      setUpdatingBal(false);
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
      const res = await fetch("/api/admin/hospitals", {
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
        toast.success("Email sent to hospital!");
        setMailSubject("");
        setMailMessage("");
        setSendMailOpen(false);
        inspect(selected.username);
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
      const res = await fetch("/api/admin/hospitals", {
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
      body: JSON.stringify({ type: "hospital", username }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.data?.redirect) {
      window.open(json.data.redirect, "_blank");
    } else {
      toast.error(json?.message?.error?.[0] || "Could not log in as hospital.");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/hospitals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", username: deleteTarget.username }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed to delete hospital.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Hospital deleted!");
      if (selected?.username === deleteTarget.username) setSelected(null);
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(hospitals.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageHospitals = hospitals.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div>
      {/* Hospital Details Panel (PHP Hospital Care Details Layout) */}
      {selected && (
        <div className="mb-4 d-flex flex-column gap-4">
          {/* KPI Cards */}
          {kpis && (
            <div className="row g-3">
              {[
                {
                  label: "Online Wallet",
                  value: `${curSymbol}${Number(kpis.onlineBalance || 0).toFixed(2)}`,
                  icon: "las la-wallet",
                  color: "#7367f0",
                },
                {
                  label: "Offline Wallet",
                  value: `${curSymbol}${Number(kpis.offlineBalance || 0).toFixed(2)}`,
                  icon: "las la-money-bill-wave",
                  color: "#28c76f",
                },
                {
                  label: "Doctors / Branches / Depts",
                  value: `${kpis.doctorsCount} / ${kpis.branchesCount} / ${kpis.departmentsCount}`,
                  icon: "las la-user-md",
                  color: "#00cfe8",
                },
                {
                  label: "Appointments & Home Svc",
                  value: `${kpis.bookingsCount} / ${kpis.serviceBookingsCount}`,
                  icon: "las la-calendar-check",
                  color: "#ff9f43",
                },
                {
                  label: `Withdrawals (${kpis.withdrawalsCount})`,
                  value: `${curSymbol}${Number(kpis.withdrawalsTotal || 0).toFixed(2)}`,
                  icon: "las la-hand-holding-usd",
                  color: "#ea5455",
                },
                {
                  label: "Support Tickets",
                  value: String(kpis.supportTicketsCount),
                  icon: "las la-life-ring",
                  color: "#6366f1",
                },
              ].map((card) => (
                <div key={card.label} className="col-xl-4 col-md-6">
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

          {/* PHP 3-Column Hospital Overview Card */}
          <div className="custom-card p-4 bg-white rounded">
            <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
              <h5 className="mb-0">Hospital Overview</h5>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => setSelected(null)}
              >
                <i className="las la-arrow-left me-1" /> Back to Hospital List
              </button>
            </div>
            <div className="row g-4 align-items-center">
              <div className="col-lg-4 d-flex flex-column gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn--base text-start"
                  onClick={() => setBalanceModalOpen(true)}
                >
                  <i className="las la-wallet me-2" /> Add / Subtract Balance
                </button>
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
                  <i className="las la-sign-in-alt me-2" /> Login as Hospital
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
                  <i className="las la-trash me-2" /> Delete Hospital
                </button>
              </div>

              <div className="col-lg-4 text-center">
                <img
                  src={selected.image_url || "/backend/images/default/profile-default.webp"}
                  alt={selected.hospital_name}
                  style={{
                    width: "120px",
                    height: "120px",
                    borderRadius: "50%",
                    objectFit: "cover",
                    border: "3px solid #e5e7eb",
                  }}
                />
                <h6 className="mt-2 mb-0 fw-bold">{selected.hospital_name}</h6>
                <small className="text-muted">@{selected.username}</small>
              </div>

              <div className="col-lg-4">
                <ul className="list-group list-group-flush small">
                  <li className="list-group-item d-flex justify-content-between px-0">
                    <span className="text-muted">Hospital Name</span>
                    <strong className="text-end">{selected.hospital_name}</strong>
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
                    <span className="text-muted">Status / KYC</span>
                    <div className="d-flex gap-1">
                      <span className={`badge ${selected.status ? "badge--success" : "badge--danger"}`}>
                        {selected.status ? "Active" : "Banned"}
                      </span>
                      <span className={getKycStatusInfo(selected.kyc_verified).class}>
                        {getKycStatusInfo(selected.kyc_verified).value}
                      </span>
                    </div>
                  </li>
                  <li className="list-group-item d-flex justify-content-between px-0">
                    <span className="text-muted">Last Login</span>
                    <strong>{lastLogin ? new Date(lastLogin).toLocaleString() : "Never"}</strong>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* PHP Information of Hospital Form (All 12 Fields) */}
          <div className="custom-card p-4 bg-white rounded">
            <h5 className="mb-3 pb-2 border-bottom">Information of Hospital</h5>
            <form onSubmit={saveDetails} className="row g-3">
              <div className="col-md-6">
                <label className="small fw-bold">Hospital Name *</label>
                <input
                  className="form--control"
                  required
                  value={selected.hospital_name}
                  onChange={(e) => setSelected({ ...selected, hospital_name: e.target.value })}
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
              <div className="col-md-2">
                <label className="small fw-bold">State</label>
                <input
                  className="form--control"
                  value={selected.address?.state || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, address: { ...selected.address, state: e.target.value } })
                  }
                />
              </div>
              <div className="col-md-2">
                <label className="small fw-bold">City</label>
                <input
                  className="form--control"
                  value={selected.address?.city || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, address: { ...selected.address, city: e.target.value } })
                  }
                />
              </div>
              <div className="col-md-2">
                <label className="small fw-bold">Zip Code</label>
                <input
                  className="form--control"
                  value={selected.address?.zip || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, address: { ...selected.address, zip: e.target.value } })
                  }
                />
              </div>

              <div className="col-md-3">
                <label className="small fw-bold d-block mb-1">Hospital Status</label>
                <SlidingSwitch
                  checked={selected.status}
                  activeLabel="Active"
                  inactiveLabel="Banned"
                  onChange={() => setSelected({ ...selected, status: !selected.status })}
                />
              </div>
              <div className="col-md-3">
                <label className="small fw-bold d-block mb-1">Email Verification</label>
                <SlidingSwitch
                  checked={selected.email_verified}
                  activeLabel="Verified"
                  inactiveLabel="Unverified"
                  onChange={() => setSelected({ ...selected, email_verified: !selected.email_verified })}
                />
              </div>
              <div className="col-md-3">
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
              <div className="col-md-3">
                <label className="small fw-bold d-block mb-1">KYC Verification</label>
                <SlidingSwitch
                  checked={selected.kyc_verified === 1}
                  activeLabel="Verified"
                  inactiveLabel="Unverified"
                  onChange={() =>
                    setSelected({
                      ...selected,
                      kyc_verified: selected.kyc_verified === 1 ? 0 : 1,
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

          {/* KYC Documents & Review Card */}
          <div className="custom-card p-4 bg-white rounded">
            <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
              <h5 className="mb-0">KYC Documents &amp; Compliance Review</h5>
              <span className={getKycStatusInfo(selected.kyc_verified).class}>
                {getKycStatusInfo(selected.kyc_verified).value}
              </span>
            </div>
            {selected.kyc_data?.reject_reason && (
              <div className="alert alert-danger py-2 small mb-3">
                <strong>Last Reject Reason:</strong> {selected.kyc_data.reject_reason}
              </div>
            )}
            <div className="p-3 bg-light rounded mb-3">
              {(selected.kyc_data?.data || []).length === 0 ? (
                <p className="small text-muted mb-0">No KYC documents submitted yet.</p>
              ) : (
                <div className="row g-3">
                  {(selected.kyc_data?.data || []).map((f, idx) => {
                    const rawVal = Array.isArray(f.value) ? f.value.join(", ") : String(f.value || "");
                    const fileUrl = rawVal ? `/api/files/signed?key=${encodeURIComponent(rawVal)}` : "";
                    const isImg = /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(rawVal);
                    return (
                      <div key={idx} className="col-md-6 small">
                        <strong className="d-block mb-1">{f.label}:</strong>
                        {f.type === "file" && rawVal ? (
                          <div>
                            {isImg && (
                              <a href={fileUrl} target="_blank" rel="noreferrer" className="d-block mb-1">
                                <img
                                  src={fileUrl}
                                  alt={f.label}
                                  style={{
                                    maxWidth: "180px",
                                    maxHeight: "110px",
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
                              <i className="las la-file-alt me-1" /> View Secure KYC File
                            </a>
                          </div>
                        ) : (
                          <span>{rawVal || "N/A"}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {(selected.kyc_data?.data || []).length > 0 && selected.kyc_verified !== 1 && (
              <div className="d-flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn--success"
                  onClick={() => setApproveKycOpen(true)}
                >
                  <i className="las la-check me-1" /> Approve KYC
                </button>
                {selected.kyc_verified !== 3 && (
                  <button
                    type="button"
                    className="btn btn-sm btn--danger"
                    onClick={() => setRejectKycOpen(true)}
                  >
                    <i className="las la-times me-1" /> Reject KYC
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Hospital Earnings & Activity Ledger */}
          <div className="custom-card p-4 bg-white rounded">
            <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 pb-2 border-bottom gap-2">
              <div>
                <h5 className="mb-1">Hospital Earnings Breakdown &amp; Ledger</h5>
                <div className="d-flex flex-wrap gap-3 small text-muted">
                  <span>Doctor Online: <strong>{curSymbol}{Number(kpis?.doctorOnlineEarnings || 0).toFixed(2)}</strong></span>
                  <span>Doctor Cash: <strong>{curSymbol}{Number(kpis?.doctorCashEarnings || 0).toFixed(2)}</strong></span>
                  <span>Home Service: <strong>{curSymbol}{Number(kpis?.homeServiceEarnings || 0).toFixed(2)}</strong></span>
                  <span>Platform Fees: <strong>{curSymbol}{Number(kpis?.platformFeesGenerated || 0).toFixed(2)}</strong></span>
                </div>
              </div>
              <div className="btn-group">
                {([
                  ["transactions", `Wallet & Payouts (${detailTransactions.length})`],
                  ["bookings", `Doctor Bookings (${detailBookings.length})`],
                  ["services", `Home Services (${detailServices.length})`],
                ] as const).map(([tk, tl]) => (
                  <button
                    key={tk}
                    type="button"
                    className={`btn btn-sm ${ledgerTab === tk ? "btn--base text-white" : "btn-outline-secondary"}`}
                    onClick={() => setLedgerTab(tk)}
                  >
                    {tl}
                  </button>
                ))}
              </div>
            </div>

            {ledgerTab === "transactions" && (
              <div className="table-responsive">
                <table className="custom-table">
                  <thead>
                    <tr><th>TRX ID</th><th>Type</th><th>Amount</th><th>Balance After</th><th>Remark</th><th>Date</th></tr>
                  </thead>
                  <tbody>
                    {detailTransactions.length === 0 ? (
                      <tr><td colSpan={6} className="text-center py-3 text-muted">No wallet transactions yet.</td></tr>
                    ) : detailTransactions.map((tr) => (
                      <tr key={tr._id}>
                        <td>{tr.trx_id}</td>
                        <td>{tr.type}</td>
                        <td>{Number(tr.request_amount).toFixed(2)} {tr.request_currency}</td>
                        <td>{tr.available_balance !== undefined ? `${Number(tr.available_balance).toFixed(2)} ${tr.request_currency}` : "-"}</td>
                        <td>{tr.remark || "-"}</td>
                        <td>{new Date(tr.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {ledgerTab === "bookings" && (
              <div className="table-responsive">
                <table className="custom-table">
                  <thead>
                    <tr><th>Booking ID</th><th>Doctor</th><th>Date</th><th>Hospital Fee</th><th>Platform Charge</th><th>Method</th></tr>
                  </thead>
                  <tbody>
                    {detailBookings.length === 0 ? (
                      <tr><td colSpan={6} className="text-center py-3 text-muted">No doctor bookings yet.</td></tr>
                    ) : detailBookings.map((b) => (
                      <tr key={b._id}>
                        <td>{b.trx_id}</td>
                        <td>{b.doctor_id?.name || "N/A"}</td>
                        <td>{b.date}</td>
                        <td>{curSymbol}{Number(b.price).toFixed(2)}</td>
                        <td>{curSymbol}{Number(b.total_charge || 0).toFixed(2)}</td>
                        <td className="text-capitalize">{b.payment_method}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {ledgerTab === "services" && (
              <div className="table-responsive">
                <table className="custom-table">
                  <thead>
                    <tr><th>Booking ID</th><th>Date</th><th>Price</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {detailServices.length === 0 ? (
                      <tr><td colSpan={4} className="text-center py-3 text-muted">No home service requests yet.</td></tr>
                    ) : detailServices.map((s) => (
                      <tr key={s._id}>
                        <td>{s.trx_id}</td>
                        <td>{s.date}</td>
                        <td>{curSymbol}{Number(s.price).toFixed(2)}</td>
                        <td>{s.status === 1 ? "Completed" : s.status === 2 ? "Pending" : "Canceled"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Hospital List / Broadcast Mail */}
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h5 className="title mb-0">Hospital Care</h5>
          <div className="btn-group flex-wrap">
            {([
              ["all", "All Hospitals"],
              ["active", "Active"],
              ["email-unverified", "Email Unverified"],
              ["kyc-unverified", "KYC Unverified"],
              ["earnings", "Hospital Earnings"],
              ["banned", "Banned"],
              ["email-to-hospitals", "Email to Hospitals"],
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

        {tab === "email-to-hospitals" ? (
          <form onSubmit={sendBulkMail} className="row g-3 p-2">
            <div className="col-md-4">
              <label className="small fw-bold">Hospital Group *</label>
              <select
                className="form--control"
                value={bulkGroup}
                onChange={(e) => setBulkGroup(e.target.value)}
              >
                <option value="all">All Hospitals</option>
                <option value="active">Active Hospitals</option>
                <option value="email-unverified">Email Unverified</option>
                <option value="kyc-unverified">KYC Unverified</option>
                <option value="banned">Banned Hospitals</option>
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
                {sendingBulk ? "Sending..." : "Send Broadcast"}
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
                placeholder="Search hospital name, username, email, phone..."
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
                  {tab === "earnings" ? (
                    <tr>
                      <th>Hospital</th>
                      <th>Doctors</th>
                      <th>Online Wallet</th>
                      <th>Offline Wallet</th>
                      <th>Doctor Earnings</th>
                      <th>Home Svc Earnings</th>
                      <th>Platform Fees</th>
                      <th>Payouts (Paid)</th>
                      <th>Action</th>
                    </tr>
                  ) : (
                    <tr>
                      <th>Avatar</th>
                      <th>Hospital / Username</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Online / Offline Wallet</th>
                      <th>KYC</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={tab === "earnings" ? 9 : 8} className="text-center py-4 text-muted">
                        Loading hospitals...
                      </td>
                    </tr>
                  ) : pageHospitals.length === 0 ? (
                    <tr>
                      <td colSpan={tab === "earnings" ? 9 : 8} className="text-center py-4">
                        No hospitals found.
                      </td>
                    </tr>
                  ) : (
                    pageHospitals.map((h) => {
                      const kyc = getKycStatusInfo(h.kyc_verified);
                      const e = h.earnings;
                      if (tab === "earnings") {
                        return (
                          <tr key={h._id}>
                            <td>
                              <div className="fw-semibold">{h.hospital_name}</div>
                              <small className="text-muted">@{h.username}</small>
                            </td>
                            <td>{e?.doctorsCount ?? 0}</td>
                            <td className="fw-semibold">{curSymbol}{Number(e?.onlineBalance || 0).toFixed(2)}</td>
                            <td className="fw-semibold">{curSymbol}{Number(e?.offlineBalance || 0).toFixed(2)}</td>
                            <td>{curSymbol}{Number(e?.doctorEarnings || 0).toFixed(2)} ({e?.bookingsCount ?? 0})</td>
                            <td>{curSymbol}{Number(e?.homeServiceEarnings || 0).toFixed(2)} ({e?.serviceCount ?? 0})</td>
                            <td>{curSymbol}{Number(e?.platformFees || 0).toFixed(2)}</td>
                            <td>{curSymbol}{Number(e?.withdrawalsApproved || 0).toFixed(2)}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-sm btn--base"
                                title="Inspect Earnings & Wallet"
                                onClick={() => inspect(h.username)}
                              >
                                <i className="las la-chart-bar me-1" /> Ledger
                              </button>
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={h._id}>
                          <td>
                            <img
                              src={h.image_url || "/backend/images/default/profile-default.webp"}
                              alt={h.hospital_name}
                              style={{ width: "36px", height: "36px", borderRadius: "50%", objectFit: "cover" }}
                            />
                          </td>
                          <td>
                            <div className="fw-semibold">{h.hospital_name}</div>
                            <small className="text-muted">@{h.username}</small>
                          </td>
                          <td>{h.email}</td>
                          <td>{h.full_mobile || h.mobile || "-"}</td>
                          <td>
                            <div className="small">
                              Online: <strong>{curSymbol}{Number(e?.onlineBalance || 0).toFixed(2)}</strong>
                            </div>
                            <div className="small text-muted">
                              Offline: {curSymbol}{Number(e?.offlineBalance || 0).toFixed(2)}
                            </div>
                          </td>
                          <td>
                            <span className={kyc.class}>{kyc.value}</span>
                          </td>
                          <td>
                            <span className={`badge ${h.status ? "badge--success" : "badge--danger"}`}>
                              {h.status ? "Active" : "Banned"}
                            </span>
                          </td>
                          <td>
                            <div className="d-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-sm btn--base"
                                title="Hospital Details & KYC"
                                onClick={() => inspect(h.username)}
                              >
                                <i className="las la-info-circle" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn--info"
                                title="Login as Hospital"
                                onClick={() => impersonate(h.username)}
                              >
                                <i className="las la-sign-in-alt" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn--danger"
                                title="Delete Hospital"
                                onClick={() => setDeleteTarget(h)}
                              >
                                <i className="las la-trash" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="d-flex justify-content-between align-items-center mt-3">
                <span className="small text-muted">
                  Page {safePage} / {totalPages} ({hospitals.length} hospitals)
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

      {/* Add / Subtract Balance Modal */}
      <AdminModal
        open={balanceModalOpen}
        onClose={() => setBalanceModalOpen(false)}
        title={selected ? `Add / Subtract Balance — ${selected.hospital_name}` : "Adjust Balance"}
        size="md"
      >
        <form onSubmit={adjustBalance} className="row g-3">
          <div className="col-12">
            <label className="small fw-bold">Type *</label>
            <select
              className="form--control"
              value={balType}
              onChange={(e) => setBalType(e.target.value as "add" | "subtract")}
            >
              <option value="add">Add Balance (+)</option>
              <option value="subtract">Subtract Balance (-)</option>
            </select>
          </div>
          <div className="col-12">
            <label className="small fw-bold">Hospital Wallet *</label>
            <select
              className="form--control"
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              required
            >
              {wallets.map((w) => (
                <option key={w._id} value={w._id}>
                  Online Wallet ({w.currency_id?.code || "NGN"}) — Balance: {Number(w.balance).toFixed(2)}
                </option>
              ))}
              <option value="offline">
                Offline Cash Wallet ({curSymbol}) — Balance: {Number(kpis?.offlineBalance || 0).toFixed(2)}
              </option>
            </select>
          </div>
          <div className="col-12">
            <label className="small fw-bold">Amount *</label>
            <input
              type="number"
              min={0.01}
              step="0.01"
              className="form--control"
              placeholder="0.00"
              required
              value={balAmount}
              onChange={(e) => setBalAmount(e.target.value)}
            />
          </div>
          <div className="col-12">
            <label className="small fw-bold">Remark *</label>
            <input
              className="form--control"
              placeholder="Write reason or note..."
              required
              value={balRemark}
              onChange={(e) => setBalRemark(e.target.value)}
            />
          </div>
          <div className="col-12 d-flex justify-content-end gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setBalanceModalOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn--base" disabled={updatingBal}>
              {updatingBal ? "Updating..." : "Confirm Adjustment"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Send Email Modal */}
      <AdminModal
        open={sendMailOpen}
        onClose={() => setSendMailOpen(false)}
        title={selected ? `Send Email to ${selected.hospital_name}` : "Send Email"}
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
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setSendMailOpen(false)}
            >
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
        title={selected ? `Login Logs — ${selected.hospital_name}` : "Login Logs"}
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
        title={selected ? `Email Logs — ${selected.hospital_name}` : "Email Logs"}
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

      {/* Reject KYC Modal */}
      <AdminModal
        open={rejectKycOpen}
        onClose={() => setRejectKycOpen(false)}
        title="Reject Hospital KYC"
        size="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            kycAction("kyc-reject");
          }}
        >
          <div className="mb-3">
            <label className="small fw-bold">Rejection Reason *</label>
            <textarea
              className="form--control"
              rows={4}
              required
              placeholder="Explain why the submitted KYC documents were rejected..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => setRejectKycOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-sm btn--danger" disabled={kycBusy}>
              {kycBusy ? "Rejecting..." : "Confirm Reject"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Approve KYC Confirm */}
      <ConfirmModal
        open={approveKycOpen}
        onOpenChange={setApproveKycOpen}
        title="Approve Hospital KYC?"
        description={`Are you sure you want to approve KYC verification for "${selected?.hospital_name}"?`}
        confirmLabel="Approve KYC"
        danger={false}
        loading={kycBusy}
        onConfirm={() => kycAction("kyc-approve")}
      />

      {/* Delete Hospital Confirm */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Hospital Account?"
        description={`Are you sure you want to delete "${deleteTarget?.hospital_name}" (@${deleteTarget?.username})? The hospital will be deactivated and removed from active listings while preserving booking & wallet history.`}
        confirmLabel="Delete Hospital"
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export default function AdminHospitalsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading hospital care...</div>}>
      <AdminHospitalsInner />
    </Suspense>
  );
}
