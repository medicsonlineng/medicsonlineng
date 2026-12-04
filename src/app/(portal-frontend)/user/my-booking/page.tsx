"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getBookingStatusInfo } from "@/lib/constants";
import AdminModal from "@/components/admin/AdminModal";
import { useI18n } from "@/components/shared/I18nContext";

interface DoctorBookingRow {
  _id: string;
  trx_id: string;
  date: string;
  payment_method: string;
  type?: string;
  price: number;
  total_charge: number;
  payable_price: number;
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
  booking_data?: {
    data?: {
      name?: string;
      email?: string;
      visit_type?: string;
      number?: string;
      gender?: string;
      age?: string | number;
      age_type?: string;
      message?: string;
    };
  };
  doctor_id?: { name?: string; specialty?: string; contact?: string; address?: string };
  hospital_id?: { hospital_name?: string };
  schedule_id?: { from_time?: string; to_time?: string };
}

const PAGE_SIZE = 10;

function UserMyBookingsInner() {
  const searchParams = useSearchParams();
  const { t } = useI18n();
  const [bookings, setBookings] = useState<DoctorBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<DoctorBookingRow | null>(null);
  const [page, setPage] = useState(1);
  const toastedRef = useRef(false);

  useEffect(() => {
    if (!toastedRef.current && searchParams.get("payment") === "success") {
      toastedRef.current = true;
      toast.success(t("Payment successful! Your appointment has been confirmed."));
    }
  }, [searchParams, t]);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/user/bookings?q=${encodeURIComponent(search)}`)
        .then((r) => r.json())
        .then((j) => {
          setBookings(j?.data?.bookings || []);
          if (j?.data?.currency?.code) setCurCode(j.data.currency.code);
          setPage(1);
        })
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(bookings.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = bookings.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const formatSchedule = (b: DoctorBookingRow) => {
    if (b.schedule_id?.from_time && b.schedule_id?.to_time) {
      return `${b.date} (${b.schedule_id.from_time} - ${b.schedule_id.to_time})`;
    }
    return b.date;
  };

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h4 className="title mb-0">{t("Booking History")}</h4>
          <input
            type="text"
            className="form--control"
            style={{ maxWidth: "350px" }}
            placeholder={t("Ex: Booking Id / Payment Type / Name")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Booking ID")}</th>
                <th>{t("Doctor Name")}</th>
                <th>{t("Visit Type")}</th>
                <th>{t("Patient Name")}</th>
                <th>{t("Email")}</th>
                <th>{t("Schedule")}</th>
                <th>{t("Status")}</th>
                <th>{t("Action")}</th>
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
                    <div className="alert alert-primary w-100 text-center mb-0">
                      {t("No Record Found!")}
                    </div>
                  </td>
                </tr>
              ) : (
                pageItems.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  return (
                    <tr key={b._id}>
                      <td>{b.trx_id}</td>
                      <td>{b.doctor_id?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.visit_type || "New"}</td>
                      <td>{b.booking_data?.data?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td>{formatSchedule(b)}</td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                        {b.prescription && (
                          <span className="badge bg-info text-dark ms-1" title="Prescription Available">
                            Rx
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn--base"
                          style={{ padding: "5px 12px", fontSize: "12px" }}
                          onClick={() => setSelected(b)}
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

        {totalPages > 1 && (
          <div className="d-flex justify-content-between align-items-center mt-3">
            <span className="small text-muted">
              {t("Page")} {safePage} / {totalPages}
            </span>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn-cancel"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t("Previous")}
              </button>
              <button
                type="button"
                className="btn--base"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {t("Next")}
              </button>
            </div>
          </div>
        )}
      </div>

      <AdminModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${t("Doctor Booking Details")} — ${selected.trx_id}` : ""}
        size="lg"
      >
        {selected && (
          <div>
            <div className="preview-list-wrapper mb-3">
              {[
                [t("Status"), getBookingStatusInfo(selected.status).value],
                [t("Hospital"), selected.hospital_id?.hospital_name || "N/A"],
                [
                  t("Doctor"),
                  selected.doctor_id?.name
                    ? `${selected.doctor_id.name}${selected.doctor_id.specialty ? ` (${selected.doctor_id.specialty})` : ""}`
                    : "N/A",
                ],
                ...(selected.doctor_id?.contact ? [[t("Doctor Contact"), selected.doctor_id.contact]] : []),
                ...(selected.doctor_id?.address ? [[t("Location"), selected.doctor_id.address]] : []),
                [t("Patient Name"), selected.booking_data?.data?.name || "N/A"],
                [t("Email"), selected.booking_data?.data?.email || "N/A"],
                [t("Mobile"), selected.booking_data?.data?.number || "N/A"],
                [t("Visit Type"), selected.booking_data?.data?.visit_type || "New"],
                [t("Schedule"), formatSchedule(selected)],
                [t("Payment Method"), `${selected.payment_method}${selected.type ? ` (${selected.type})` : ""}`],
                [t("Doctor Fee"), `${Number(selected.price || 0).toFixed(2)} ${curCode}`],
                [t("Platform Charge"), `${Number(selected.total_charge || 0).toFixed(2)} ${curCode}`],
                [t("Total Payable"), `${Number(selected.payable_price || 0).toFixed(2)} ${curCode}`],
                ...(selected.booking_data?.data?.message || selected.message
                  ? [[t("Message"), selected.booking_data?.data?.message || selected.message || ""]]
                  : []),
                ...(selected.reject_reason
                  ? [[t("Rejection / Cancel Reason"), selected.reject_reason]]
                  : []),
              ].map(([label, val]) => (
                <div key={label} className="preview-list-item d-flex justify-content-between py-2 border-bottom">
                  <span className="fw-semibold">{label}</span>
                  <span className="text-end">{val}</span>
                </div>
              ))}
            </div>

            {selected.prescription && (
              <div className="p-3 rounded border bg-light mt-3">
                <h6 className="fw-bold mb-2">
                  <i className="las la-file-prescription me-1 text--base" />
                  {t("Shared Prescription & Doctor Notes")}
                </h6>
                {selected.prescription.notes && (
                  <p className="mb-2" style={{ whiteSpace: "pre-line" }}>
                    {selected.prescription.notes}
                  </p>
                )}
                {selected.prescription_url && (
                  <a
                    href={selected.prescription_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn--base btn-sm d-inline-block"
                    style={{ padding: "6px 14px", fontSize: "13px" }}
                  >
                    <i className="las la-download me-1" />
                    {selected.prescription.original_name || t("Download Prescription")}
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </AdminModal>
    </div>
  );
}

export default function UserMyBookingsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading booking history...</div>}>
      <UserMyBookingsInner />
    </Suspense>
  );
}
