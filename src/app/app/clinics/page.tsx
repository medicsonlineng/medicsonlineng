"use client";
import React from "react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ClinicsAdminPage() {
  const { user } = useApp();
  const isSuperAdmin = Boolean(user?.roles?.includes("admin") || user?.roles?.includes("demo_admin"));

  const approveClinic = async (row: Record<string, unknown>, reload?: () => void) => {
    const res = await fetch("/api/backend/crud/clinics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "approve_clinic", id: row.id }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message || "Clinic approved and activated.");
      window.dispatchEvent(new Event("medics:notifications-updated"));
      reload?.();
    } else {
      toast.error(d.message || "Failed to approve clinic.");
    }
  };

  return (
    <KiviCrudModule
      resource="clinics"
      title="Clinics"
      subtitle="Manage clinics, contact info, specialties, slot intervals, and clear doctor commission splits."
      drawerWidth={680}
      advanceFilters={[
        { name: "vendor_id", label: "Clinic Admin", type: "select", optionsResource: "multivendors" },
        { name: "category_id", label: "Specialty", type: "select", optionsResource: "specializations", optionLabelKey: "name" },
        { name: "country_id", label: "Country", type: "select", optionsResource: "countries", optionLabelKey: "name" },
        { name: "state_id", label: "State", type: "select", optionsResource: "states", optionLabelKey: "name", dependsOn: "country_id", filterKey: "country_id" },
        { name: "city_id", label: "City", type: "select", optionsResource: "cities", optionLabelKey: "name", dependsOn: "state_id", filterKey: "state_id" },
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "name",
          label: "Clinic Name",
          render: (r) => {
            const imgSrc =
              typeof r.file_url === "string" && r.file_url.trim() && r.file_url.trim() !== "null"
                ? r.file_url.trim()
                : "/img/default.webp";
            return (
              <div className="d-flex align-items-center gap-2">
                <img
                  src={imgSrc}
                  alt={String(r.name || "Clinic")}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith("/img/default.webp")) {
                      img.src = "/img/default.webp";
                    }
                  }}
                  className="rounded border flex-shrink-0"
                  style={{ width: 38, height: 38, objectFit: "cover" }}
                />
                <div>
                  <strong className="d-block">{String(r.name)}</strong>
                  {Number(r.status) === 0 && (
                    <span className="badge bg-warning-subtle text-warning small mt-1">
                      Pending Approval
                    </span>
                  )}
                </div>
              </div>
            );
          },
        },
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
          label: "Doctor Split & Payout",
          render: (r) => {
            const mode = String(r.doctor_commission_mode || "per_doctor");
            const payer = String(r.doctor_payout_responsibility || "platform_escrow");
            const overrideLabel = String(r.override_commission_name || "").trim();
            return (
              <div className="d-flex flex-column gap-1">
                <span
                  className={`badge ${
                    mode === "hospital_override"
                      ? "bg-info-subtle text-info"
                      : mode === "salaried_zero"
                      ? "bg-success-subtle text-success"
                      : "bg-primary-subtle text-primary"
                  }`}
                >
                  {mode === "hospital_override"
                    ? `Clinic Split: ${overrideLabel || "Override Plan"}`
                    : mode === "salaried_zero"
                    ? "Salaried Staff (0%)"
                    : "Each Doctor's Own Plan"}
                </span>
                <small className="text-muted">
                  {mode === "salaried_zero"
                    ? "Clinic keeps 100% net pool"
                    : payer === "hospital_pays_doctor"
                    ? "Paid by: Hospital Admin"
                    : "Paid by: Super Admin"}
                </small>
              </div>
            );
          },
        },
        {
          key: "status",
          label: "Status",
          render: (r, helpers) => {
            const active = Number(r.status) === 1;
            if (active) {
              return <span className="badge bg-success-subtle text-success">Active</span>;
            }
            return (
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <span className="badge bg-warning-subtle text-warning">Pending Approval</span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    className="btn btn-sm btn-success py-0 px-2 fw-semibold"
                    onClick={() => approveClinic(r, helpers?.reload)}
                    title="Approve & publish clinic on storefront"
                  >
                    Approve
                  </button>
                )}
              </div>
            );
          },
        },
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
          label: "Step 1: How do doctors earn commission on bookings at this clinic?",
          type: "radio_cards",
          defaultValue: "per_doctor",
          col: "col-12",
          sectionTitle: "Doctor Earnings & Settlement Setup",
          sectionSubtitle:
            "Follow these steps to set how doctor fees are split at this clinic. Exclusive taxes and bed charges are always excluded before splitting.",
          onValueChange: (val, prev) =>
            String(val) === "hospital_override" ? prev : { ...prev, override_commission_id: "" },
          radioCards: [
            {
              value: "per_doctor",
              title: "Follow Each Doctor's Own Commission Rate",
              badge: "Default",
              icon: "ph ph-user-circle-gear",
              description:
                "Every doctor keeps the individual commission plan assigned to their Doctor profile (for example, 20%). The clinic keeps the rest of the net pool after platform fees.",
            },
            {
              value: "hospital_override",
              title: "Set One Clinic-Wide Doctor Split Rate (Overrides Doctor Profiles)",
              badge: "Uniform Clinic Split",
              icon: "ph ph-buildings",
              description:
                "Replaces individual doctor commission rates here with ONE clinic split plan you pick in Step 2 below (for example, 60% to Doctor / 40% to Clinic). Does NOT add on top of their profile rate.",
            },
            {
              value: "salaried_zero",
              title: "Salaried Staff (₦0 Commission Per Booking)",
              badge: "Fixed Monthly Salary",
              icon: "ph ph-wallet",
              description:
                "Doctors earn 0% per booking from checkout because the hospital pays them a monthly salary outside MedicsOnline. Your clinic keeps 100% of the net pool after platform fees.",
            },
          ],
        },
        {
          name: "override_commission_id",
          label: "Step 2: Choose the Clinic-Wide Doctor Split Rate",
          type: "select",
          optionsResource: "doctor-commissions",
          optionLabelKey: "title",
          col: "col-12",
          visibleWhen: (fs) => String(fs.doctor_commission_mode || "per_doctor") === "hospital_override",
          requiredWhen: (fs) => String(fs.doctor_commission_mode || "per_doctor") === "hospital_override",
          helpText: (fs, dyn) => {
            const picked = (dyn.override_commission_id || []).find(
              (o) => String(o.value) === String(fs.override_commission_id || "")
            );
            const raw = picked?.raw;
            if (!raw) {
              return "Select the commission plan that will replace every doctor's individual profile rate for appointments at this clinic.";
            }
            const cType = String(raw.commission_type || "percentage");
            const cVal = Number(raw.commission_value || 0);
            if (cType === "fixed") {
              return `Doctors earn ₦${cVal.toLocaleString("en-NG")} per consultation here (overriding their personal rate), and this clinic keeps the rest of the net pool.`;
            }
            const hospitalKeep = Math.max(0, 100 - cVal);
            return `Doctors earn ${cVal}% of the net pool here (overriding their personal rate), and this clinic keeps the remaining ${hospitalKeep}% (+ 100% of Bed Charges).`;
          },
        },
        {
          name: "doctor_payout_responsibility",
          label: (fs) =>
            String(fs.doctor_commission_mode || "per_doctor") === "hospital_override"
              ? "Step 3: Who transfers the doctor's booking share?"
              : "Step 2: Who transfers the doctor's booking share?",
          type: "radio_cards",
          defaultValue: "platform_escrow",
          col: "col-12",
          visibleWhen: (fs) => String(fs.doctor_commission_mode || "per_doctor") !== "salaried_zero",
          radioCards: [
            {
              value: "platform_escrow",
              title: "Super Admin (MedicsOnline) Pays Doctor & Clinic Separately",
              badge: "Recommended",
              icon: "ph ph-shield-check",
              description:
                "MedicsOnline collects checkout payment, deducts the platform fee, sends your clinic's share to you, and pays the doctor's share directly to the doctor (no double-payout risk).",
            },
            {
              value: "hospital_pays_doctor",
              title: "Hospital Admin Receives Combined Net Pool & Pays Doctors Directly",
              badge: "Clinic-Managed Payroll",
              icon: "ph ph-hand-coins",
              description:
                "MedicsOnline sends both your clinic share and the doctor's share combined into your clinic payout. Your Clinic Admin pays each doctor directly from Doctor Earnings.",
            },
          ],
        },
        {
          name: "_commission_preview_summary",
          label: "",
          type: "custom",
          col: "col-12",
          renderCustom: (fs, _setFs, dyn) => {
            const mode = String(fs.doctor_commission_mode || "per_doctor");
            const payer = String(fs.doctor_payout_responsibility || "platform_escrow");
            const picked = (dyn.override_commission_id || []).find(
              (o) => String(o.value) === String(fs.override_commission_id || "")
            );
            const cVal = Number(picked?.raw?.commission_value || 0);
            const cType = String(picked?.raw?.commission_type || "percentage");

            let headline = "Using each doctor's personal commission plan.";
            let breakdown = "Sample ₦10,000 consultation (assuming 10% platform fee = ₦1,000, leaving ₦9,000 net pool): If a doctor has a 20% plan, Doctor gets ₦1,800 and Clinic keeps ₦7,200.";

            if (mode === "salaried_zero") {
              headline = "Salaried doctors earn ₦0 commission from appointment checkouts.";
              breakdown = "Sample ₦10,000 consultation (assuming 10% platform fee = ₦1,000): Clinic keeps 100% of the remaining ₦9,000 net pool (+ 100% of any Bed Charges).";
            } else if (mode === "hospital_override") {
              if (!picked) {
                headline = "Select a Clinic-Wide Doctor Split Rate above to complete Step 2.";
                breakdown = "No individual doctor rates will be used here once saved — only the plan you choose above applies.";
              } else {
                headline = `All doctors here follow "${picked.label}" (profile rates are replaced).`;
                if (cType === "fixed") {
                  const clShare = Math.max(0, 9000 - cVal);
                  breakdown = `Sample ₦10,000 consultation (assuming 10% platform fee = ₦1,000, net pool = ₦9,000): Doctor gets ₦${cVal.toLocaleString("en-NG")} flat, Clinic keeps ₦${clShare.toLocaleString("en-NG")}.`;
                } else {
                  const docShare = Math.round((9000 * cVal) / 100);
                  const clShare = Math.max(0, 9000 - docShare);
                  breakdown = `Sample ₦10,000 consultation (assuming 10% platform fee = ₦1,000, net pool = ₦9,000): Doctor gets ${cVal}% (₦${docShare.toLocaleString("en-NG")}), Clinic keeps ${Math.max(0, 100 - cVal)}% (₦${clShare.toLocaleString("en-NG")}).`;
                }
              }
            }

            const payerLine =
              mode === "salaried_zero"
                ? "No per-booking payout needed for doctors."
                : payer === "hospital_pays_doctor"
                ? "Payout Flow: Super Admin settles combined net pool to Hospital Admin, who pays doctors directly."
                : "Payout Flow: Super Admin settles Clinic share and Doctor share separately.";

            return (
              <div className="p-3 rounded-3 border bg-body-tertiary">
                <div className="d-flex align-items-center gap-2 mb-1">
                  <i className="ph ph-check-square-offset text-primary fs-5" />
                  <span className="fw-bold small text-body">Summary of Your Clinic Commission Choice</span>
                </div>
                <div className="small fw-semibold text-primary mb-1">{headline}</div>
                <div className="small text-muted mb-1">{breakdown}</div>
                <div className="small text-muted fw-medium">{payerLine}</div>
              </div>
            );
          },
        },
        {
          name: "country",
          label: "Country",
          type: "select",
          optionsResource: "countries",
          defaultValue: 160,
          col: "col-md-4",
          sectionTitle: "Location, Clinic Image & Status",
        },
        { name: "state", label: "State", type: "select", optionsResource: "states", dependsOn: "country", filterKey: "country_id", col: "col-md-4" },
        { name: "city", label: "City", type: "select", optionsResource: "cities", dependsOn: "state", filterKey: "state_id", col: "col-md-4" },
        { name: "file_url", label: "Clinic Image", type: "file", col: "col-md-8" },
        {
          name: "address",
          label: "Address & Live Map Pin",
          type: "location_map",
          required: true,
          countryField: "country",
          stateField: "state",
          cityField: "city",
          pincodeField: "pincode",
          latField: "latitude",
          lngField: "longitude",
          mapHeight: 240,
          col: "col-12",
        },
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
