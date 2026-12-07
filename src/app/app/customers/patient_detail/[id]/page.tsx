import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { getMediaMap } from "@/lib/media";
import { resolvePublicAssetUrl } from "@/lib/r2";
import { getPrimaryCurrency } from "@/lib/settings";
import { formatCurrencyAmount } from "@/lib/currency";
import { User, Appointment, PatientEncounter, OtherPatient, Wallet } from "@/models";
import { PatientWalletBox } from "@/components/backend/PatientWalletBox";

export const dynamic = "force-dynamic";

export default async function PatientDetailAdminPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const uid = Number(id);
  await connectDB();

  const [patient, patientMediaMap, appointments, encounters, otherPatients, wallet, currency] = await Promise.all([
    User.findOne({ id: uid }).lean<Record<string, unknown>>(),
    getMediaMap("User", [uid]),
    Appointment.find({ user_id: uid, deleted_at: null }).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
    PatientEncounter.find({ user_id: uid, deleted_at: null }).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
    OtherPatient.find({ user_id: uid, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    Wallet.findOne({ user_id: uid }).lean<{ amount?: number }>(),
    getPrimaryCurrency(),
  ]);

  if (!patient) notFound();
  const fmt = (val: unknown) => formatCurrencyAmount(Number(val || 0), currency);
  const rawAvatar = String(patientMediaMap.get(uid) || patient.file_url || patient.avatar || "").trim();
  const patientAvatar =
    !rawAvatar || /^\/?img\/avatar\/(male|female)\.webp$/i.test(rawAvatar)
      ? "/img/avatar/avatar.webp"
      : /^https?:\/\//i.test(rawAvatar)
      ? resolvePublicAssetUrl(rawAvatar)
      : rawAvatar.startsWith("/")
      ? rawAvatar
      : `/${rawAvatar}`;

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div className="d-flex align-items-center gap-3">
          <img
            src={patientAvatar}
            alt={`${String(patient.first_name || "")} ${String(patient.last_name || "")}`}
            width={56}
            height={56}
            className="rounded-pill object-fit-cover border"
            style={{ width: 56, height: 56 }}
          />
          <div>
            <h4 className="fw-bold mb-0">
              {String(patient.first_name)} {String(patient.last_name)}
            </h4>
            <div className="small text-muted">{String(patient.email || "--")}</div>
          </div>
        </div>
        <Link href="/app/customers" className="btn btn-sm btn-primary-subtle">Back to Patients</Link>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-md-4">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <h6 className="fw-semibold mb-3">Demographics</h6>
              <div className="small d-flex flex-column gap-2">
                <div><strong>Email:</strong> {String(patient.email || "-")}</div>
                <div><strong>Mobile:</strong> {String(patient.mobile || "-")}</div>
                <div><strong>Gender:</strong> {String(patient.gender || "-")}</div>
                <div><strong>DOB:</strong> {String(patient.date_of_birth || "-")}</div>
                <div><strong>Address:</strong> {String(patient.address || "-")}</div>
              </div>
              <PatientWalletBox userId={uid} initialBalance={Number(wallet?.amount || 0)} />
            </div>
          </div>
        </div>

        <div className="col-md-8">
          <div className="card border-0 shadow-sm h-100">
            <div className="card-body">
              <h6 className="fw-semibold mb-3">Family / Other Patients ({otherPatients.length})</h6>
              {otherPatients.length === 0 ? (
                <p className="text-muted small">No linked family members.</p>
              ) : (
                <div className="row g-2">
                  {otherPatients.map((op) => (
                    <div key={Number(op.id)} className="col-md-6">
                      <div className="border rounded p-2 small">
                        <strong>{String(op.first_name)} {String(op.last_name)}</strong> ({String(op.relation)})
                        <div className="text-muted">{String(op.contactNumber || "")} · DOB: {String(op.dob || "")}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm mb-4">
        <div className="card-header bg-transparent py-3">
          <h6 className="fw-semibold mb-0">Appointments ({appointments.length})</h6>
        </div>
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead><tr><th>ID</th><th>Date</th><th>Time</th><th>Status</th><th>Total</th><th>Action</th></tr></thead>
            <tbody>
              {appointments.map((a) => (
                <tr key={Number(a.id)}>
                  <td>#{String(a.id)}</td>
                  <td>{String(a.appointment_date)}</td>
                  <td>{String(a.appointment_time)}</td>
                  <td><span className="badge bg-primary-subtle text-primary">{String(a.status)}</span></td>
                  <td>{fmt(a.total_amount)}</td>
                  <td><Link href={`/app/appointments/clinicAppointmentDetail/${a.id}`} className="btn btn-sm btn-outline-primary">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent py-3">
          <h6 className="fw-semibold mb-0">Clinical Encounters ({encounters.length})</h6>
        </div>
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead><tr><th>ID</th><th>Date</th><th>Description</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {encounters.map((e) => (
                <tr key={Number(e.id)}>
                  <td>#{String(e.id)}</td>
                  <td>{String(e.encounter_date)}</td>
                  <td>{String(e.description || "-")}</td>
                  <td><span className="badge bg-info-subtle text-info">{Number(e.status) === 1 ? "Open" : "Closed"}</span></td>
                  <td><Link href={`/app/encounter/encounter-detail-page/${e.id}`} className="btn btn-sm btn-primary">Encounter Dashboard</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
