"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getBookingStatusInfo, PaymentGatewayConst } from "@/lib/constants";
import AdminModal from "@/components/admin/AdminModal";

interface BookingLog {
  _id: string;
  booking_type?: "home-service" | "health-package";
  trx_id: string;
  date: string;
  price: number;
  total_charge: number;
  payable_price: number;
  payment_method: string;
  type?: string;
  remark?: string;
  message?: string;
  status: number;
  createdAt?: string;
  prescription_url?: string | null;
  prescription?: {
    file?: string | null;
    original_name?: string | null;
    notes?: string | null;
    uploaded_by?: string | null;
    uploaded_at?: string | null;
  } | null;
  doctor_id?: { name?: string; specialty?: string; contact?: string; address?: string };
  schedule_id?: { from_time?: string; to_time?: string; day?: number };
  hospital_id?: { hospital_name?: string; email?: string };
  user_id?: { firstname?: string; lastname?: string; email?: string };
  booking_data?: {
    data?: {
      name?: string;
      email?: string;
      number?: string;
      gender?: string;
      age?: string | number;
      age_type?: string;
      visit_type?: string;
      message?: string;
      address?: string;
      shift?: string;
      time?: string;
      package_name?: string;
      investigations?: Array<{ name?: string; price?: number }>;
    };
  };
}

const PAGE_SIZE = 20;

