"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getBookingStatusInfo, PaymentGatewayConst } from "@/lib/constants";

interface ServiceReqRow {
  _id: string;
  uuid: string;
  trx_id: string;
  date: string;
  price: number;
  status: number;
  booking_data?: {
    data?: {
      name?: string;
      number?: string;
      email?: string;
      shift?: string;
      time?: string;
      address?: string;
      investigations?: Array<{ name: string; price: number }>;
    };
  };
}

export default function HospitalHomeServiceRequestPage() {
  const [bookings, setBookings] = useState<ServiceReqRow[]>([]);
  const [curCode, setCurCode] = useState("NGN");
  const [selected, setSelected] = useState<ServiceReqRow | null>(null);

  const load = () => {
    fetch("/api/hospitals/service-requests")
      .then((r) => r.json())
      .then((j) => setBookings(j?.data?.bookings || []));
  };

  useEffect(() => {
    load();
    fetch("/api/global?type=currency")
      .then((r) => r.json())
      .then((j) => j?.data?.currency?.code && setCurCode(j.data.currency.code));
  }, []);

  const updateStatus = async (uuid: string, status: number) => {
    const res = await fetch("/api/hospitals/service-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uuid, status }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || "Update failed.");
      return;
    }
    toast.success("Home service status updated!");
    setSelected((prev) => (prev ? { ...prev, status } : null));
    load();
  };

  return (
    <div className="mt-10">
      <div className="table-wrapper">
        <h4 className="title mb-3">Home Service Requests</h4>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Patient Name</th>
                <th>Mobile</th>
                <th>Email</th>
                <th>Shift</th>
                <th>Schedule Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4">No home service requests yet.</td>
                </tr>
              ) : (
                bookings.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  return (
                    <tr key={b._id}>
                      <td>{b.booking_data?.data?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.number || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td className="text-capitalize">{b.booking_data?.data?.shift || "N/A"}</td>
                      <td>{b.date} ({b.booking_data?.data?.time || ""})</td>
                      <td><span className={badge.class}>{badge.value}</span></td>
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
      </div>

      {selected && (
        <div className="booking-request-details mt-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Home Service Details ({selected.trx_id})</h5>
            <button type="button" className="btn btn--info btn-sm text-white" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <div className="preview-list-wrapper mb-4">
            {[
              ["Patient Name", selected.booking_data?.data?.name || "N/A"],
              ["Email", selected.booking_data?.data?.email || "N/A"],
              ["Mobile", selected.booking_data?.data?.number || "N/A"],
              ["Address", selected.booking_data?.data?.address || "N/A"],
              ["Shift / Time", `${selected.booking_data?.data?.shift || ""} (${selected.booking_data?.data?.time || ""})`],
              ["Services", (selected.booking_data?.data?.investigations || []).map((i) => i.name).join(", ")],
              ["Total Price", `${Number(selected.price).toFixed(2)} ${curCode}`],
              ["Status", getBookingStatusInfo(selected.status).value],
            ].map(([k, v]) => (
              <div key={k} className="preview-list-item d-flex justify-content-between py-2 border-bottom">
                <span className="fw-semibold">{k}</span>
                <span>{v}</span>
              </div>
            ))}
          </div>
          {selected.status === PaymentGatewayConst.STATUS_PENDING && (
            <div className="d-flex gap-3">
              <button
                type="button"
                className="btn-accept btn text-white px-4 py-2 border-0 rounded"
                onClick={() => updateStatus(selected.uuid, PaymentGatewayConst.STATUS_SUCCESS)}
              >
                Complete
              </button>
              <button
                type="button"
                className="btn-cancel btn text-white px-4 py-2 border-0 rounded"
                onClick={() => updateStatus(selected.uuid, PaymentGatewayConst.STATUS_REJECTED)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
