"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WEEKDAYS } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface ScheduleRow {
  day: number;
  from_time: string;
  to_time: string;
  max_client: number;
}

interface DoctorRow {
  _id: string;
  slug: string;
  name: string;
  image?: string;
  title: string;
  qualification: string;
  specialty: string;
  language: string;
  designation: string;
  contact: string;
  off_days: string;
  floor_number: number;
  room_number: number;
  address: string;
  fees: number;
  status: number;
  branch_id?: { _id: string; name: string };
  department_id?: { _id: string; name: string };
}

interface BranchOpt {
  _id: string;
  name: string;
  department_ids: Array<{ _id: string; name: string }>;
}

export default function HospitalDoctorPage() {
  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [allSchedules, setAllSchedules] = useState<Array<ScheduleRow & { doctor_id: string }>>([]);
  const [branches, setBranches] = useState<BranchOpt[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DoctorRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DoctorRow | null>(null);

  // 14-field form state
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [qualification, setQualification] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [language, setLanguage] = useState("English");
  const [designation, setDesignation] = useState("");
  const [contact, setContact] = useState("");
  const [offDays, setOffDays] = useState<number[]>([]);
  const [floorNumber, setFloorNumber] = useState(1);
  const [roomNumber, setRoomNumber] = useState(101);
  const [address, setAddress] = useState("");
  const [fees, setFees] = useState(100);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([
    { day: 1, from_time: "09:00", to_time: "17:00", max_client: 20 },
  ]);

  const load = () => {
    Promise.all([
      fetch("/api/hospitals/doctors").then((r) => r.json()),
      fetch("/api/hospitals/branches").then((r) => r.json()),
    ]).then(([drJson, brJson]) => {
      setDoctors(drJson?.data?.doctors || []);
      setAllSchedules(drJson?.data?.schedules || []);
      setBranches(brJson?.data?.branches || []);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const branchDepts =
    branches.find((b) => b._id === branchId)?.department_ids || [];

  const openCreate = () => {
    setEditing(null);
    setBranchId(branches[0]?._id || "");
    setDepartmentId(branches[0]?.department_ids?.[0]?._id || "");
    setName("");
    setTitle("");
    setQualification("");
    setSpecialty("");
    setLanguage("English");
    setDesignation("");
    setContact("");
    setOffDays([0]);
    setFloorNumber(1);
    setRoomNumber(101);
    setAddress("");
    setFees(100);
    setImageFile(null);
    setSchedules([{ day: 1, from_time: "09:00", to_time: "17:00", max_client: 20 }]);
    setFormOpen(true);
  };

  const openEdit = (d: DoctorRow) => {
    setEditing(d);
    setBranchId(d.branch_id?._id || "");
    setDepartmentId(d.department_id?._id || "");
    setName(d.name);
    setTitle(d.title);
    setQualification(d.qualification);
    setSpecialty(d.specialty);
    setLanguage(d.language || "English");
    setDesignation(d.designation);
    setContact(d.contact);
    setOffDays(
      (d.off_days || "")
        .split(",")
        .filter(Boolean)
        .map(Number)
    );
    setFloorNumber(d.floor_number || 1);
    setRoomNumber(d.room_number || 101);
    setAddress(d.address || "");
    setFees(Number(d.fees || 0));
    setImageFile(null);
    const drScheds = allSchedules.filter((s) => s.doctor_id === d._id);
    setSchedules(
      drScheds.length > 0
        ? drScheds.map((s) => ({
            day: s.day,
            from_time: s.from_time,
            to_time: s.to_time,
            max_client: s.max_client,
          }))
        : [{ day: 1, from_time: "09:00", to_time: "17:00", max_client: 20 }]
    );
    setFormOpen(true);
  };

  const toggleOffDay = (dayId: number) => {
    setOffDays((prev) =>
      prev.includes(dayId) ? prev.filter((x) => x !== dayId) : [...prev, dayId]
    );
  };

  const addScheduleRow = () => {
    const used = new Set([...offDays, ...schedules.map((s) => s.day)]);
    const nextDay = WEEKDAYS.find((w) => !used.has(w.id))?.id ?? 1;
    setSchedules((prev) => [
      ...prev,
      { day: nextDay, from_time: "09:00", to_time: "17:00", max_client: 15 },
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("op", editing ? "update" : "create");
    if (editing) fd.append("slug", editing.slug);
    fd.append("branch_id", branchId);
    fd.append("department_id", departmentId);
    fd.append("name", name);
    fd.append("title", title);
    fd.append("qualification", qualification);
    fd.append("specialty", specialty);
    fd.append("language", language);
    fd.append("designation", designation);
    fd.append("contact", contact);
    fd.append("off_days", offDays.join(","));
    fd.append("floor_number", String(floorNumber));
    fd.append("room_number", String(roomNumber));
    fd.append("address", address);
    fd.append("fees", String(fees));
    fd.append("schedules", JSON.stringify(schedules));
    if (imageFile) fd.append("image", imageFile);

    const res = await fetch("/api/hospitals/doctors", { method: "POST", body: fd });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || "Failed to save doctor.");
      return;
    }
    toast.success(json?.message?.success?.[0] || "Doctor saved!");
    setFormOpen(false);
    load();
  };

  const toggleStatus = async (slug: string) => {
    const res = await fetch("/api/hospitals/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", slug }),
    });
    if (res.ok) {
      toast.success("Doctor status updated.");
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/hospitals/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", slug: deleteTarget.slug }),
    });
    if (res.ok) {
      toast.success("Doctor deleted.");
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="mt-10">
      {formOpen && (
        <div className="add-new-doctor p-4 bg-white rounded shadow-sm mb-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h4 className="mb-0">{editing ? "Edit Doctor" : "Add New Doctor"}</h4>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setFormOpen(false)}>Close</button>
          </div>
          <form onSubmit={handleSave}>
            <div className="row justify-content-center mb-4">
              <div className="col-xl-4 text-center">
                <label className="form-label fw-semibold d-block">Doctor Profile Image</label>
                <input
                  type="file"
                  accept="image/*"
                  className="form--control"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>

            <div className="row">
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Branch *</label>
                <select
                  className="form--control"
                  required
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    const nextBr = branches.find((b) => b._id === e.target.value);
                    setDepartmentId(nextBr?.department_ids?.[0]?._id || "");
                  }}
                >
                  <option value="">Select Branch</option>
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Department *</label>
                <select
                  className="form--control"
                  required
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                >
                  <option value="">Select Department</option>
                  {branchDepts.map((d) => (
                    <option key={d._id} value={d._id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Doctor Name *</label>
                <input className="form--control" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Title *</label>
                <input className="form--control" required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Qualification *</label>
                <input className="form--control" required value={qualification} onChange={(e) => setQualification(e.target.value)} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Specialty *</label>
                <input className="form--control" required value={specialty} onChange={(e) => setSpecialty(e.target.value)} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Languages Spoken (CSV)</label>
                <input className="form--control" value={language} onChange={(e) => setLanguage(e.target.value)} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Designation *</label>
                <input className="form--control" required value={designation} onChange={(e) => setDesignation(e.target.value)} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Contact *</label>
                <input className="form--control" required value={contact} onChange={(e) => setContact(e.target.value)} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Floor Number</label>
                <input type="number" className="form--control" value={floorNumber} onChange={(e) => setFloorNumber(Number(e.target.value))} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Room Number</label>
                <input type="number" className="form--control" value={roomNumber} onChange={(e) => setRoomNumber(Number(e.target.value))} />
              </div>
              <div className="col-xl-4 col-lg-6 mb-3">
                <label className="form-label fw-semibold">Consultation Fees *</label>
                <input type="number" step="0.01" className="form--control" required value={fees} onChange={(e) => setFees(Number(e.target.value))} />
              </div>
              <div className="col-xl-6 mb-3">
                <label className="form-label fw-semibold">Address</label>
                <input className="form--control" value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="col-xl-6 mb-3">
                <label className="form-label fw-semibold d-block">Off Days</label>
                <div className="d-flex flex-wrap gap-2">
                  {WEEKDAYS.map((w) => (
                    <label key={w.id} className="small d-flex align-items-center gap-1 border rounded px-2 py-1" style={{ cursor: "pointer" }}>
                      <input type="checkbox" checked={offDays.includes(w.id)} onChange={() => toggleOffDay(w.id)} />
                      {w.name.slice(0, 3)}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="add-schedule mt-3 pt-3 border-top">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h5 className="mb-0">Schedule Booking</h5>
                <button type="button" className="btn--base" style={{ padding: "6px 14px", fontSize: "13px" }} onClick={addScheduleRow}>
                  + Add Schedule
                </button>
              </div>
              {schedules.map((row, idx) => (
                <div key={idx} className="row g-2 align-items-end mb-2">
                  <div className="col-md-3">
                    <label className="small fw-semibold">Day</label>
                    <select
                      className="form--control"
                      value={row.day}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSchedules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, day: val } : r))
                        );
                      }}
                    >
                      {WEEKDAYS.filter((w) => !offDays.includes(w.id) || w.id === row.day).map((w) => (
                        <option key={w.id} value={w.id}>{w.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="small fw-semibold">From Time</label>
                    <input
                      type="time"
                      className="form--control"
                      value={row.from_time}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, from_time: e.target.value } : r))
                        )
                      }
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="small fw-semibold">To Time</label>
                    <input
                      type="time"
                      className="form--control"
                      value={row.to_time}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, to_time: e.target.value } : r))
                        )
                      }
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="small fw-semibold">Max Patient</label>
                    <input
                      type="number"
                      min={1}
                      className="form--control"
                      value={row.max_client}
                      onChange={(e) =>
                        setSchedules((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, max_client: Number(e.target.value) } : r
                          )
                        )
                      }
                    />
                  </div>
                  <div className="col-md-1">
                    <button
                      type="button"
                      className="row-cross-btn btn text-white w-100"
                      style={{ background: "#dc3545", height: "45px" }}
                      onClick={() => setSchedules((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <i className="las la-trash" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button type="submit" className="btn--base w-100 mt-4">
              {editing ? "Update Doctor" : "Save Doctor"}
            </button>
          </form>
        </div>
      )}

      <div className="table-wrapper">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="title mb-0">Manage Doctors</h4>
          <button type="button" className="btn--base" onClick={openCreate}>+ Add Doctor</button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Profile</th>
                <th>Name</th>
                <th>Status</th>
                <th>Designation</th>
                <th>Fees</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {doctors.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-4">No doctors added yet.</td></tr>
              ) : (
                doctors.map((d) => (
                  <tr key={d._id}>
                    <td>
                      <img
                        src={
                          d.image
                            ? d.image.startsWith("http") || d.image.startsWith("/")
                              ? d.image
                              : `/frontend/images/doctor/${d.image.split("/").pop()}`
                            : "/backend/images/default/profile-default.webp"
                        }
                        alt={d.name}
                        style={{ width: "35px", height: "35px", borderRadius: "50%", objectFit: "cover" }}
                      />
                    </td>
                    <td>{d.name}</td>
                    <td>
                      <SlidingSwitch checked={d.status === 1} onChange={() => toggleStatus(d.slug)} />
                    </td>
                    <td>{d.designation}</td>
                    <td>{Number(d.fees).toFixed(2)} USD</td>
                    <td>
                      <button type="button" className="btn btn-sm me-2 text-white" style={{ background: "linear-gradient(90.88deg, var(--primary-color) 0%, var(--secondary-color) 100%)" }} onClick={() => openEdit(d)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn btn-sm text-white" style={{ background: "#dc3545" }} onClick={() => setDeleteTarget(d)}>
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
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Doctor?"
        description={`Delete Dr. ${deleteTarget?.name} and all schedules?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}
