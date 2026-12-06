"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import AdminModal from "@/components/admin/AdminModal";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";

interface FamilyMemberItem {
  _id: string;
  name: string;
  relationship: string;
  gender: string;
  age: number | string;
  age_type: string;
  phone?: string;
  blood_group?: string;
  notes?: string;
}

const RELATIONSHIPS = ["Spouse", "Child", "Parent", "Sibling", "Guardian", "Relative", "Other"];
const BLOOD_GROUPS = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function UserFamilyMembersPage() {
  const { t } = useI18n();
  const [members, setMembers] = useState<FamilyMemberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyMemberItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FamilyMemberItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("Child");
  const [gender, setGender] = useState("Male");
  const [age, setAge] = useState("");
  const [ageType, setAgeType] = useState("Year");
  const [phone, setPhone] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [notes, setNotes] = useState("");

  const load = () => {
    setLoading(true);
    fetch("/api/user/family-members")
      .then((r) => r.json())
      .then((j) => setMembers(j?.data?.members || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setRelationship("Child");
    setGender("Male");
    setAge("");
    setAgeType("Year");
    setPhone("");
    setBloodGroup("");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (m: FamilyMemberItem) => {
    setEditing(m);
    setName(m.name);
    setRelationship(m.relationship || "Relative");
    setGender(m.gender || "Male");
    setAge(String(m.age ?? ""));
    setAgeType(m.age_type || "Year");
    setPhone(m.phone || "");
    setBloodGroup(m.blood_group || "");
    setNotes(m.notes || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/user/family-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: editing ? "update" : "create",
          id: editing?._id,
          name,
          relationship,
          gender,
          age,
          age_type: ageType,
          phone,
          blood_group: bloodGroup,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not save family member."));
        return;
      }
      toast.success(editing ? t("Family member updated!") : t("Family member added!"));
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/user/family-members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", id: deleteTarget._id }),
    });
    if (res.ok) {
      toast.success(t("Family member removed."));
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h4 className="title mb-1">{t("Family Member Profiles")}</h4>
            <p className="small text-muted mb-0">
              {t("Add dependents or relatives to quickly book doctor visits and diagnostic services on their behalf.")}
            </p>
          </div>
          <button type="button" className="btn--base small" onClick={openCreate}>
            <i className="las la-user-plus me-1" /> {t("Add Family Member")}
          </button>
        </div>

        {loading ? (
          <div className="text-center py-5 text-muted">{t("Loading...")}</div>
        ) : members.length === 0 ? (
          <div className="alert alert-primary text-center mb-0">
            {t("No family members added yet. Add a profile to book appointments for your loved ones in one click.")}
          </div>
        ) : (
          <div className="row g-3">
            {members.map((m) => (
              <div key={m._id} className="col-lg-4 col-md-6">
                <div
                  className="p-3 rounded h-100 d-flex flex-column justify-content-between"
                  style={{ border: "1px solid #E2E8F0", background: "#FFFFFF" }}
                >
                  <div>
                    <div className="d-flex justify-content-between align-items-start mb-2">
                      <div>
                        <h6 className="fw-bold mb-0">{m.name}</h6>
                        <small className="text--base fw-semibold">{m.relationship}</small>
                      </div>
                      {m.blood_group && (
                        <span className="badge bg-danger-subtle text-danger">{m.blood_group}</span>
                      )}
                    </div>
                    <div className="small text-muted mb-2">
                      <span>{m.gender}</span> ·{" "}
                      <span>
                        {m.age} {m.age_type}
                      </span>
                    </div>
                    {m.phone && (
                      <div className="small text-muted mb-1">
                        <i className="las la-phone me-1" /> {m.phone}
                      </div>
                    )}
                    {m.notes && (
                      <p className="small text-muted mb-2" style={{ fontSize: 12 }}>
                        {m.notes}
                      </p>
                    )}
                  </div>

                  <div className="d-flex gap-2 pt-2 border-top">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={() => openEdit(m)}
                    >
                      <i className="las la-edit me-1" /> {t("Edit")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => setDeleteTarget(m)}
                    >
                      <i className="las la-trash me-1" /> {t("Delete")}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("Edit Family Member") : t("Add Family Member")}
      >
        <form onSubmit={handleSave}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="mb-1">{t("Full Name")} *</label>
              <input
                type="text"
                className="form--control"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("Member full name")}
              />
            </div>
            <div className="col-md-6">
              <label className="mb-1">{t("Relationship")} *</label>
              <select
                className="form--control"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
              >
                {RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel}>
                    {t(rel)}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Gender")}</label>
              <select
                className="form--control"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
              >
                <option value="Male">{t("Male")}</option>
                <option value="Female">{t("Female")}</option>
                <option value="Other">{t("Other")}</option>
              </select>
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Age")} *</label>
              <input
                type="number"
                className="form--control"
                required
                min={0}
                max={150}
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label className="mb-1">{t("Age Unit")}</label>
              <select
                className="form--control"
                value={ageType}
                onChange={(e) => setAgeType(e.target.value)}
              >
                <option value="Year">{t("Year")}</option>
                <option value="Month">{t("Month")}</option>
                <option value="Days">{t("Days")}</option>
              </select>
            </div>
            <div className="col-md-6">
              <label className="mb-1">{t("Phone Number")}</label>
              <input
                type="tel"
                className="form--control"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t("Optional")}
              />
            </div>
            <div className="col-md-6">
              <label className="mb-1">{t("Blood Group")}</label>
              <select
                className="form--control"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
              >
                <option value="">{t("Not specified")}</option>
                {BLOOD_GROUPS.filter(Boolean).map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-12">
              <label className="mb-1">{t("Medical Notes / Allergies (Optional)")}</label>
              <textarea
                className="form--control"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("e.g., Asthmatic, allergic to penicillin...")}
              />
            </div>
          </div>

          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              {t("Cancel")}
            </button>
            <button type="submit" className="btn--base" disabled={saving}>
              {saving ? t("Saving...") : t("Save Profile")}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t("Remove Family Member")}
        description={`${t("Remove")} ${deleteTarget?.name || ""}?`}
        confirmLabel={t("Remove")}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
