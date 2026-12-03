"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getBookingStatusInfo, PaymentGatewayConst } from "@/lib/constants";

interface BookingLog {
  _id: string;
  trx_id: string;
  date: string;
  price: number;
  total_charge: number;
  payable_price: number;
  payment_method: string;
  status: number;
  doctor_id?: { name?: string; specialty?: string };
  user_id?: { firstname?: string; lastname?: string; email?: string };
  booking_data?: { data?: { name?: string; email?: string; number?: string } };
}

function AdminBookingLogInner() {
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  const trxParam = searchParams.get("trx");
  const initialTab =
    statusParam === "pending" || statusParam === "complete" || statusParam === "canceled"
      ? statusParam
      : "all";
  const [tab, setTab] = useState<"all" | "pending" | "complete" | "canceled">(initialTab);
  const [logs, setLogs] = useState<BookingLog[]>([]);
  const [selected, setSelected] = useState<BookingLog | null>(null);
  const [curSymbol, setCurSymbol] = useState("₦");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = (t = tab) => {
    const qs = t === "all" ? "" : `?status=${t}`;
    fetch(`/api/admin/booking-logs${qs}`)
      .then((r) => r.json())
      .then((j) => {
        const list: BookingLog[] = j?.data?.logs || [];
        setLogs(list);
        if (j?.data?.currency?.symbol) setCurSymbol(j.data.currency.symbol);
        if (trxParam) {
          const hit = list.find((item) => item.trx_id === trxParam);
          if (hit) setSelected(hit);
        }
      });
  };

  useEffect(() => {
    load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const updateStatus = async (trxId: string, status: number) => {
    const res = await fetch("/api/admin/booking-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trx_id: trxId, status }),
    });
    if (res.ok) {
      toast.success("Booking status updated & patient notified!");
      setSelected((prev) => (prev ? { ...prev, status } : null));
      load(tab);
    } else toast.error("Failed to update status.");
  };

  return (
    <div>
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h5 className="title mb-0">Doctor Booking Logs</h5>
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

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Doctor</th>
                <th>Patient</th>
                <th>Date</th>
                <th>Payable</th>
                <th>Method</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-4">No booking logs found.</td></tr>
              ) : (
                logs.map((l) => {
                  const badge = getBookingStatusInfo(l.status);
                  return (
                    <tr key={l._id}>
                      <td>{l.trx_id}</td>
                      <td>{l.doctor_id?.name || "N/A"}</td>
                      <td>{l.booking_data?.data?.name || l.user_id?.firstname || "N/A"}</td>
                      <td>{l.date}</td>
                      <td>{curSymbol}{Number(l.payable_price).toFixed(2)}</td>
                      <td className="text-capitalize">{l.payment_method}</td>
                      <td><span className={badge.class}>{badge.value}</span></td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn--base"
                          onClick={() => setSelected(l)}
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
      </div>

      {selected && (
        <div className="booking-details-log mt-4 p-4 bg-white rounded">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Booking Details — {selected.trx_id}</h5>
            <button type="button" className="btn btn-sm btn--secondary" onClick={() => setSelected(null)}>Close</button>
          </div>
          <div className="row g-3">
            <div className="col-md-4 transaction-area p-3 rounded">
              <h6>Patient Information</h6>
              <p className="mb-1 small">Name: {selected.booking_data?.data?.name}</p>
              <p className="mb-1 small">Email: {selected.booking_data?.data?.email}</p>
              <p className="mb-0 small">Mobile: {selected.booking_data?.data?.number}</p>
            </div>
            <div className="col-md-4 transaction-area p-3 rounded">
              <h6>Doctor & Schedule</h6>
              <p className="mb-1 small">Doctor: {selected.doctor_id?.name}</p>
              <p className="mb-1 small">Date: {selected.date}</p>
              <p className="mb-0 small">Method: {selected.payment_method}</p>
            </div>
            <div className="col-md-4 transaction-area p-3 rounded">
              <h6>Payment Breakdown</h6>
              <p className="mb-1 small">Doctor Fee: {curSymbol}{Number(selected.price).toFixed(2)}</p>
              <p className="mb-1 small">Charge: {curSymbol}{Number(selected.total_charge).toFixed(2)}</p>
              <p className="mb-0 small fw-bold">Total Payable: {curSymbol}{Number(selected.payable_price).toFixed(2)}</p>
            </div>
          </div>
          <div className="mt-3 d-flex gap-2">
            <button type="button" className="btn btn-sm btn--success" onClick={() => updateStatus(selected.trx_id, PaymentGatewayConst.STATUS_SUCCESS)}>
              Mark Complete
            </button>
            <button type="button" className="btn btn-sm btn--warning" onClick={() => updateStatus(selected.trx_id, PaymentGatewayConst.STATUS_PENDING)}>
              Mark Pending
            </button>
            <button type="button" className="btn btn-sm btn--danger" onClick={() => updateStatus(selected.trx_id, PaymentGatewayConst.STATUS_REJECTED)}>
              Mark Canceled
            </button>
          </div>
        </div>
      )}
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
