"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

interface CommissionRule {
  id: number;
  title: string;
  type: string;
  commission_type: string;
  commission_value: number;
  status: number;
}

export function CommissionsWorkspace() {
  const [basis, setBasis] = useState<"net_after_admin" | "gross_service">("net_after_admin");
  const [gatewayProtect, setGatewayProtect] = useState(true);
  const [pharmaMinAdmin, setPharmaMinAdmin] = useState("10");
  const [multiVendorOn, setMultiVendorOn] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [rulesVersion, setRulesVersion] = useState(0);

  // Simulator controls
  const [simFee, setSimFee] = useState(20000);
  const [simBed, setSimBed] = useState(5000);
  const [simChannel, setSimChannel] = useState<"online" | "cash">("online");
  const [simAdminPct, setSimAdminPct] = useState(10);
  const [simDocPct, setSimDocPct] = useState(60);

  const loadConfig = useCallback(async () => {
    try {
      const [settingsRes, commRes] = await Promise.all([
        fetch("/api/backend/settings", { credentials: "include" }),
        fetch("/api/backend/crud/commissions?limit=100", { credentials: "include" }),
      ]);
      const sd = await settingsRes.json();
      if (sd.status && sd.settings) {
        setBasis(sd.settings.doctor_commission_basis === "gross_service" ? "gross_service" : "net_after_admin");
        setGatewayProtect(sd.settings.gateway_fee_protection !== "0");
        setPharmaMinAdmin(String(sd.settings.pharma_min_admin_percent ?? "10"));
        setMultiVendorOn(String(sd.settings.is_enable_multi_vendor ?? "1") !== "0");
      }
      const cd = await commRes.json();
      if (cd.status && Array.isArray(cd.data)) {
        const activeAdmin = (cd.data as CommissionRule[]).find(
          (c) => c.type === "admin_fees" && Number(c.status) === 1 && c.commission_type === "percentage"
        );
        if (activeAdmin) {
          setSimAdminPct(Number(activeAdmin.commission_value || 10));
        }
      }
    } catch {
      // ignore load warnings
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig, rulesVersion]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res = await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          settings: {
            doctor_commission_basis: basis,
            gateway_fee_protection: gatewayProtect ? "1" : "0",
            pharma_min_admin_percent: String(Math.min(90, Math.max(0, Number(pharmaMinAdmin || 0)))),
          },
        }),
      });
      const d = await res.json();
      if (d.status) toast.success("Profit-safe commission policy saved.");
      else toast.error(d.message || "Failed to save policy.");
    } catch {
      toast.error("Failed to save commission policy.");
    } finally {
      setSavingPolicy(false);
    }
  };

  const applyLossProofPreset = async () => {
    const confirm = await Swal.fire({
      title: "Apply MedicsOnline Loss-Proof Defaults?",
      html: `<div class="text-start small">
        <p class="mb-2">This configures percentage-based platform protection so Super Admin never loses to payment gateway fees:</p>
        <ul class="mb-0 ps-3">
          <li>Sets <strong>Admin Platform Fee</strong> rule to <strong>10% (Percentage)</strong></li>
          <li>Ensures a <strong>Hospital Doctor Share (60%)</strong> option exists</li>
          <li>Sets Doctor Basis = <strong>Net After Platform Fee</strong></li>
          <li>Enables <strong>Online Gateway Floor Protection</strong></li>
        </ul>
      </div>`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      confirmButtonText: "Apply Safe Defaults",
    });
    if (!confirm.isConfirmed) return;

    setApplyingPreset(true);
    try {
      const listRes = await fetch("/api/backend/crud/commissions?limit=100", { credentials: "include" });
      const listData = await listRes.json();
      const existing: CommissionRule[] = Array.isArray(listData.data) ? listData.data : [];

      const adminRule = existing.find((r) => r.type === "admin_fees");
      if (adminRule) {
        await fetch("/api/backend/crud/commissions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            id: adminRule.id,
            title: "MedicsOnline Platform Fee (10%)",
            type: "admin_fees",
            commission_type: "percentage",
            commission_value: 10,
            status: 1,
          }),
        });
      } else {
        await fetch("/api/backend/crud/commissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            title: "MedicsOnline Platform Fee (10%)",
            type: "admin_fees",
            commission_type: "percentage",
            commission_value: 10,
            status: 1,
          }),
        });
      }

      const hasSixty = existing.some(
        (r) => r.type === "doctor_commission" && r.commission_type === "percentage" && Number(r.commission_value) >= 50
      );
      if (!hasSixty) {
        await fetch("/api/backend/crud/commissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            title: "Hospital Specialist Split (60%)",
            type: "doctor_commission",
            commission_type: "percentage",
            commission_value: 60,
            status: 1,
          }),
        });
      }

      await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          settings: {
            doctor_commission_basis: "net_after_admin",
            gateway_fee_protection: "1",
            pharma_min_admin_percent: "10",
          },
        }),
      });

      setBasis("net_after_admin");
      setGatewayProtect(true);
      setPharmaMinAdmin("10");
      setSimAdminPct(10);
      setRulesVersion((v) => v + 1);
      toast.success("Loss-proof defaults applied successfully!");
    } catch {
      toast.error("Failed to apply defaults.");
    } finally {
      setApplyingPreset(false);
    }
  };

  // Live Waterfall Preview Math (mirrors computeSafeCommissionSplit)
  const cleanFee = Math.max(0, Number(simFee || 0));
  const cleanBed = Math.max(0, Number(simBed || 0));
  const rawAdmin = Math.round(((cleanFee * Math.max(0, simAdminPct)) / 100) * 100) / 100;
  const estGatewayFee =
    simChannel === "online" && cleanFee > 0
      ? Math.min(cleanFee, Math.min(2500, Math.round((cleanFee * 0.015 + 100) * 100) / 100))
      : 0;
  const adminFee = Math.min(
    cleanFee,
    gatewayProtect && simChannel === "online" ? Math.max(rawAdmin, estGatewayFee) : rawAdmin
  );
  const netPool = Math.max(0, cleanFee - adminFee);
  const docBase = basis === "gross_service" ? cleanFee : netPool;
  const doctorShare = Math.min(netPool, Math.round(((docBase * Math.max(0, simDocPct)) / 100) * 100) / 100);
  const hospitalServiceShare = Math.max(0, netPool - doctorShare);
  const hospitalTotalShare = hospitalServiceShare + cleanBed;
  const adminNetAfterGateway = adminFee - estGatewayFee;

  const fmt = (n: number) =>
    `₦${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="d-flex flex-column gap-4">
      {/* Top Row: Protection Policy & Waterfall Simulator */}
      <div className="row g-4">
        <div className="col-lg-6">
          <form onSubmit={handleSavePolicy} className="card border-0 shadow-sm h-100">
            <div className="card-header bg-transparent border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2 py-3">
              <div>
                <h5 className="fw-bold mb-0">
                  <i className="ph ph-shield-check text-primary me-2" />
                  MedicsOnline Profit-Protection Rules
                </h5>
                <small className="text-muted">Waterfall protection ensures Super Admin never runs a deficit</small>
              </div>
              <button
                type="button"
                disabled={applyingPreset}
                onClick={applyLossProofPreset}
                className="btn btn-sm btn-primary-subtle"
              >
                <i className="ph ph-sparkle me-1" />
                {applyingPreset ? "Applying..." : "Apply 10% Safe Default"}
              </button>
            </div>
            <div className="card-body d-flex flex-column gap-3">
              <div>
                <label className="form-label small fw-semibold">Doctor Commission Calculation Basis</label>
                <select
                  className="form-select"
                  value={basis}
                  onChange={(e) => setBasis(e.target.value === "gross_service" ? "gross_service" : "net_after_admin")}
                >
                  <option value="net_after_admin">
                    Net After Platform Fee (Recommended — Super Admin Cut Deducted First)
                  </option>
                  <option value="gross_service">
                    Gross Service Revenue (Classic PHP, Capped Below Net Pool)
                  </option>
                </select>
                <small className="text-muted d-block mt-1">
                  With <strong>Net After Platform Fee</strong>, a 10% Platform Fee + 60% Doctor Split + Hospital Remainder always sums strictly to 100%.
                </small>
              </div>

              <div className="p-3 rounded bg-body-tertiary border">
                <div className="form-check form-switch">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="gateway-protect-switch"
                    checked={gatewayProtect}
                    onChange={(e) => setGatewayProtect(e.target.checked)}
                  />
                  <label className="form-check-label fw-semibold small" htmlFor="gateway-protect-switch">
                    Enforce Online Gateway Fee Floor Guard
                  </label>
                </div>
                <small className="text-muted d-block mt-1">
                  On digital payments (Paystack / Flutterwave / Card), guarantees Super Admin&apos;s retained fee never drops below payment processor costs (1.5% + ₦100 capped at ₦2,500).
                </small>
              </div>

              <div>
                <label className="form-label small fw-semibold">Minimum Admin Margin on Pharmacy Net Profit (%)</label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  className="form-control"
                  value={pharmaMinAdmin}
                  onChange={(e) => setPharmaMinAdmin(e.target.value)}
                />
                <small className="text-muted">Caps Pharmacist commission so Admin retains at least this % of medicine net profit.</small>
              </div>

              <div className="mt-auto pt-2 d-flex justify-content-between align-items-center">
                <span className={`badge ${multiVendorOn ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning"}`}>
                  Multi-Vendor Hospitals: {multiVendorOn ? "Active" : "Disabled"}
                </span>
                <button type="submit" disabled={savingPolicy} className="btn btn-primary btn-sm px-4">
                  {savingPolicy ? "Saving..." : "Save Policy"}
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Live Waterfall Simulator */}
        <div className="col-lg-6">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-header bg-transparent border-bottom py-3 d-flex align-items-center justify-content-between">
              <div>
                <h5 className="fw-bold mb-0">
                  <i className="ph ph-calculator text-primary me-2" />
                  Live Payout & Margin Simulator
                </h5>
                <small className="text-muted">Preview every Naira before onboarding hospitals & doctors</small>
              </div>
              <span className={`badge ${adminNetAfterGateway >= 0 ? "bg-success-subtle text-success" : "bg-danger-subtle text-danger"}`}>
                {adminNetAfterGateway >= 0 ? "ZERO LOSS VERIFIED" : "DEFICIT ALERT"}
              </span>
            </div>
            <div className="card-body">
              <div className="row g-2 mb-3">
                <div className="col-6 col-md-4">
                  <label className="form-label small text-muted mb-1">Consult Fee (₦)</label>
                  <input type="number" className="form-control form-control-sm" value={simFee} onChange={(e) => setSimFee(Number(e.target.value))} />
                </div>
                <div className="col-6 col-md-4">
                  <label className="form-label small text-muted mb-1">Bed Charges (₦)</label>
                  <input type="number" className="form-control form-control-sm" value={simBed} onChange={(e) => setSimBed(Number(e.target.value))} />
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label small text-muted mb-1">Channel</label>
                  <select className="form-select form-select-sm" value={simChannel} onChange={(e) => setSimChannel(e.target.value as "online" | "cash")}>
                    <option value="online">Online Card</option>
                    <option value="cash">Cash / Clinic</option>
                  </select>
                </div>
                <div className="col-6">
                  <label className="form-label small text-muted mb-1">Platform Admin Fee (%)</label>
                  <input type="number" min={0} max={90} className="form-control form-control-sm" value={simAdminPct} onChange={(e) => setSimAdminPct(Number(e.target.value))} />
                </div>
                <div className="col-6">
                  <label className="form-label small text-muted mb-1">Doctor Commission (% or 0 Salaried)</label>
                  <input type="number" min={0} max={100} className="form-control form-control-sm" value={simDocPct} onChange={(e) => setSimDocPct(Number(e.target.value))} />
                </div>
              </div>

              <div className="row g-2">
                <div className="col-md-4">
                  <div className="p-3 rounded border bg-primary-subtle bg-opacity-25 h-100">
                    <div className="small text-muted fw-semibold">Super Admin (Gross / Net)</div>
                    <div className="fs-6 fw-bold text-primary">{fmt(adminFee)}</div>
                    <small className="text-muted d-block">
                      Gateway: {fmt(estGatewayFee)}
                      <br />
                      <strong className="text-success">Net Profit: {fmt(adminNetAfterGateway)}</strong>
                    </small>
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="p-3 rounded border bg-info-subtle bg-opacity-25 h-100">
                    <div className="small text-muted fw-semibold">Doctor Payout</div>
                    <div className="fs-6 fw-bold text-info">{fmt(doctorShare)}</div>
                    <small className="text-muted">
                      {simDocPct === 0 ? "Salaried In-House Doctor" : `${simDocPct}% of ${basis === "gross_service" ? "gross" : "net pool"}`}
                    </small>
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="p-3 rounded border bg-success-subtle bg-opacity-25 h-100">
                    <div className="small text-muted fw-semibold">Hospital (Vendor) Total</div>
                    <div className="fs-6 fw-bold text-success">{fmt(hospitalTotalShare)}</div>
                    <small className="text-muted">
                      Consult: {fmt(hospitalServiceShare)}
                      {cleanBed > 0 ? ` + Bed: ${fmt(cleanBed)}` : ""}
                    </small>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hospital Admin Override & Payer Responsibility Reference */}
      <div className="alert alert-info border-0 shadow-sm mb-0">
        <div className="d-flex align-items-start gap-2">
          <i className="ph ph-buildings fs-5 mt-1" />
          <div className="small">
            <strong>How Hospital Admin Overrides &amp; Doctor Payout Responsibility Work:</strong>
            <div className="mt-1">
              In <strong>Clinics</strong> (`/app/clinics`), each hospital follows a guided 3-step setup:
              <strong> (Step 1) How Doctors Earn Commission</strong> — choose <em>Follow Each Doctor&apos;s Own Commission Rate</em>,{" "}
              <em>Set One Clinic-Wide Doctor Split Rate</em> (reveals Step 2 to pick the exact clinic split overriding individual doctor rates), or{" "}
              <em>Salaried Staff (₦0)</em> so the hospital keeps 100% of post-platform revenue; and{" "}
              <strong>(Step 2 / 3) Who Transfers the Doctor&apos;s Booking Share</strong> — under <em>Super Admin Pays Doctor &amp; Clinic Separately</em>, MedicsOnline holds online checkout and settles Doctor and Hospital separately so the hospital never double-pays; under <em>Hospital Admin Receives Combined Net Pool &amp; Pays Doctors</em>, the hospital receives the combined post-platform pool and settles its doctors directly in Doctor Earnings.
            </div>
          </div>
        </div>
      </div>

      {/* Commission Plans CRUD Table */}
      <KiviCrudModule
        key={rulesVersion}
        resource="commissions"
        title="Commission Rules & Plans"
        subtitle="Create Super Admin platform fees (admin_fees), Doctor split tiers (doctor_commission), and Pharmacy profit rates"
        columns={[
          { key: "id", label: "ID" },
          { key: "title", label: "Title" },
          {
            key: "type",
            label: "Role Target",
            render: (r) => {
              const t = String(r.type || "");
              const label =
                t === "admin_fees"
                  ? "Super Admin Fee"
                  : t === "doctor_commission"
                  ? "Doctor Commission"
                  : t === "pharma_commission"
                  ? "Pharma Commission"
                  : t;
              return (
                <span className={`badge ${t === "admin_fees" ? "bg-primary-subtle text-primary" : t === "doctor_commission" ? "bg-info-subtle text-info" : "bg-success-subtle text-success"}`}>
                  {label}
                </span>
              );
            },
          },
          { key: "commission_type", label: "Calc Type", type: "badge" },
          {
            key: "commission_value",
            label: "Value",
            render: (r) =>
              r.commission_type === "fixed"
                ? `₦${Number(r.commission_value || 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}`
                : `${Number(r.commission_value || 0)}%`,
          },
          { key: "status", label: "Active", type: "status" },
        ]}
        fields={[
          { name: "title", label: "Commission Title", required: true, col: "col-md-6", placeholder: "e.g. MedicsOnline Platform Fee (10%)" },
          {
            name: "type",
            label: "Commission Role",
            type: "select",
            required: true,
            col: "col-md-6",
            options: [
              { value: "admin_fees", label: "Admin Fees (Platform Cut on Multi-Vendor)" },
              { value: "doctor_commission", label: "Doctor Commission (Assign to Doctors)" },
              { value: "pharma_commission", label: "Pharma Commission (Assign to Pharmacists)" },
            ],
          },
          {
            name: "commission_type",
            label: "Calculation Type",
            type: "select",
            defaultValue: "percentage",
            col: "col-md-6",
            options: [
              { value: "percentage", label: "Percentage (%) — Recommended" },
              { value: "fixed", label: "Fixed Amount (₦)" },
            ],
          },
          { name: "commission_value", label: "Value", type: "number", required: true, col: "col-md-6" },
          { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
        ]}
      />
    </div>
  );
}
