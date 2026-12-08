"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ClinicsAdminPage() {
  return (
    <KiviCrudModule
      resource="clinics"
      title="Clinics"
      subtitle="Manage clinics, contact info, specialties, slot intervals, and status."
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Clinic Name", render: (r) => <strong>{String(r.name)}</strong> },
        { key: "specialization_name", label: "Specialty", type: "badge" },
        { key: "vendor_name", label: "Clinic Admin" },
        {
          key: "location",
          label: "Location",
          render: (r) => {
            const loc = [r.city_name, r.state_name, r.country_name].filter(Boolean).join(", ");
            return <span className="small">{loc || String(r.address || "Nigeria")}</span>;
          },
        },
        { key: "contact_number", label: "Phone" },
        { key: "email", label: "Email" },
        { key: "address", label: "Address" },
        {
          key: "doctor_commission_mode",
          label: "Doctor Payout & Override",
          render: (r) => {
            const mode = String(r.doctor_commission_mode || "per_doctor");
            const payer = String(r.doctor_payout_responsibility || "platform_escrow");
            return (
              <div className="d-flex flex-column gap-1">
                <span className="badge bg-info-subtle text-info">
                  {mode === "hospital_override"
                    ? "Hospital Override Plan"
                    : mode === "salaried_zero"
                    ? "Salaried Doctors (0%)"
                    : "Per-Doctor Plan"}
                </span>
                <small className="text-muted">
                  {payer === "hospital_pays_doctor" ? "Payer: Hospital Admin" : "Payer: Super Admin"}
                </small>
              </div>
            );
          },
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Clinic Name", required: true, col: "col-md-6" },
        {
          name: "system_service_category",
          label: "Specialty",
          type: "select",
          optionsResource: "specializations",
          optionLabelKey: "name",
          required: true,
          col: "col-md-6",
        },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "contact_number", label: "Contact Number", required: true, col: "col-md-6" },
        { name: "time_slot", label: "Time Slot (Min)", type: "number", defaultValue: 15, col: "col-md-4" },
        { name: "pincode", label: "Postal Code", col: "col-md-4" },
        { name: "vendor_id", label: "Clinic Admin", type: "select", optionsResource: "multivendors", col: "col-md-4" },
        {
          name: "doctor_commission_mode",
          label: "Hospital Doctor Commission Override",
          type: "select",
          defaultValue: "per_doctor",
          options: [
            { value: "per_doctor", label: "Use Each Doctor's Commission Plan" },
            { value: "hospital_override", label: "Override Doctors With Hospital Plan" },
            { value: "salaried_zero", label: "Salaried Staff (0% Per-Booking Commission)" },
          ],
          col: "col-md-4",
        },
        {
          name: "override_commission_id",
          label: "Hospital Override Doctor Plan",
          type: "select",
          optionsResource: "doctor-commissions",
          optionLabelKey: "title",
          col: "col-md-4",
        },
        {
          name: "doctor_payout_responsibility",
          label: "Who Pays Assigned Doctor Commission",
          type: "select",
          defaultValue: "platform_escrow",
          options: [
            { value: "platform_escrow", label: "Super Admin (Platform Escrow)" },
            { value: "hospital_pays_doctor", label: "Hospital Admin Pays Doctor Directly" },
          ],
          col: "col-md-4",
        },
        { name: "country", label: "Country", type: "select", optionsResource: "countries", defaultValue: 160, col: "col-md-4" },
        { name: "state", label: "State", type: "select", optionsResource: "states", dependsOn: "country", filterKey: "country_id", col: "col-md-4" },
        { name: "city", label: "City", type: "select", optionsResource: "cities", dependsOn: "state", filterKey: "state_id", col: "col-md-4" },
        { name: "latitude", label: "Latitude", placeholder: "e.g. 6.4474", col: "col-md-4" },
        { name: "longitude", label: "Longitude", placeholder: "e.g. 3.4378", col: "col-md-4" },
        { name: "file_url", label: "Clinic Image", type: "file", col: "col-md-4" },
        { name: "address", label: "Address", type: "textarea", required: true },
        { name: "description", label: "Description", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        {
          label: "View Public Page",
          icon: "ph ph-arrow-square-out",
          href: (row) => `/clinic-details/${row.id}`,
        },
      ]}
    />
  );
}
