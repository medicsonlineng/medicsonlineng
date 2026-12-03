"use client";

import { useEffect, useState } from "react";
import { getBookingStatusInfo } from "@/lib/constants";

interface ServiceBookingRow {
  _id: string;
  trx_id: string;
  date: string;
  price: number;
  status: number;
  hospital_id?: { hospital_name?: string };
  booking_data?: {
    data?: {
      name?: string;
      email?: string;
      time?: string;
      shift?: string;
    };
  };
}

export default function UserServiceBookingPage() {
  const [bookings, setBookings] = useState<ServiceBookingRow[]>([]);

  useEffect(() => {
    fetch("/api/user/service-bookings")
      .then((r) => r.json())
      .then((j) => setBookings(j?.data?.bookings || []));
  }, []);

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <h4 className="title mb-3">Home Service Booking History</h4>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Hospital Name</th>
                <th>Time</th>
                <th>Shift</th>
                <th>Patient Name</th>
                <th>Email</th>
                <th>Schedule</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4">
                    No home service bookings found.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  return (
                    <tr key={b._id}>
                      <td>{b.trx_id}</td>
                      <td>{b.hospital_id?.hospital_name || "N/A"}</td>
                      <td>{b.booking_data?.data?.time || "N/A"}</td>
                      <td className="text-capitalize">{b.booking_data?.data?.shift || "N/A"}</td>
                      <td>{b.booking_data?.data?.name || "N/A"}</td>
                      <td>{b.booking_data?.data?.email || "N/A"}</td>
                      <td>{b.date}</td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
