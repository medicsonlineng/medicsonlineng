"use client";

import React from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

interface ChildSpec {
  id: number;
  name: string;
  slug?: string;
  status: number;
  file_url?: string;
}

export default function SpecializationsPage() {
  const toggleChildStatus = async (child: ChildSpec, reload: () => void) => {
    const res = await fetch("/api/backend/crud/specializations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _action: "toggle_status",
        id: child.id,
        status: Number(child.status) === 1 ? 0 : 1,
      }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Subcategory status updated.");
      reload();
    } else {
      toast.error(d.message || "Update failed.");
    }
  };

  const deleteChild = async (child: ChildSpec, reload: () => void) => {
    const confirm = await Swal.fire({
      title: `Delete "${child.name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      confirmButtonText: "Yes, delete",
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/backend/crud/specializations?id=${child.id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Subcategory removed.");
      reload();
    } else {
      toast.error(d.message || "Delete failed.");
    }
  };

  return (
    <KiviCrudModule
      resource="specializations"
      title="Specializations & Sub-Categories"
      subtitle="Manage clinical specialties, parent categories, nested sub-categories, and category images."
      quickFilterSelects={[
        {
          name: "level",
          label: "All Levels",
          options: [
            { value: "main", label: "Main Categories Only" },
            { value: "sub", label: "Subcategories Only" },
          ],
        },
      ]}
      advanceFilters={[
        {
          name: "category_id",
          label: "Category",
          type: "select",
          optionsResource: "parent-specializations",
          optionLabelKey: "name",
        },
        {
          name: "level",
          label: "Hierarchy Level",
          type: "select",
          options: [
            { value: "main", label: "Main Specializations" },
            { value: "sub", label: "Subcategories" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "name",
          label: "Specialization",
          render: (r, helpers) => {
            const children = Array.isArray(r.subcategories) ? (r.subcategories as ChildSpec[]) : [];
            const subCount = Number(r.subcategory_count || children.length || 0);
            const isSub = Number(r.parent_id || 0) > 0;
            return (
              <div className="d-flex align-items-center gap-2">
                {subCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => helpers?.toggleExpand()}
                    className="btn btn-sm btn-outline-primary p-0 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: 22, height: 22 }}
                    title={helpers?.isExpanded ? "Hide subcategories" : "Show subcategories"}
                  >
                    <i className={`ph ${helpers?.isExpanded ? "ph-minus" : "ph-plus"}`} style={{ fontSize: 12 }} />
                  </button>
                ) : (
                  <span style={{ width: 22 }} className="d-inline-block flex-shrink-0" />
                )}
                {r.file_url ? (
                  <img
                    src={String(r.file_url)}
                    alt={String(r.name || "")}
                    width={42}
                    height={42}
                    className="rounded-pill object-fit-cover border flex-shrink-0"
                  />
                ) : (
                  <div
                    className="rounded-pill bg-primary-subtle text-primary d-flex align-items-center justify-content-center flex-shrink-0 fw-bold"
                    style={{ width: 42, height: 42, fontSize: 15 }}
                  >
                    {String(r.name || "S").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="fw-semibold d-flex align-items-center gap-2">
                    <span>{String(r.name || "")}</span>
                    {subCount > 0 && (
                      <span className="badge bg-info-subtle text-info" style={{ fontSize: 11 }}>
                        {subCount} {subCount === 1 ? "Sub" : "Subs"}
                      </span>
                    )}
                    {isSub && (
                      <span className="badge bg-secondary-subtle text-secondary" style={{ fontSize: 10 }}>
                        Subcategory
                      </span>
                    )}
                  </div>
                  {Boolean(r.slug) && (
                    <small className="text-muted font-size-11 d-block">{String(r.slug)}</small>
                  )}
                </div>
              </div>
            );
          },
        },
        {
          key: "parent_name",
          sortKey: "parent_id",
          label: "Parent Category",
          render: (r) =>
            r.parent_name ? (
              <span className="badge bg-primary-subtle text-primary">{String(r.parent_name)}</span>
            ) : (
              <span className="text-muted small">Main Category</span>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        {
          name: "file_url",
          label: "Category Image",
          type: "file",
          filePreviewStyle: "circle",
          col: "col-12",
          helpText: "Recommended: square PNG/WEBP icon or photo (displayed as rounded badge).",
        },
        {
          name: "name",
          label: "Name",
          required: true,
          placeholder: "e.g. Cardiology, Pediatric Neurology",
          col: "col-md-6",
        },
        {
          name: "parent_id",
          label: "Parent Category",
          type: "select",
          optionsResource: "parent-specializations",
          filterSelfId: true,
          col: "col-md-6",
          helpText: "Select a parent specialization to create a nested sub-category, or leave blank for a main category.",
        },
        {
          name: "slug",
          label: "Slug",
          placeholder: "Auto-generated from name if left blank",
          col: "col-md-6",
        },
        {
          name: "status",
          label: "Active",
          type: "checkbox",
          defaultValue: 1,
          col: "col-md-6",
        },
      ]}
      extraActions={[
        {
          label: "Add Subcategory",
          icon: "ph ph-git-branch",
          className: "btn-outline-success",
          onClick: (row, _reload, helpers) => {
            helpers?.openCreateWithPreset({ parent_id: Number(row.id) });
          },
        },
      ]}
      expandRowRender={(row, helpers) => {
        const children = Array.isArray(row.subcategories) ? (row.subcategories as ChildSpec[]) : [];
        return (
          <div className="card border shadow-none mb-0">
            <div className="card-header bg-transparent py-2 px-3 d-flex justify-content-between align-items-center">
              <span className="fw-semibold small text-primary">
                Sub-Categories under {String(row.name)} ({children.length})
              </span>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary py-0 px-2"
                onClick={() => helpers.openCreateWithPreset({ parent_id: Number(row.id) })}
              >
                <i className="ph ph-plus me-1" /> Add Subcategory
              </button>
            </div>
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: 64 }}>Image</th>
                    <th>Subcategory Name</th>
                    <th>Slug</th>
                    <th>Status</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {children.map((ch) => (
                    <tr key={ch.id}>
                      <td>
                        {ch.file_url ? (
                          <img
                            src={ch.file_url}
                            alt={ch.name}
                            width={34}
                            height={34}
                            className="rounded-pill object-fit-cover border"
                          />
                        ) : (
                          <div
                            className="rounded-pill bg-primary-subtle text-primary d-flex align-items-center justify-content-center fw-bold"
                            style={{ width: 34, height: 34, fontSize: 12 }}
                          >
                            {ch.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </td>
                      <td className="fw-semibold small">{ch.name}</td>
                      <td className="small text-muted">{ch.slug || "-"}</td>
                      <td>
                        <div className="form-check form-switch m-0">
                          <input
                            type="checkbox"
                            className="form-check-input cursor-pointer"
                            checked={Number(ch.status) === 1}
                            onChange={() => toggleChildStatus(ch, helpers.reload)}
                          />
                        </div>
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() =>
                              helpers.openEdit({
                                id: ch.id,
                                name: ch.name,
                                slug: ch.slug || "",
                                parent_id: row.id,
                                status: ch.status,
                                file_url: ch.file_url || "",
                              })
                            }
                            title="Edit Subcategory"
                          >
                            <i className="ph ph-pencil-simple" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => deleteChild(ch, helpers.reload)}
                            title="Delete Subcategory"
                          >
                            <i className="ph ph-trash" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      }}
    />
  );
}
