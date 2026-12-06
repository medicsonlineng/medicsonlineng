"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WEEKDAYS } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";
import PaginationBar from "@/components/shared/PaginationBar";
import { useI18n } from "@/components/shared/I18nContext";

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
  image_url?: string;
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
  bio?: string;
  fees: number;
  status: number;
  branch_id?: { _id: string; name: string };
  department_id?: { _id: string; name: string };
}

interface BranchOpt {
  _id: string;
  name: string;
  department_ids: Array<{ _id: string; name: string; status?: boolean }>;
}

interface LangOpt {
  _id: string;
  name: string;
  code: string;
}

const PAGE_SIZE = 10;

export default function HospitalDoctorPage() {
  const { t } = useI18n();
  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [allSchedules, setAllSchedules] = useState<Array<ScheduleRow & { doctor_id: string }>>([]);
  const [branches, setBranches] = useState<BranchOpt[]>([]);
  const [languages, setLanguages] = useState<LangOpt[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DoctorRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DoctorRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);

  // 14-field form state
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [qualification, setQualification] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [selectedLangs, setSelectedLangs] = useState<string[]>(["English"]);
  const [designation, setDesignation] = useState("");
  const [contact, setContact] = useState("");
  const [offDays, setOffDays] = useState<number[]>([]);
  const [floorNumber, setFloorNumber] = useState(1);
  const [roomNumber, setRoomNumber] = useState(101);
  const [address, setAddress] = useState("");
  const [bio, setBio] = useState("");
  const [fees, setFees] = useState(100);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("/backend/images/default/profile-default.webp");
  const [schedules, setSchedules] = useState<ScheduleRow[]>([
    { day: 1, from_time: "09:00", to_time: "17:00", max_client: 20 },
  ]);

  const load = async () => {
    setLoading(true);
    try {
      const [drRes, brRes] = await Promise.all([
        fetch("/api/hospitals/doctors"),
        fetch("/api/hospitals/branches?active=1"),
      ]);
      const [drJson, brJson] = await Promise.all([drRes.json(), brRes.json()]);
      if (!drRes.ok) {
        toast.error(drJson?.message?.error?.[0] || t("Failed to load doctors."));
        return;
      }
      setDoctors(drJson?.data?.doctors || []);
      setAllSchedules(drJson?.data?.schedules || []);
      setLanguages(drJson?.data?.languages || []);
      setBranches(brJson?.data?.branches || []);
    } catch {
      toast.error(t("Network error while loading doctors."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    fetch("/api/global?type=currency")
      .then((r) => r.json())
      .then((j) => j?.data?.currency?.code && setCurCode(j.data.currency.code));
  }, []);

  useEffect(() => {
    if (!imageFile) return;
    const objUrl = URL.createObjectURL(imageFile);
    setImagePreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [imageFile]);

  const branchDepts = (
    branches.find((b) => b._id === branchId)?.department_ids || []
  ).filter((d) => d.status !== false);

  const openCreate = () => {
    setEditing(null);
    const firstBr = branches[0];
    setBranchId(firstBr?._id || "");
    const firstActiveDept = (firstBr?.department_ids || []).find((d) => d.status !== false);
    setDepartmentId(firstActiveDept?._id || "");
    setName("");
    setTitle("");
    setQualification("");
    setSpecialty("");
    setSelectedLangs(["English"]);
    setDesignation("");
    setContact("");
    setOffDays([0]);
    setFloorNumber(1);
    setRoomNumber(101);
    setAddress("");
    setBio("");
    setFees(100);
    setImageFile(null);
    setImagePreview("/backend/images/default/profile-default.webp");
    setSchedules([{ day: 1, from_time: "09:00", to_time: "17:00", max_client: 20 }]);
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEdit = (d: DoctorRow) => {
    setEditing(d);
    setBranchId(d.branch_id?._id || "");
    setDepartmentId(d.department_id?._id || "");
    setName(d.name);
    setTitle(d.title);
    setQualification(d.qualification);
    setSpecialty(d.specialty);
    const parsedLangs = (d.language || "English")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    setSelectedLangs(parsedLangs.length > 0 ? parsedLangs : ["English"]);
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
    setBio(d.bio || "");
    setFees(Number(d.fees || 0));
    setImageFile(null);
    setImagePreview(d.image_url || "/backend/images/default/profile-default.webp");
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleOffDay = (dayId: number) => {
    const turningOn = !offDays.includes(dayId);
    setOffDays((prev) =>
      turningOn ? [...prev, dayId] : prev.filter((x) => x !== dayId)
    );
    if (turningOn) {
      setSchedules((prev) => prev.filter((s) => s.day !== dayId));
    }
  };

  const toggleLang = (langName: string) => {
    setSelectedLangs((prev) =>
      prev.includes(langName) ? prev.filter((l) => l !== langName) : [...prev, langName]
    );
  };

  const addScheduleRow = () => {
    const used = new Set([...offDays, ...schedules.map((s) => s.day)]);
    const nextDay = WEEKDAYS.find((w) => !used.has(w.id))?.id;
    if (nextDay === undefined) {
      toast.warning(t("All available working days already have a schedule."));
      return;
    }
    setSchedules((prev) => [
      ...prev,
      { day: nextDay, from_time: "09:00", to_time: "17:00", max_client: 15 },
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (schedules.length === 0) {
      toast.error(t("Please add at least one doctor schedule."));
      return;
    }
    for (const s of schedules) {
      if (s.to_time <= s.from_time) {
        toast.error(t("Schedule end time must be after start time."));
        return;
      }
      if (offDays.includes(s.day)) {
        toast.error(t("A schedule day cannot also be marked as an off day."));
        return;
      }
    }
    if (fees < 0) {
      toast.error(t("Consultation fees cannot be negative."));
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("op", editing ? "update" : "create");
      if (editing) fd.append("slug", editing.slug);
      fd.append("branch_id", branchId);
      fd.append("department_id", departmentId);
      fd.append("name", name);
      fd.append("title", title);
      fd.append("qualification", qualification);
      fd.append("specialty", specialty);
      fd.append("bio", bio);
      fd.append("language", selectedLangs.length > 0 ? selectedLangs.join(", ") : "English");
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
        toast.error(json?.message?.error?.[0] || t("Failed to save doctor."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Doctor saved!"));
      setFormOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (slug: string) => {
    const res = await fetch("/api/hospitals/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", slug }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || t("Failed to update status."));
      return;
    }
    toast.success(json?.message?.success?.[0] || t("Doctor status updated."));
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/hospitals/doctors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", slug: deleteTarget.slug }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to delete doctor."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Doctor deleted."));
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  const langOptions =
    languages.length > 0
      ? languages.map((l) => l.name)
      : ["English", "Hausa", "Yoruba", "Igbo", "French", "Arabic"];

  const totalPages = Math.max(1, Math.ceil(doctors.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = doctors.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="table-area mt-10">
      {formOpen && (
        <div className="add-new-doctor mb-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h4 className="mb-0">{editing ? t("Edit Doctor") : t("Add New Doctor")}</h4>
            <button type="button" className="btn-cancel" onClick={() => setFormOpen(false)}>
              {t("Close")}
            </button>
          </div>
          {branches.length === 0 ? (
            <div className="alert alert-warning">
              {t("No active branches found.")}{" "}
              <Link href="/hospitals/branch" className="fw-semibold text-decoration-underline">
                {t("Create a branch first")}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSave}>
              <div className="row justify-content-center mb-4">
                <div className="col-xl-4 text-center">
                  <label className="form-label fw-semibold d-block">{t("Doctor Profile Image")}</label>
                  <div className="mb-2">
                    <img
                      src={imagePreview}
                      alt="Doctor preview"
                      style={{
                        width: "96px",
                        height: "96px",
                        borderRadius: "50%",
                        objectFit: "cover",
                        border: "2px solid #e5e7eb",
                      }}
                    />
                  </div>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="form--control"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>

              <div className="row">
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Branch")} *</label>
                  <select
                    className="form--control"
                    required
                    value={branchId}
                    onChange={(e) => {
                      setBranchId(e.target.value);
                      const nextBr = branches.find((b) => b._id === e.target.value);
                      const firstDept = (nextBr?.department_ids || []).find((d) => d.status !== false);
                      setDepartmentId(firstDept?._id || "");
                    }}
                  >
                    <option value="">{t("Select Branch")}</option>
                    {branches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Department")} *</label>
                  <select
                    className="form--control"
                    required
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    <option value="">{t("Select Department")}</option>
                    {branchDepts.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Doctor Name")} *</label>
                  <input
                    className="form--control"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Title")} *</label>
                  <input
                    className="form--control"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Qualification")} *</label>
                  <input
                    className="form--control"
                    required
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                  />
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Specialty")} *</label>
                  <input
                    className="form--control"
                    required
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                  />
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Designation")} *</label>
                  <input
                    className="form--control"
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                  />
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Contact")} *</label>
                  <input
                    className="form--control"
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                  />
                </div>
                <div className="col-xl-4 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Consultation Fees")} *</label>
                  <div className="input-group">
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="form--control"
                      required
                      value={fees}
                      onChange={(e) => setFees(Number(e.target.value))}
                    />
                    <span className="input-group-text fw-semibold">{curCode}</span>
                  </div>
                </div>
                <div className="col-xl-3 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Floor Number")}</label>
                  <input
                    type="number"
                    className="form--control"
                    value={floorNumber}
                    onChange={(e) => setFloorNumber(Number(e.target.value))}
                  />
                </div>
                <div className="col-xl-3 col-lg-6 mb-3">
                  <label className="form-label fw-semibold">{t("Room Number")}</label>
                  <input
                    type="number"
                    className="form--control"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(Number(e.target.value))}
                  />
                </div>
                <div className="col-xl-6 mb-3">
                  <label className="form-label fw-semibold">{t("Address")}</label>
                  <input
                    className="form--control"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
                <div className="col-xl-6 mb-3">
                  <label className="form-label fw-semibold d-block">{t("Languages Spoken")}</label>
                  <div className="d-flex flex-wrap gap-2">
                    {langOptions.map((langName) => (
                      <label
                        key={langName}
                        className="small d-flex align-items-center gap-1 border rounded px-2 py-1"
                        style={{ cursor: "pointer" }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedLangs.includes(langName)}
                          onChange={() => toggleLang(langName)}
                        />
                        {langName}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="col-xl-6 mb-3">
                  <label className="form-label fw-semibold d-block">{t("Off Days")}</label>
                  <div className="d-flex flex-wrap gap-2">
                    {WEEKDAYS.map((w) => (
                      <label
                        key={w.id}
                        className="small d-flex align-items-center gap-1 border rounded px-2 py-1"
                        style={{ cursor: "pointer" }}
                      >
                        <input
                          type="checkbox"
                          checked={offDays.includes(w.id)}
                          onChange={() => toggleOffDay(w.id)}
                        />
                        {w.name.slice(0, 3)}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="col-xl-12 mb-3">
                  <label className="form-label fw-semibold">
                    {t("About Doctor / Biography")} <span className="text-muted small">({t("Optional")})</span>
                  </label>
                  <textarea
                    className="form--control"
                    rows={3}
                    maxLength={2000}
                    placeholder={t("Brief clinical background, experience, and areas of focus...")}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                </div>
              </div>

              <div className="add-schedule mt-3 pt-3 border-top">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h5 className="mb-0">{t("Schedule Booking")}</h5>
                  <button
                    type="button"
                    className="btn--base"
                    style={{ padding: "6px 14px", fontSize: "13px" }}
                    onClick={addScheduleRow}
                  >
                    + {t("Add Schedule")}
                  </button>
                </div>
                {schedules.map((row, idx) => {
                  const otherDays = new Set(
                    schedules.filter((_, i) => i !== idx).map((s) => s.day)
                  );
                  return (
                    <div key={idx} className="row g-2 align-items-end mb-2">
                      <div className="col-md-3">
                        <label className="small fw-semibold">{t("Day")}</label>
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
                          {WEEKDAYS.filter(
                            (w) => (!offDays.includes(w.id) && !otherDays.has(w.id)) || w.id === row.day
                          ).map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-3">
                        <label className="small fw-semibold">{t("From Time")}</label>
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
                        <label className="small fw-semibold">{t("To Time")}</label>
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
                        <label className="small fw-semibold">{t("Max Patient")}</label>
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
                          className="btn-cancel w-100"
                          style={{ height: "45px" }}
                          onClick={() => setSchedules((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <i className="las la-trash" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button type="submit" className="btn--base w-100 mt-4" disabled={saving}>
                {saving ? t("Saving...") : editing ? t("Update Doctor") : t("Save Doctor")}
              </button>
            </form>
          )}
        </div>
      )}

      <div className="table-wrapper">
        <div className="table-header-title">
          <div className="table-name mb-10">
            <h3 className="title">{t("Doctor List")}</h3>
          </div>
          <div className="add-btn text-end mb-10">
            <button type="button" className="btn--base" onClick={openCreate}>
              <i className="fas fa-plus me-1" /> {t("Add Doctor")}
            </button>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-striped custom-table">
            <thead>
              <tr>
                <th>{t("Profile")}</th>
                <th>{t("Name")}</th>
                <th>{t("Status")}</th>
                <th>{t("Designation")}</th>
                <th>{t("Fees")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    <div className="alert alert-primary mb-0">{t("No Record Found!")}</div>
                  </td>
                </tr>
              ) : (
                pageItems.map((d) => (
                  <tr key={d._id}>
                    <td>
                      <div className="dr-profile">
                        <img
                          src={d.image_url || "/backend/images/default/profile-default.webp"}
                          alt={d.name}
                        />
                      </div>
                    </td>
                    <td>{d.name}</td>
                    <td>
                      <SlidingSwitch checked={d.status === 1} onChange={() => toggleStatus(d.slug)} />
                    </td>
                    <td>{d.designation}</td>
                    <td>
                      {Number(d.fees).toFixed(2)} {curCode}
                    </td>
                    <td className="status-btn">
                      <button type="button" className="btn-edit me-2" onClick={() => openEdit(d)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn-cancel" onClick={() => setDeleteTarget(d)}>
                        <i className="las la-trash-alt" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <PaginationBar page={safePage} totalPages={totalPages} onPageChange={setPage} />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={t("Delete Doctor?")}
        description={`Delete Dr. ${deleteTarget?.name} and all schedules?`}
        confirmLabel={t("Delete")}
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
