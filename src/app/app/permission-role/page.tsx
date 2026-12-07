"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";

interface RoleItem {
  id: number;
  name: string;
  title: string;
}
interface PermItem {
  id: number;
  name: string;
  title: string;
  module: string;
}

export default function PermissionRoleMatrixPage() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermItem[]>([]);
  const [rolePermMap, setRolePermMap] = useState<Record<number, number[]>>({});
  const [selectedRoleId, setSelectedRoleId] = useState<number>(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/permissions");
      const d = await res.json();
      if (d.status) {
        setRoles(d.roles || []);
        setPermissions(d.permissions || []);
        setRolePermMap(d.rolePermMap || {});
        if (!selectedRoleId && d.roles?.length) setSelectedRoleId(d.roles[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId]);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  const activeSet = new Set(rolePermMap[selectedRoleId] || []);

  const togglePerm = (pid: number) => {
    const next = new Set(activeSet);
    if (next.has(pid)) next.delete(pid);
    else next.add(pid);
    setRolePermMap((prev) => ({ ...prev, [selectedRoleId]: Array.from(next) }));
  };

  const toggleAllVisible = (selectAll: boolean, list: PermItem[]) => {
    const next = new Set(activeSet);
    for (const p of list) {
      if (selectAll) next.add(p.id);
      else next.delete(p.id);
    }
    setRolePermMap((prev) => ({ ...prev, [selectedRoleId]: Array.from(next) }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/backend/permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_matrix",
          role_id: selectedRoleId,
          permission_ids: rolePermMap[selectedRoleId] || [],
        }),
      });
      const d = await res.json();
      if (d.status) toast.success(d.message);
      else toast.error(d.message || "Failed to save permissions");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!selectedRoleId) return;
    const confirm = await Swal.fire({
      title: `Reset ${selectedRole?.title || "role"} permissions?`,
      text: "All assigned permissions for this role will be cleared (except Super Admin).",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, reset",
    });
    if (!confirm.isConfirmed) return;
    setSaving(true);
    try {
      const res = await fetch("/api/backend/permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_permission", role_id: selectedRoleId }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message);
        setRolePermMap((prev) => ({ ...prev, [selectedRoleId]: [] }));
      } else {
        toast.error(d.message || "Reset failed.");
      }
    } finally {
      setSaving(false);
    }
  };

  const createRole = async () => {
    const r = await Swal.fire({
      title: "Add New Role",
      input: "text",
      inputPlaceholder: "e.g. Lab Technician",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
    });
    if (!r.isConfirmed || !r.value) return;
    const res = await fetch("/api/backend/permissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_role", name: r.value, title: r.value }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Role created.");
      loadMatrix();
    }
  };

  const filteredPerms = permissions.filter(
    (p) =>
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.title.toLowerCase().includes(search.toLowerCase())
  );

  const selectedRole = roles.find((r) => r.id === selectedRoleId);

  const groupedPerms = filteredPerms.reduce<Record<string, PermItem[]>>((acc, p) => {
    const mod = (p.module || "general").replace(/_/g, " ");
    if (!acc[mod]) acc[mod] = [];
    acc[mod].push(p);
    return acc;
  }, {});
  const moduleKeys = Object.keys(groupedPerms).sort();

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Access Control (Roles & Permissions)</h4>
          <p className="text-muted small mb-0">
            Configure fine-grained Spatie RBAC matrix across all {roles.length} roles & {permissions.length} permissions
          </p>
        </div>
        <div className="d-flex gap-2">
          <button type="button" onClick={createRole} className="btn btn-sm btn-outline-primary">
            <i className="ph ph-plus-circle me-1" /> Add Role
          </button>
          <button
            type="button"
            disabled={saving || !selectedRoleId || selectedRole?.name === "admin"}
            onClick={handleReset}
            className="btn btn-sm btn-outline-danger"
          >
            <i className="ph ph-arrow-counter-clockwise me-1" /> Reset Role
          </button>
          <button type="button" disabled={saving} onClick={handleSave} className="btn btn-sm btn-primary">
            <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Permissions"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-3">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent fw-bold small">System Roles</div>
              <div className="list-group list-group-flush">
                {roles.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoleId(r.id)}
                    className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center ${
                      r.id === selectedRoleId ? "active" : ""
                    }`}
                  >
                    <span className="text-capitalize fw-semibold small">{r.title}</span>
                    <span className={`badge rounded-pill ${r.id === selectedRoleId ? "bg-white text-primary" : "bg-light text-dark"}`}>
                      {(rolePermMap[r.id] || []).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-lg-9">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
                <div className="fw-bold">
                  Permissions for <span className="text-primary text-capitalize">{selectedRole?.title}</span> ({activeSet.size} assigned)
                </div>
                <div className="d-flex gap-2 align-items-center">
                  <input
                    className="form-control form-control-sm"
                    style={{ width: 220 }}
                    placeholder="Filter permissions..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <button type="button" onClick={() => toggleAllVisible(true, filteredPerms)} className="btn btn-sm btn-outline-success">
                    Select All
                  </button>
                  <button type="button" onClick={() => toggleAllVisible(false, filteredPerms)} className="btn btn-sm btn-outline-secondary">
                    Clear
                  </button>
                </div>
              </div>
              <div className="card-body">
                <div style={{ maxHeight: 600, overflowY: "auto" }}>
                  {moduleKeys.map((mod) => {
                    const items = groupedPerms[mod];
                    const allChecked = items.every((p) => activeSet.has(p.id));
                    return (
                      <div key={mod} className="mb-4 pb-3 border-bottom">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <span className="fw-bold text-uppercase small text-primary">{mod}</span>
                          <button
                            type="button"
                            onClick={() => toggleAllVisible(!allChecked, items)}
                            className="btn btn-link btn-sm p-0 text-decoration-none"
                          >
                            {allChecked ? "Uncheck module" : "Check module"}
                          </button>
                        </div>
                        <div className="row g-2">
                          {items.map((p) => (
                            <div className="col-md-6 col-xl-4" key={p.id}>
                              <label className="border rounded p-2 d-flex align-items-center gap-2 cursor-pointer small w-100 mb-0">
                                <input
                                  type="checkbox"
                                  className="form-check-input m-0"
                                  checked={activeSet.has(p.id)}
                                  onChange={() => togglePerm(p.id)}
                                />
                                <span className="text-truncate" title={p.name}>
                                  {p.title || p.name}
                                </span>
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
