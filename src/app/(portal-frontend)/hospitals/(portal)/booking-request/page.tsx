"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getBookingStatusInfo, GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface BookingReqRow {
  _id: string;
  uuid: string;
  trx_id: string;
  date: string;
  price: number;
  payment_method: string;
  type: string;
  status: number;
  doctor_id?: { name?: string };
  booking_data?: {
    data?: { name?: string; number?: string; email?: string; visit_type?: string };
  };
}

export default function HospitalBookingRequestPage() {
  const [bookings, setBookings] = useState<BookingReqRow[]>([]);
  const [curCode, setCurCode] = useState("NGN");
  const [selected, setSelected] = useState<BookingReqRow | null>(null);
  const [onlineCancelOpen, setOnlineCancelOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  const load = () => {
    fetch("/api/hospitals/booking-requests")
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
    setUpdating(true);
    try {
      const res = await fetch("/api/hospitals/booking-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uuid, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Update failed.");
        return;
      }
      toast.success("Booking status updated!");
      setOnlineCancelOpen(false);
      setSelected((prev) => (prev ? { ...prev, status } : null));
      load();
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="mt-10">
      <div className="table-wrapper">
        <h4 className="title mb-3">Doctor Booking Requests</h4>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Patient Name</th>
                <th>Mobile</th>
                <th>Email</th>
                <th>Visit Type</th>
                <th>Schedule Date</th>
                <th>Payment Type</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4">No booking requests yet.</td>
                </tr>
              ) : (
                bookings.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  return (
                    <tr key={b._id}>
                      <td>{b.booking_data?.data?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.number || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td>{b.booking_data?.data?.visit_type || "New"}</td>
                      <td>{b.date}</td>
                      <td className="text-capitalize">{b.payment_method}</td>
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
            <h5 className="mb-0">Booking Request Details ({selected.trx_id})</h5>
            <button type="button" className="btn btn--info btn-sm text-white" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <div className="preview-list-wrapper mb-4">
            {[
              ["Patient Name", selected.booking_data?.data?.name || "N/A"],
              ["Email", selected.booking_data?.data?.email || "N/A"],
              ["Mobile", selected.booking_data?.data?.number || "N/A"],
              ["Visit Type", selected.booking_data?.data?.visit_type || "New"],
              ["Doctor Name", selected.doctor_id?.name || "N/A"],
              ["Doctor Fees", `${Number(selected.price).toFixed(2)} ${curCode}`],
              ["Payment Method", selected.payment_method],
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
                disabled={updating}
                onClick={() => updateStatus(selected.uuid, PaymentGatewayConst.STATUS_SUCCESS)}
              >
                Complete
              </button>
              <button
                type="button"
                className="btn-cancel btn text-white px-4 py-2 border-0 rounded"
                disabled={updating}
                onClick={() => {
                  if (selected.type === GlobalConst.ONLINE_PAYMENT) {
                    setOnlineCancelOpen(true);
                  } else {
                    updateStatus(selected.uuid, PaymentGatewayConst.STATUS_REJECTED);
                  }
                }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={onlineCancelOpen}
        onOpenChange={setOnlineCancelOpen}
        title="Cancel Online Paid Booking?"
        description="If you cancel this online booking request, you must return the total amount along with charges to the patient."
        confirmLabel="Confirm Cancel"
        loading={updating}
        onConfirm={() => {
          if (selected) {
            return updateStatus(selected.uuid, PaymentGatewayConst.STATUS_REJECTED);
          }
        }}
      />
    </div>
  );
}
