"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getBookingStatusInfo, PaymentGatewayConst } from "@/lib/constants";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import PaginationBar from "@/components/shared/PaginationBar";
import { useI18n } from "@/components/shared/I18nContext";

interface ServiceReqRow {
  _id: string;
  booking_type?: "home-service" | "health-package";
  uuid: string;
  trx_id: string;
  date: string;
  price: number;
  total_charge?: number;
  payable_price?: number;
  payment_method?: string;
  type?: string;
  status: number;
  message?: string;
  hospital_id?: { hospital_name?: string };
  booking_data?: {
    data?: {
      name?: string;
      number?: string;
      email?: string;
      gender?: string;
      age?: string | number;
      age_type?: string;
      shift?: string;
      time?: string;
      address?: string;
      hospital_name?: string;
      package_name?: string;
      message?: string;
      investigations?: Array<{ name: string; price: number }>;
    };
  };
}

const PAGE_SIZE = 10;

export default function HospitalHomeServiceRequestPage() {
  const { t } = useI18n();
  const [bookings, setBookings] = useState<ServiceReqRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [selected, setSelected] = useState<ServiceReqRow | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [updating, setUpdating] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    status: number;
    title: string;
    description: string;
  } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/hospitals/service-requests");
      const j = await r.json();
      if (!r.ok) {
        toast.error(j?.message?.error?.[0] || t("Failed to load home service requests."));
        return;
      }
      setBookings(j?.data?.bookings || []);
    } catch {
      toast.error(t("Network error while loading home service requests."));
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

  const updateStatus = async (uuid: string, status: number) => {
    setUpdating(true);
    try {
      const res = await fetch("/api/hospitals/service-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uuid, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Update failed."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Home service status updated!"));
      setConfirmAction(null);
      setSelected((prev) => (prev ? { ...prev, status } : null));
      load();
    } finally {
      setUpdating(false);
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
        b.booking_data?.data?.address,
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
            <h3 className="title">{t("Home Service & Package Requests")}</h3>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-10">
            <div className="hospital-filter-group" role="group" aria-label={t("Filter service requests")}>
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
              placeholder={t("Search patient, ID, address...")}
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
                <th>{t("Shift")}</th>
                <th>{t("Schedule Date")}</th>
                <th>{t("Status")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4">
                    <div className="alert alert-primary mb-0">{t("No Record Found!")}</div>
                  </td>
                </tr>
              ) : (
                pageItems.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  const isPkg = b.booking_type === "health-package";
                  return (
                    <tr key={b._id}>
                      <td>
                        <div className="fw-semibold">{b.booking_data?.data?.name || "N/A"}</div>
                        <small className="text-muted d-block">{b.trx_id}</small>
                        <span
                          className={`badge ${isPkg ? "bg-info text-dark" : "bg-light text-dark border"}`}
                          style={{ fontSize: "10px" }}
                        >
                          {isPkg ? t("Health Package") : t("Home Service")}
                        </span>
                      </td>
                      <td>{b.booking_data?.data?.number || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td className="text-capitalize">{b.booking_data?.data?.shift || "N/A"}</td>
                      <td>
                        {b.date} {b.booking_data?.data?.time ? `(${b.booking_data.data.time})` : ""}
                      </td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn--base btn-icon"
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
      </div>
      <PaginationBar page={safePage} totalPages={totalPages} onPageChange={setPage} />

      <AdminModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          selected
            ? `${
                selected.booking_type === "health-package"
                  ? t("Health Package Order Details")
                  : t("Home Service Details")
              } (${selected.trx_id})`
            : ""
        }
        size="lg"
      >
        {selected && (
          <div className="booking-request-details p-0 shadow-none bg-transparent">
            <div className="preview-list-wrapper mb-4">
              {[
                [
                  "las la-tag",
                  t("Booking Type"),
                  selected.booking_type === "health-package" ? t("Health Package") : t("Home Service"),
                ],
                [
                  "las la-hospital",
                  t("Hospital Name"),
                  selected.booking_data?.data?.hospital_name ||
                    selected.hospital_id?.hospital_name ||
                    "N/A",
                ],
                ["las la-user", t("Patient Name"), selected.booking_data?.data?.name || "N/A"],
                ["las la-envelope", t("Email"), selected.booking_data?.data?.email || "N/A"],
                ["las la-mobile", t("Mobile"), selected.booking_data?.data?.number || "N/A"],
                [
                  "las la-venus-mars",
                  t("Age / Gender"),
                  `${selected.booking_data?.data?.age || "N/A"} ${selected.booking_data?.data?.age_type || ""} / ${selected.booking_data?.data?.gender || "N/A"}`.trim(),
                ],
                ["las la-map-marker", t("Address"), selected.booking_data?.data?.address || "N/A"],
                ["las la-calendar", t("Schedule Date"), selected.date],
                [
                  "las la-clock",
                  t("Shift / Time"),
                  `${selected.booking_data?.data?.shift || ""} (${selected.booking_data?.data?.time || ""})`,
                ],
                [
                  "las la-vials",
                  selected.booking_type === "health-package" ? t("Health Package") : t("Services"),
                  (selected.booking_data?.data?.investigations || [])
                    .map((i) => `${i.name} (${Number(i.price || 0).toFixed(2)} ${curCode})`)
                    .join(", ") || selected.booking_data?.data?.package_name || "N/A",
                ],
                ["las la-comment", t("Patient Message"), selected.booking_data?.data?.message || selected.message || "-"],
                ["las la-credit-card", t("Payment Method"), `${selected.payment_method || "Cash on Visit"} (${selected.type || "cash"})`],
                ["las la-money-bill", t("Hospital Earning"), `${Number(selected.price || 0).toFixed(2)} ${curCode}`],
                ...(Number(selected.total_charge || 0) > 0
                  ? [["las la-percent", t("Platform Charge"), `${Number(selected.total_charge || 0).toFixed(2)} ${curCode}`]]
                  : []),
                [
                  "las la-money-bill-wave",
                  t("Total Paid / Payable"),
                  `${Number(selected.payable_price || selected.price || 0).toFixed(2)} ${curCode}`,
                ],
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
              <div className="d-flex gap-3">
                <button
                  type="button"
                  className="btn-accept btn text-white px-4 py-2 border-0 rounded"
                  disabled={updating}
                  onClick={() =>
                    setConfirmAction({
                      status: PaymentGatewayConst.STATUS_SUCCESS,
                      title: t("Complete Home Service?"),
                      description: t("Mark this home service request as completed and notify the patient?"),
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
                      title: t("Cancel Home Service?"),
                      description: t("Are you sure you want to cancel this home service request?"),
                    })
                  }
                >
                  {t("Cancel")}
                </button>
              </div>
            )}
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
