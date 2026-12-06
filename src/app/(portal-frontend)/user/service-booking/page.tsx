"use client";

import { useEffect, useState } from "react";
import { getBookingStatusInfo } from "@/lib/constants";
import AdminModal from "@/components/admin/AdminModal";
import PaginationBar from "@/components/shared/PaginationBar";
import { useI18n } from "@/components/shared/I18nContext";

interface ServiceBookingRow {
  _id: string;
  booking_type?: "home-service" | "health-package";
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
      email?: string;
      number?: string;
      age?: string | number;
      age_type?: string;
      gender?: string;
      address?: string;
      time?: string;
      shift?: string;
      hospital_name?: string;
      package_name?: string;
      package_title?: string;
      message?: string;
      investigations?: Array<{ name: string; price?: number }>;
    };
  };
}

const PAGE_SIZE = 10;

export default function UserServiceBookingPage() {
  const { t } = useI18n();
  const [bookings, setBookings] = useState<ServiceBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ServiceBookingRow | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/user/service-bookings?q=${encodeURIComponent(search)}`)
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

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h4 className="title mb-0">{t("Service & Package Booking History")}</h4>
          <input
            type="text"
            className="form--control"
            style={{ maxWidth: "350px" }}
            placeholder={t("Search Booking ID, hospital, or package...")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Booking ID")}</th>
                <th>{t("Hospital Name")}</th>
                <th>{t("Time")}</th>
                <th>{t("Shift")}</th>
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
                  <td colSpan={9} className="text-center py-4 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4">
                    <div className="alert alert-primary w-100 text-center mb-0">
                      {t("No Record Found!")}
                    </div>
                  </td>
                </tr>
              ) : (
                pageItems.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  const isPkg = b.booking_type === "health-package";
                  return (
                    <tr key={b._id}>
                      <td>
                        <div className="fw-semibold">{b.trx_id}</div>
                        <span
                          className={`badge ${isPkg ? "bg-info text-dark" : "bg-light text-dark border"}`}
                          style={{ fontSize: "10px" }}
                        >
                          {isPkg ? t("Health Package") : t("Home Service")}
                        </span>
                      </td>
                      <td>{b.hospital_id?.hospital_name || b.booking_data?.data?.hospital_name || "N/A"}</td>
                      <td>{b.booking_data?.data?.time || "N/A"}</td>
                      <td className="text-capitalize">{b.booking_data?.data?.shift || "N/A"}</td>
                      <td>{b.booking_data?.data?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td>{b.date}</td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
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

        <PaginationBar page={safePage} totalPages={totalPages} onPageChange={setPage} />
      </div>

      <AdminModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={
          selected
            ? `${
                selected.booking_type === "health-package"
                  ? t("Health Package Order Details")
                  : t("Home Service Details")
              } — ${selected.trx_id}`
            : ""
        }
        size="lg"
      >
        {selected && (
          <div className="preview-list-wrapper">
            {[
              [t("Booking Type"), selected.booking_type === "health-package" ? t("Health Package") : t("Home Service")],
              ...(selected.booking_data?.data?.package_name
                ? [[t("Health Package"), selected.booking_data.data.package_name]]
                : []),
              [t("Status"), getBookingStatusInfo(selected.status).value],
              [
                t("Hospital Name"),
                selected.hospital_id?.hospital_name ||
                  selected.booking_data?.data?.hospital_name ||
                  "N/A",
              ],
              [t("Patient Name"), selected.booking_data?.data?.name || "N/A"],
              [t("Email"), selected.booking_data?.data?.email || "N/A"],
              [t("Mobile"), selected.booking_data?.data?.number || "N/A"],
              [
                t("Age / Gender"),
                `${selected.booking_data?.data?.age || "N/A"} ${selected.booking_data?.data?.age_type || ""} / ${selected.booking_data?.data?.gender || "N/A"}`.trim(),
              ],
              [t("Address"), selected.booking_data?.data?.address || "N/A"],
              [t("Schedule Date"), selected.date],
              [
                t("Shift / Time"),
                `${selected.booking_data?.data?.shift || ""} (${selected.booking_data?.data?.time || ""})`,
              ],
              [
                t("Services / Package"),
                (selected.booking_data?.data?.investigations || [])
                  .map((i) =>
                    i.price != null ? `${i.name} (${Number(i.price).toFixed(2)} ${curCode})` : i.name
                  )
                  .join(", ") || "N/A",
              ],
              [t("Payment Method"), `${selected.payment_method || "Cash"}${selected.type ? ` (${selected.type})` : ""}`],
              [t("Base Price"), `${Number(selected.price || 0).toFixed(2)} ${curCode}`],
              ...(Number(selected.total_charge || 0) > 0
                ? [[t("Platform Charge"), `${Number(selected.total_charge || 0).toFixed(2)} ${curCode}`]]
                : []),
              [
                t("Total Payable"),
                `${Number(selected.payable_price || selected.price || 0).toFixed(2)} ${curCode}`,
              ],
              ...(selected.booking_data?.data?.message || selected.message
                ? [[t("Message"), selected.booking_data?.data?.message || selected.message || ""]]
                : []),
            ].map(([label, val]) => (
              <div key={label} className="preview-list-item d-flex justify-content-between py-2 border-bottom">
                <span className="fw-semibold">{label}</span>
                <span className="text-end">{val}</span>
              </div>
            ))}
          </div>
        )}
      </AdminModal>
    </div>
  );
}
