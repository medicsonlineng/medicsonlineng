"use client";

import { useEffect, useState } from "react";
import { getBookingStatusInfo } from "@/lib/constants";

interface DoctorBookingRow {
  _id: string;
  trx_id: string;
  date: string;
  payment_method: string;
  price: number;
  total_charge: number;
  payable_price: number;
  status: number;
  booking_data?: {
    data?: {
      name?: string;
      email?: string;
      visit_type?: string;
      number?: string;
    };
  };
  doctor_id?: { name?: string; specialty?: string };
  schedule_id?: { from_time?: string; to_time?: string };
}

export default function UserMyBookingsPage() {
  const [bookings, setBookings] = useState<DoctorBookingRow[]>([]);
  const [curCode, setCurCode] = useState("NGN");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<DoctorBookingRow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/user/bookings?q=${encodeURIComponent(search)}`)
        .then((r) => r.json())
        .then((j) => {
          setBookings(j?.data?.bookings || []);
          if (j?.data?.currency?.code) setCurCode(j.data.currency.code);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h4 className="title mb-0">Booking History</h4>
          <input
            type="text"
            className="form--control"
            style={{ maxWidth: "350px" }}
            placeholder="Ex: Booking Id / Payment Type"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Doctor Name</th>
                <th>Visit Type</th>
                <th>Patient Name</th>
                <th>Email</th>
                <th>Schedule</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4">
                    No bookings found.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  return (
                    <tr key={b._id}>
                      <td>{b.trx_id}</td>
                      <td>{b.doctor_id?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.visit_type || "New"}</td>
                      <td>{b.booking_data?.data?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td>
                        {b.date} ({b.schedule_id?.from_time}-{b.schedule_id?.to_time})
                      </td>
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
      </div>

      {selected && (
        <div className="table-wrapper mt-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Doctor Booking Details — {selected.trx_id}</h5>
            <button
              type="button"
              className="btn btn--info btn-sm text-white"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
          </div>
          <div className="row g-3">
            <div className="col-md-6"><strong>Doctor:</strong> {selected.doctor_id?.name} ({selected.doctor_id?.specialty})</div>
            <div className="col-md-6"><strong>Patient:</strong> {selected.booking_data?.data?.name}</div>
            <div className="col-md-6"><strong>Payment Method:</strong> {selected.payment_method}</div>
            <div className="col-md-6"><strong>Schedule:</strong> {selected.date} ({selected.schedule_id?.from_time} - {selected.schedule_id?.to_time})</div>
            <div className="col-md-4"><strong>Doctor Fee:</strong> {Number(selected.price).toFixed(2)} {curCode}</div>
            <div className="col-md-4"><strong>Platform Charge:</strong> {Number(selected.total_charge).toFixed(2)} {curCode}</div>
            <div className="col-md-4"><strong>Total Payable:</strong> {Number(selected.payable_price).toFixed(2)} {curCode}</div>
          </div>
        </div>
      )}
    </div>
  );
}
