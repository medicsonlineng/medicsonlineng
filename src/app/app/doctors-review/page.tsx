"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";

export default function DoctorReviewsPage() {
  return (
    <KiviCrudModule
      resource="reviews"
      title="Doctor Reviews"
      subtitle="Moderate patient ratings and feedback."
      canCreate={false}
      canEdit={false}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "doctor_name",
          label: "Doctor",
          render: (r) => (
            <UserCell
              name={String(r.doctor_name || `Doctor #${r.doctor_id}`)}
              email={String(r.doctor_email || "")}
              image={String(r.doctor_image || "")}
              size={36}
            />
          ),
        },
        {
          key: "patient_name",
          label: "Patient",
          render: (r) => (
            <UserCell
              name={String(r.patient_name || `Patient #${r.user_id}`)}
              email={String(r.patient_email || "")}
              image={String(r.patient_image || "")}
              size={36}
            />
          ),
        },
        { key: "service_name", label: "Service" },
        { key: "rating", label: "Rating", render: (r) => <span className="text-warning fw-bold">★ {String(r.rating || 5)}</span> },
        { key: "title", label: "Title" },
        { key: "review_msg", label: "Review" },
      ]}
      fields={[]}
    />
  );
}