function AdminBookingLogInner() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const statusParam = searchParams.get("status");
  const trxParam = searchParams.get("trx");
  const initialMode: "doctor" | "home-service" = typeParam === "home-service" ? "home-service" : "doctor";
  const initialTab =
    statusParam === "pending" || statusParam === "complete" || statusParam === "canceled"
      ? statusParam
      : "all";

  const [mode, setMode] = useState<"doctor" | "home-service">(initialMode);
  const [tab, setTab] = useState<"all" | "pending" | "complete" | "canceled">(initialTab);
  const [logs, setLogs] = useState<BookingLog[]>([]);
  const [serviceLogs, setServiceLogs] = useState<BookingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BookingLog | null>(null);
  const [selectedService, setSelectedService] = useState<BookingLog | null>(null);
  const [curSymbol, setCurSymbol] = useState("₦");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [updating, setUpdating] = useState(false);

  // Prescription state
  const [rxNotes, setRxNotes] = useState("");
  const [rxFile, setRxFile] = useState<File | null>(null);
  const [sendingRx, setSendingRx] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = async (t = tab, m = mode) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (t !== "all") params.set("status", t);
      if (m === "home-service") params.set("type", "home-service");
      const qs = params.toString() ? `?${params.toString()}` : "";
      const r = await fetch(`/api/admin/booking-logs${qs}`);
      const j = await r.json();
      if (j?.data?.currency?.symbol) setCurSymbol(j.data.currency.symbol);

      if (m === "home-service") {
        const list: BookingLog[] = j?.data?.serviceLogs || [];
        setServiceLogs(list);
        setSelectedService((prev) => (prev ? list.find((item) => item.trx_id === prev.trx_id) || prev : null));
      } else {
        const list: BookingLog[] = j?.data?.logs || [];
        setLogs(list);
        setSelected((prev) => (prev ? list.find((item) => item.trx_id === prev.trx_id) || prev : null));
        if (trxParam) {
          const hit = list.find((item) => item.trx_id === trxParam);
          if (hit) {
            setSelected(hit);
            setRxNotes(hit.prescription?.notes || "");
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(tab, mode);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, mode]);

  const openDetails = (l: BookingLog) => {
    setSelected(l);
    setRxNotes(l.prescription?.notes || "");
    setRxFile(null);
  };

  const updateStatus = async (trxId: string, status: number, isHomeService = false) => {
    setUpdating(true);
    try {
      const res = await fetch("/api/admin/booking-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isHomeService
            ? { op: "home-service-status", trx_id: trxId, status }
            : { trx_id: trxId, status }
        ),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "Booking status updated!");
        if (isHomeService) {
          setSelectedService((prev) => (prev ? { ...prev, status } : null));
        } else {
          setSelected((prev) => (prev ? { ...prev, status } : null));
        }
        load(tab, mode);
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to update status.");
      }
    } finally {
      setUpdating(false);
    }
  };

  const handleSharePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!rxNotes.trim() && !rxFile) {
      toast.error("Please attach a prescription file or enter prescription notes.");
      return;
    }
    setSendingRx(true);
    try {
      const fd = new FormData();
      fd.append("trx_id", selected.trx_id);
      fd.append("notes", rxNotes.trim());
      if (rxFile) fd.append("prescription", rxFile);
      const res = await fetch("/api/admin/booking-logs", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed to share prescription.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Prescription shared!");
      setRxFile(null);
      await load(tab, mode);
    } finally {
      setSendingRx(false);
    }
  };

  const activeList = mode === "home-service" ? serviceLogs : logs;
  const filtered = activeList.filter((l) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    const hay = [
      l.trx_id,
      l.doctor_id?.name,
      l.hospital_id?.hospital_name,
      l.booking_data?.data?.name,
      l.booking_data?.data?.email,
      l.booking_data?.data?.number,
      l.user_id?.email,
      l.date,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div>
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <h5 className="title mb-0">
              {mode === "home-service"
                ? "Home Service & Health Package Logs"
                : "Doctor Booking Logs"}
            </h5>
            <div className="btn-group">
              <button
                type="button"
                className={`btn btn-sm ${mode === "doctor" ? "btn--primary" : "btn-outline-primary"}`}
                onClick={() => setMode("doctor")}
              >
                Doctor Bookings
              </button>
              <button
                type="button"
                className={`btn btn-sm ${mode === "home-service" ? "btn--primary" : "btn-outline-primary"}`}
                onClick={() => setMode("home-service")}
              >
                Services &amp; Packages
              </button>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <input
              type="text"
              className="form--control"
              style={{ maxWidth: "240px", height: "34px" }}
              placeholder="Search ID, patient, hospital..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <div className="btn-group">
              {(["all", "pending", "complete", "canceled"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`}
                  onClick={() => setTab(t)}
                >
                  {t.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>{mode === "home-service" ? "Hospital" : "Doctor"}</th>
                <th>Patient</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Date</th>
                <th>Payable</th>
                <th>Method</th>
                <th>Status</th>
                <th>Created Time</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} className="text-center py-4 text-muted">
                    Loading logs...
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-4">
                    No booking logs found.
                  </td>
                </tr>
              ) : (
                pageItems.map((l) => {
                  const badge = getBookingStatusInfo(l.status);
                  return (
                    <tr key={l._id}>
                      <td>
                        <div>{l.trx_id}</div>
                        {mode === "home-service" && (
                          <span
                            className={`badge ${l.booking_type === "health-package" ? "bg-info text-dark" : "bg-light text-dark border"}`}
                            style={{ fontSize: "10px" }}
                          >
                            {l.booking_type === "health-package" ? "Health Package" : "Home Service"}
                          </span>
                        )}
                      </td>
                      <td>
                        {mode === "home-service"
                          ? l.hospital_id?.hospital_name || "N/A"
                          : l.doctor_id?.name || "N/A"}
                      </td>
                      <td>{l.booking_data?.data?.name || l.user_id?.firstname || "N/A"}</td>
                      <td>{l.booking_data?.data?.email || l.user_id?.email || "N/A"}</td>
                      <td>{l.booking_data?.data?.number || "N/A"}</td>
                      <td>{l.date}</td>
                      <td>
                        {curSymbol}
                        {Number(l.payable_price || l.price || 0).toFixed(2)}
                      </td>
                      <td className="text-capitalize">{l.payment_method}</td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                        {l.prescription && (
                          <span className="badge bg-info text-dark ms-1" title="Prescription shared">
                            Rx
                          </span>
                        )}
                      </td>
                      <td>{l.createdAt ? new Date(l.createdAt).toLocaleString() : "-"}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn--base"
                          onClick={() =>
                            mode === "home-service" ? setSelectedService(l) : openDetails(l)
                          }
                        >
                          <i className="las la-info-circle" />
                        </button>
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
              Page {safePage} / {totalPages} ({filtered.length} records)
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
      </div>

      {/* Doctor Booking Modal */}
      <AdminModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Doctor Booking Details — ${selected.trx_id}` : ""}
        size="xl"
      >
        {selected && (
          <div>
            <div className="row g-3 mb-3">
              <div className="col-md-4 transaction-area p-3 rounded border">
                <h6 className="fw-bold mb-2">Patient Information</h6>
                <p className="mb-1 small">Name: {selected.booking_data?.data?.name || "N/A"}</p>
                <p className="mb-1 small">
                  Email: {selected.booking_data?.data?.email || selected.user_id?.email || "N/A"}
                </p>
                <p className="mb-1 small">Mobile: {selected.booking_data?.data?.number || "N/A"}</p>
                <p className="mb-1 small">
                  Age / Gender: {selected.booking_data?.data?.age || "N/A"}{" "}
                  {selected.booking_data?.data?.age_type || ""} /{" "}
                  {selected.booking_data?.data?.gender || "N/A"}
                </p>
                <p className="mb-0 small">
                  Visit Type: {selected.booking_data?.data?.visit_type || "New"}
                </p>
              </div>
              <div className="col-md-4 transaction-area p-3 rounded border">
                <h6 className="fw-bold mb-2">Hospital, Doctor &amp; Schedule</h6>
                <p className="mb-1 small">
                  Hospital: {selected.hospital_id?.hospital_name || "N/A"}
                </p>
                <p className="mb-1 small">Doctor: {selected.doctor_id?.name || "N/A"}</p>
                <p className="mb-1 small">Contact: {selected.doctor_id?.contact || "N/A"}</p>
                <p className="mb-1 small">Address: {selected.doctor_id?.address || "N/A"}</p>
                <p className="mb-1 small">Date: {selected.date}</p>
                <p className="mb-0 small">
                  Time:{" "}
                  {selected.schedule_id?.from_time
                    ? `${selected.schedule_id.from_time} - ${selected.schedule_id.to_time}`
                    : "N/A"}
                </p>
              </div>
              <div className="col-md-4 transaction-area p-3 rounded border">
                <h6 className="fw-bold mb-2">Payment &amp; Status</h6>
                <p className="mb-1 small">
                  Doctor Fee: {curSymbol}
                  {Number(selected.price).toFixed(2)}
                </p>
                <p className="mb-1 small">
                  Charge: {curSymbol}
                  {Number(selected.total_charge).toFixed(2)}
                </p>
                <p className="mb-1 small fw-bold">
                  Total Payable: {curSymbol}
                  {Number(selected.payable_price).toFixed(2)}
                </p>
                <p className="mb-1 small text-capitalize">
                  Method: {selected.payment_method} ({selected.type || "cash"})
                </p>
                <p className="mb-1 small">Remark: {selected.remark || "-"}</p>
                <p className="mb-0 small">
                  Message: {selected.booking_data?.data?.message || selected.message || "-"}
                </p>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2 mb-4">
              <button
                type="button"
                className="btn btn-sm btn--success"
                disabled={updating}
                onClick={() => updateStatus(selected.trx_id, PaymentGatewayConst.STATUS_SUCCESS)}
              >
                Mark Complete
              </button>
              <button
                type="button"
                className="btn btn-sm btn--warning"
                disabled={updating}
                onClick={() => updateStatus(selected.trx_id, PaymentGatewayConst.STATUS_PENDING)}
              >
                Mark Pending
              </button>
              <button
                type="button"
                className="btn btn-sm btn--danger"
                disabled={updating}
                onClick={() => updateStatus(selected.trx_id, PaymentGatewayConst.STATUS_REJECTED)}
              >
                Mark Canceled
              </button>
            </div>

            <div className="border-top pt-3">
              <h6 className="fw-bold mb-2">
                <i className="las la-file-prescription me-1" />
                Share Prescription / Send Update to Patient
              </h6>
              {selected.prescription_url && (
                <div className="alert alert-info d-flex justify-content-between align-items-center py-2 mb-3">
                  <span>
                    <i className="las la-paperclip me-1" />
                    {selected.prescription?.original_name || "Current Prescription Document"}
                    {selected.prescription?.uploaded_by
                      ? ` (by ${selected.prescription.uploaded_by})`
                      : ""}
                  </span>
                  <a
                    href={selected.prescription_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn--base"
                  >
                    View / Download
                  </a>
                </div>
              )}
              <form onSubmit={handleSharePrescription}>
                <div className="mb-3">
                  <label className="form-label fw-semibold">Prescription / Update Notes</label>
                  <textarea
                    className="form--control"
                    rows={3}
                    placeholder="Write prescription instructions or appointment update..."
                    value={rxNotes}
                    onChange={(e) => setRxNotes(e.target.value)}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">
                    Attach Prescription File (PDF / Image)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    className="form--control"
                    onChange={(e) => setRxFile(e.target.files?.[0] || null)}
                  />
                </div>
                <button type="submit" className="btn btn--base btn-sm" disabled={sendingRx}>
                  {sendingRx ? "Sharing..." : "Share Prescription & Notify Patient"}
                </button>
              </form>
            </div>
          </div>
        )}
      </AdminModal>

      {/* Home Service Booking Details Modal */}
      <AdminModal
        open={Boolean(selectedService)}
        onClose={() => setSelectedService(null)}
        title={selectedService ? `Home Service Details — ${selectedService.trx_id}` : ""}
        size="lg"
      >
        {selectedService && (
          <div>
            <div className="row g-3 mb-3">
              <div className="col-md-6 p-3 rounded border">
                <h6 className="fw-bold mb-2">Patient &amp; Location</h6>
                <p className="mb-1 small">Name: {selectedService.booking_data?.data?.name || "N/A"}</p>
                <p className="mb-1 small">Email: {selectedService.booking_data?.data?.email || selectedService.user_id?.email || "N/A"}</p>
                <p className="mb-1 small">Mobile: {selectedService.booking_data?.data?.number || "N/A"}</p>
                <p className="mb-1 small">
                  Age / Gender: {selectedService.booking_data?.data?.age || "N/A"}{" "}
                  {selectedService.booking_data?.data?.age_type || ""} /{" "}
                  {selectedService.booking_data?.data?.gender || "N/A"}
                </p>
                <p className="mb-0 small">Address: {selectedService.booking_data?.data?.address || "N/A"}</p>
              </div>
              <div className="col-md-6 p-3 rounded border">
                <h6 className="fw-bold mb-2">Hospital, Schedule &amp; Payment</h6>
                <p className="mb-1 small">
                  Type: {selectedService.booking_type === "health-package" ? "Health Package" : "Home Service"}
                </p>
                <p className="mb-1 small">Hospital: {selectedService.hospital_id?.hospital_name || "N/A"}</p>
                <p className="mb-1 small">Date: {selectedService.date}</p>
                <p className="mb-1 small text-capitalize">
                  Shift / Time: {selectedService.booking_data?.data?.shift || "-"} {selectedService.booking_data?.data?.time || ""}
                </p>
                <p className="mb-1 small">
                  Base Fee: {curSymbol}{Number(selectedService.price || 0).toFixed(2)} | Charge: {curSymbol}{Number(selectedService.total_charge || 0).toFixed(2)}
                </p>
                <p className="mb-1 small fw-bold text-capitalize">
                  Payable: {curSymbol}{Number(selectedService.payable_price || selectedService.price || 0).toFixed(2)} ({selectedService.payment_method || "Cash"} · {selectedService.type || "cash"})
                </p>
                <p className="mb-0 small">
                  Status: <span className={getBookingStatusInfo(selectedService.status).class}>{getBookingStatusInfo(selectedService.status).value}</span>
                </p>
              </div>
              <div className="col-12 p-3 rounded border">
                <h6 className="fw-bold mb-2">
                  {selectedService.booking_type === "health-package"
                    ? "Selected Health Package"
                    : "Requested Home Investigations"}
                </h6>
                <div className="d-flex flex-wrap gap-2">
                  {(selectedService.booking_data?.data?.investigations || []).map((inv, idx) => (
                    <span key={idx} className="badge bg-info text-dark p-2">
                      {inv.name} — {curSymbol}{Number(inv.price || 0).toFixed(2)}
                    </span>
                  ))}
                </div>
                {(selectedService.booking_data?.data?.message || selectedService.message) && (
                  <p className="small text-muted mt-2 mb-0">
                    Note: {selectedService.booking_data?.data?.message || selectedService.message}
                  </p>
                )}
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-sm btn--success"
                disabled={updating}
                onClick={() => updateStatus(selectedService.trx_id, PaymentGatewayConst.STATUS_SUCCESS, true)}
              >
                Mark Complete (Credit Offline Wallet)
              </button>
              <button
                type="button"
                className="btn btn-sm btn--warning"
                disabled={updating}
                onClick={() => updateStatus(selectedService.trx_id, PaymentGatewayConst.STATUS_PENDING, true)}
              >
                Mark Pending
              </button>
              <button
                type="button"
                className="btn btn-sm btn--danger"
                disabled={updating}
                onClick={() => updateStatus(selectedService.trx_id, PaymentGatewayConst.STATUS_REJECTED, true)}
              >
                Mark Canceled
              </button>
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}

export default function AdminBookingLogPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading booking logs...</div>}>
      <AdminBookingLogInner />
    </Suspense>
  );
}
