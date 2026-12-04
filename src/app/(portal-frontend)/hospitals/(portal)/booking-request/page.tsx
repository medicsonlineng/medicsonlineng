"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getBookingStatusInfo, GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import PaginationBar from "@/components/shared/PaginationBar";
import { useI18n } from "@/components/shared/I18nContext";

interface BookingReqRow {
  _id: string;
  uuid: string;
  trx_id: string;
  date: string;
  price: number;
  total_charge?: number;
  payable_price?: number;
  payment_method: string;
  type: string;
  status: number;
  message?: string;
  reject_reason?: string;
  prescription_url?: string | null;
  prescription?: {
    file?: string | null;
    original_name?: string | null;
    notes?: string | null;
    uploaded_by?: string | null;
    uploaded_at?: string | null;
  } | null;
  doctor_id?: { name?: string; specialty?: string; fees?: number };
  schedule_id?: { from_time?: string; to_time?: string; day?: number };
  booking_data?: {
    data?: {
      name?: string;
      number?: string;
      email?: string;
      visit_type?: string;
      gender?: string;
      age?: string | number;
      age_type?: string;
      message?: string;
    };
  };
}

const PAGE_SIZE = 10;

export default function HospitalBookingRequestPage() {
  const { t } = useI18n();
  const [bookings, setBookings] = useState<BookingReqRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [selected, setSelected] = useState<BookingReqRow | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [confirmAction, setConfirmAction] = useState<{
    status: number;
    title: string;
    description: string;
  } | null>(null);
  const [updating, setUpdating] = useState(false);

  // Prescription upload state
  const [rxNotes, setRxNotes] = useState("");
  const [rxFile, setRxFile] = useState<File | null>(null);
  const [sendingRx, setSendingRx] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/hospitals/booking-requests");
      const j = await r.json();
      if (!r.ok) {
        toast.error(j?.message?.error?.[0] || t("Failed to load booking requests."));
        return;
      }
      const list: BookingReqRow[] = j?.data?.bookings || [];
      setBookings(list);
      setSelected((prev) => (prev ? list.find((item) => item.uuid === prev.uuid) || prev : null));
    } catch {
      toast.error(t("Network error while loading booking requests."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    fetch("/api/global?type=currency")
      .then((r) => r.json())
      .then((j) => j?.data?.currency?.code && setCurCode(j.data.currency.code));
  }, []);

  const openDetails = (b: BookingReqRow) => {
    setSelected(b);
    setRxNotes(b.prescription?.notes || "");
    setRxFile(null);
  };

  const updateStatus = async (uuid: string, status: number) => {
    setUpdating(true);
    try {
      const res = await fetch("/api/hospitals/booking-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uuid, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Update failed."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Booking status updated!"));
      setConfirmAction(null);
      setSelected((prev) => (prev ? { ...prev, status } : null));
      load();
    } finally {
      setUpdating(false);
    }
  };

  const handleSharePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!rxNotes.trim() && !rxFile) {
      toast.error(t("Please attach a prescription file or enter prescription notes."));
      return;
    }
    setSendingRx(true);
    try {
      const fd = new FormData();
      fd.append("uuid", selected.uuid);
      fd.append("notes", rxNotes.trim());
      if (rxFile) fd.append("prescription", rxFile);

      const res = await fetch("/api/hospitals/booking-requests", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to share prescription."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Prescription shared with patient!"));
      setRxFile(null);
      await load();
    } finally {
      setSendingRx(false);
    }
  };

  const filtered = bookings.filter((b) => {
    if (statusFilter === "pending" && b.status !== PaymentGatewayConst.STATUS_PENDING) return false;
    if (statusFilter === "completed" && b.status !== PaymentGatewayConst.STATUS_SUCCESS) return false;
    if (statusFilter === "canceled" && b.status !== PaymentGatewayConst.STATUS_REJECTED) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = [
        b.trx_id,
        b.booking_data?.data?.name,
        b.booking_data?.data?.email,
        b.booking_data?.data?.number,
        b.doctor_id?.name,
        b.date,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="table-header-title">
          <div className="table-name mb-10">
            <h3 className="title">{t("Doctor Booking Requests")}</h3>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-10">
            <div className="hospital-filter-group" role="group" aria-label={t("Filter booking requests")}>
              {[
                ["all", "All"],
                ["pending", "Pending"],
                ["completed", "Completed"],
                ["canceled", "Canceled"],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={statusFilter === key ? "btn--base" : "hospital-filter-tab"}
                  style={statusFilter === key ? { padding: "7px 14px", fontSize: "12px", borderRadius: "5px" } : undefined}
                  onClick={() => {
                    setStatusFilter(key);
                    setPage(1);
                  }}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            <input
              type="text"
              className="form--control"
              style={{ maxWidth: "240px", height: "36px" }}
              placeholder={t("Search patient, ID, doctor...")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="table-responsive">
          <table className="table table-striped custom-table">
            <thead>
              <tr>
                <th>{t("Patient Name")}</th>
                <th>{t("Mobile")}</th>
                <th>{t("Email")}</th>
                <th>{t("Visit Type")}</th>
                <th>{t("Schedule Date")}</th>
                <th>{t("Payment Type")}</th>
                <th>{t("Status")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4">
                    <div className="alert alert-primary mb-0">{t("No Record Found!")}</div>
                  </td>
                </tr>
              ) : (
                pageItems.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  return (
                    <tr key={b._id}>
                      <td>
                        <div className="fw-semibold">{b.booking_data?.data?.name || "N/A"}</div>
                        <small className="text-muted">{b.trx_id}</small>
                      </td>
                      <td>{b.booking_data?.data?.number || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td>{b.booking_data?.data?.visit_type || "New"}</td>
                      <td>
                        {b.date}
                        {b.schedule_id?.from_time && (
                          <div className="small text-muted">
                            {b.schedule_id.from_time} - {b.schedule_id.to_time}
                          </div>
                        )}
                      </td>
                      <td className="text-capitalize">{b.type || b.payment_method}</td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                        {b.prescription && (
                          <span className="badge bg-info text-dark ms-1" title="Prescription shared">
                            Rx
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn--base btn-icon"
                          onClick={() => openDetails(b)}
                        >
                          <i className="las la-eye" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <PaginationBar page={safePage} totalPages={totalPages} onPageChange={setPage} />

      <AdminModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${t("Booking Request Details")} (${selected.trx_id})` : ""}
        size="lg"
      >
        {selected && (
          <div className="booking-request-details p-0 shadow-none bg-transparent">
            <div className="preview-list-wrapper mb-4">
              {[
                ["las la-user", t("Patient Name"), selected.booking_data?.data?.name || "N/A"],
                ["las la-envelope", t("Email"), selected.booking_data?.data?.email || "N/A"],
                ["las la-mobile", t("Mobile"), selected.booking_data?.data?.number || "N/A"],
                [
                  "las la-venus-mars",
                  t("Age / Gender"),
                  `${selected.booking_data?.data?.age || "N/A"} ${selected.booking_data?.data?.age_type || ""} / ${selected.booking_data?.data?.gender || "N/A"}`.trim(),
                ],
                ["las la-eye", t("Visit Type"), selected.booking_data?.data?.visit_type || "New"],
                ["las la-stethoscope", t("Doctor Name"), selected.doctor_id?.name || "N/A"],
                ["las la-calendar", t("Schedule Date"), selected.date],
                [
                  "las la-clock",
                  t("Schedule Time"),
                  selected.schedule_id?.from_time
                    ? `${selected.schedule_id.from_time} - ${selected.schedule_id.to_time}`
                    : "N/A",
                ],
                ["las la-comment", t("Patient Message"), selected.booking_data?.data?.message || selected.message || "-"],
                ["las la-money-bill-wave", t("Doctor Fees"), `${Number(selected.price || 0).toFixed(2)} ${curCode}`],
                ["las la-battery-half", t("Charge"), `${Number(selected.total_charge || 0).toFixed(2)} ${curCode}`],
                [
                  "las la-wallet",
                  t("Total Payable"),
                  `${Number(selected.payable_price || selected.price || 0).toFixed(2)} ${curCode}`,
                ],
                ["las la-credit-card", t("Payment Method"), `${selected.payment_method} (${selected.type || "cash"})`],
                ["las la-check-circle", t("Status"), getBookingStatusInfo(selected.status).value],
              ].map(([icon, k, v]) => (
                <div key={String(k)} className="preview-list-item">
                  <div className="preview-list-left">
                    <div className="preview-list-user-wrapper">
                      <div className="preview-list-user-icon">
                        <i className={icon} />
                      </div>
                      <div className="preview-list-user-content">
                        <span>{k}:</span>
                      </div>
                    </div>
                  </div>
                  <div className="preview-list-right">
                    <span>{v}</span>
                  </div>
                </div>
              ))}
            </div>

            {selected.status === PaymentGatewayConst.STATUS_PENDING && (
              <div className="d-flex gap-3 mb-4">
                <button
                  type="button"
                  className="btn-accept btn text-white px-4 py-2 border-0 rounded"
                  disabled={updating}
                  onClick={() =>
                    setConfirmAction({
                      status: PaymentGatewayConst.STATUS_SUCCESS,
                      title: t("Complete Appointment?"),
                      description: t("Mark this appointment as completed and notify the patient?"),
                    })
                  }
                >
                  {t("Complete")}
                </button>
                <button
                  type="button"
                  className="btn-cancel btn text-white px-4 py-2 border-0 rounded"
                  disabled={updating}
                  onClick={() =>
                    setConfirmAction({
                      status: PaymentGatewayConst.STATUS_REJECTED,
                      title:
                        selected.type === GlobalConst.ONLINE_PAYMENT
                          ? t("Cancel Online Paid Booking?")
                          : t("Cancel Appointment?"),
                      description:
                        selected.type === GlobalConst.ONLINE_PAYMENT
                          ? t(
                              "If you cancel this online booking request, you must return the total amount along with charges to the patient."
                            )
                          : t("Are you sure you want to cancel this booking request?"),
                    })
                  }
                >
                  {t("Cancel")}
                </button>
              </div>
            )}

            <div className="border-top pt-3">
              <h5 className="mb-3">
                <i className="las la-file-prescription me-1" />
                {t("Share Prescription / Medical Update")}
              </h5>
              {selected.prescription_url && (
                <div className="alert alert-info d-flex justify-content-between align-items-center py-2 mb-3">
                  <span>
                    <i className="las la-paperclip me-1" />
                    {selected.prescription?.original_name || t("Current Prescription Document")}
                  </span>
                  <a
                    href={selected.prescription_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn--base"
                  >
                    {t("View / Download")}
                  </a>
                </div>
              )}
              <form onSubmit={handleSharePrescription}>
                <div className="mb-3">
                  <label className="form-label fw-semibold">{t("Prescription / Doctor Notes")}</label>
                  <textarea
                    className="form--control"
                    rows={3}
                    placeholder={t("Enter diagnosis, medication dosage, follow-up instructions...")}
                    value={rxNotes}
                    onChange={(e) => setRxNotes(e.target.value)}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold">
                    {t("Attach Prescription File (PDF / Image)")}
                  </label>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    className="form--control"
                    onChange={(e) => setRxFile(e.target.files?.[0] || null)}
                  />
                </div>
                <button type="submit" className="btn--base" disabled={sendingRx}>
                  {sendingRx ? t("Sending...") : t("Share Prescription & Notify Patient")}
                </button>
              </form>
            </div>
          </div>
        )}
      </AdminModal>

      <ConfirmModal
        open={Boolean(confirmAction)}
        onOpenChange={(o) => !o && setConfirmAction(null)}
        title={confirmAction?.title || ""}
        description={confirmAction?.description || ""}
        confirmLabel={t("Confirm")}
        danger={confirmAction?.status === PaymentGatewayConst.STATUS_REJECTED}
        loading={updating}
        onConfirm={() => {
          if (selected && confirmAction) {
            return updateStatus(selected.uuid, confirmAction.status);
          }
        }}
      />
    </div>
  );
}
