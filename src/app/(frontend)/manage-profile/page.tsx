"use client";

import React, { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";

export default function ManageOtherPatientsPage() {
  const [members, setMembers] = useState<Array<Record<string, unknown>>>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    contactNumber: "",
    dob: "",
    gender: "male",
    relation: "Parents",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/frontend/patient?section=other_patients");
    const d = await res.json();
    setMembers(d.data || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: editingId ? "update_other_patient" : "create_other_patient",
        ...(editingId ? { id: editingId } : {}),
        ...form,
      }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      setEditingId(null);
      setForm({ first_name: "", last_name: "", contactNumber: "", dob: "", gender: "male", relation: "Parents" });
      load();
    } else toast.error(d.message);
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Remove this family member?")) return;
    const res = await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_other_patient", id }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      load();
    }
  };

  return (
    <div>
      <Breadcrumb title="Manage Other Patients (Family)" />
      <section className="section-spacing">
        <div className="container">
          <div className="row g-4">
            <div className="col-lg-5">
              <div className="section-bg rounded p-4">
                <h5 className="fw-semibold mb-3">{editingId ? "Edit Member" : "Add Family Member"}</h5>
                <form onSubmit={handleSave} className="d-flex flex-column gap-3">
                  <input className="form-control" placeholder="First Name *" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
                  <input className="form-control" placeholder="Last Name *" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
                  <input className="form-control" placeholder="Phone Number *" required value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} />
                  <input type="date" className="form-control" required value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
                  <select className="form-select" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                  <select className="form-select" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })}>
                    <option value="Parents">Parents</option>
                    <option value="Siblings">Siblings</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Other">Other</option>
                  </select>
                  <div className="d-flex gap-2">
                    <button type="submit" className="btn btn-primary flex-grow-1">
                      {editingId ? "Update Member" : "Add Member"}
                    </button>
                    {editingId && (
                      <button type="button" className="btn btn-light" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>

            <div className="col-lg-7">
              <div className="row g-3">
                {members.map((m) => (
                  <div key={Number(m.id)} className="col-md-6">
                    <div className="section-bg rounded p-4 h-100">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <h6 className="fw-bold mb-0">{String(m.first_name)} {String(m.last_name)}</h6>
                        <span className="badge bg-primary-subtle text-primary">{String(m.relation)}</span>
                      </div>
                      <div className="font-size-13 text-muted mb-3">
                        <div>Phone: {String(m.contactNumber)}</div>
                        <div>DOB: {String(m.dob)} · Gender: {String(m.gender)}</div>
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => {
                            setEditingId(Number(m.id));
                            setForm({
                              first_name: String(m.first_name || ""),
                              last_name: String(m.last_name || ""),
                              contactNumber: String(m.contactNumber || ""),
                              dob: String(m.dob || ""),
                              gender: String(m.gender || "male"),
                              relation: String(m.relation || "Other"),
                            });
                          }}
                        >
                          Edit
                        </button>
                        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(Number(m.id))}>
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {members.length === 0 && (
                  <div className="col-12">
                    <div className="section-bg rounded p-5 text-center text-muted">
                      No family members added yet. Add members here to book appointments on their behalf.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
