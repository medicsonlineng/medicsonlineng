"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface AdminReviewRow {
  _id: string;
  rating: number;
  comment?: string;
  recommend?: boolean;
  status: boolean;
  createdAt: string;
  doctor_id?: { name?: string; slug?: string; specialty?: string };
  hospital_id?: { hospital_name?: string };
  user_id?: { firstname?: string; lastname?: string; email?: string };
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminReviewRow | null>(null);

  const load = () => {
    setLoading(true);
    fetch("/api/admin/reviews")
      .then((r) => r.json())
      .then((j) => setReviews(j?.data?.reviews || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = async (r: AdminReviewRow) => {
    const res = await fetch("/api/admin/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", id: r._id }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(json?.message?.success?.[0] || "Review visibility updated.");
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/admin/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", id: deleteTarget._id }),
    });
    if (res.ok) {
      toast.success("Review deleted and doctor rating recomputed.");
      setDeleteTarget(null);
      load();
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = q
    ? reviews.filter((r) =>
        [
          r.doctor_id?.name,
          r.hospital_id?.hospital_name,
          r.user_id?.firstname,
          r.user_id?.lastname,
          r.user_id?.email,
          r.comment,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
    : reviews;

  return (
    <div className="table-area">
      <div className="table-wrapper">
        <div className="table-header">
          <h5 className="title">Doctor Reviews & Ratings Moderation</h5>
          <div className="table-btn-area">
            <input
              type="text"
              className="form--control"
              style={{ minWidth: 260 }}
              placeholder="Search doctor, hospital, patient..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Hospital</th>
                <th>Rating</th>
                <th>Comment</th>
                <th>Published</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    Loading...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    No doctor reviews found.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <div className="fw-semibold">
                        {r.user_id
                          ? `${r.user_id.firstname || ""} ${r.user_id.lastname || ""}`.trim()
                          : "Patient"}
                      </div>
                      {r.user_id?.email && <small className="text-muted">{r.user_id.email}</small>}
                    </td>
                    <td>{r.doctor_id?.name || "N/A"}</td>
                    <td>{r.hospital_id?.hospital_name || "N/A"}</td>
                    <td>
                      <span className="text-warning fw-bold">
                        {"★".repeat(r.rating)}
                        {"☆".repeat(Math.max(0, 5 - r.rating))}
                      </span>
                    </td>
                    <td style={{ maxWidth: 320, whiteSpace: "normal" }}>
                      {r.comment || <span className="text-muted">—</span>}
                    </td>
                    <td>
                      <SlidingSwitch checked={r.status} onChange={() => toggleStatus(r)} />
                    </td>
                    <td>{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ""}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--danger btn-sm"
                        onClick={() => setDeleteTarget(r)}
                      >
                        <i className="las la-trash" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Doctor Review"
        description="Delete this patient review? The doctor's average rating will be recalculated automatically."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}
