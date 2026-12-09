"use client";

import React from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

interface ChildCat {
  id: number;
  name: string;
  slug?: string;
  status: number;
  file_url?: string;
}

export default function CategoriesAdminPage() {
  const toggleChildStatus = async (child: ChildCat, reload: () => void) => {
    const res = await fetch("/api/backend/crud/categories", {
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

  const deleteChild = async (child: ChildCat, reload: () => void) => {
    const confirm = await Swal.fire({
      title: `Delete "${child.name}"?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      confirmButtonText: "Yes, delete",
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/backend/crud/categories?id=${child.id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Subcategory removed.");
      reload();
    }
  };

  return (
    <KiviCrudModule
      resource="categories"
      title="Clinic Categories"
      subtitle="Manage medical categories, parent/sub-category hierarchy, featured flags, and icons."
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
          label: "Parent Category",
          type: "select",
          optionsResource: "parent-categories",
          optionLabelKey: "name",
        },
        {
          name: "featured",
          label: "Featured",
          type: "select",
          options: [
            { value: "1", label: "Featured Only" },
            { value: "0", label: "Non-Featured" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "name",
          label: "Category Name",
          render: (r, helpers) => {
            const children = Array.isArray(r.subcategories) ? (r.subcategories as ChildCat[]) : [];
            const subCount = Number(r.subcategory_count || children.length || 0);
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
                {Boolean(r.file_url) && (
                  <img
                    src={String(r.file_url)}
                    alt={String(r.name || "")}
                    width={40}
                    height={40}
                    className="rounded-pill object-fit-cover border flex-shrink-0"
                  />
                )}
                <div>
                  <div className="fw-semibold d-flex align-items-center gap-2">
                    <span>{String(r.name || "")}</span>
                    {subCount > 0 && (
                      <span className="badge bg-info-subtle text-info" style={{ fontSize: 11 }}>
                        {subCount} Sub
                      </span>
                    )}
                  </div>
                  {Boolean(r.slug) && <small className="text-muted font-size-11 d-block">{String(r.slug)}</small>}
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
        {
          key: "featured",
          label: "Featured",
          render: (r) =>
            Number(r.featured) === 1 ? (
              <span className="badge bg-success-subtle text-success">Yes</span>
            ) : (
              <span className="badge bg-secondary-subtle text-secondary">No</span>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "file_url", label: "Category Image", type: "file", filePreviewStyle: "circle", col: "col-12" },
        { name: "name", label: "Category Name", required: true, col: "col-md-6" },
        {
          name: "parent_id",
          label: "Parent Category",
          type: "select",
          optionsResource: "parent-categories",
          filterSelfId: true,
          col: "col-md-6",
        },
        { name: "slug", label: "Slug", col: "col-md-6" },
        { name: "featured", label: "Featured", type: "checkbox", defaultValue: 0, col: "col-md-6" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        {
          label: "Add Subcategory",
          icon: "ph ph-git-branch",
          className: "btn-outline-success",
          onClick: (row, _reload, helpers) => helpers?.openCreateWithPreset({ parent_id: Number(row.id) }),
        },
      ]}
      expandRowRender={(row, helpers) => {
        const children = Array.isArray(row.subcategories) ? (row.subcategories as ChildCat[]) : [];
        return (
          <div className="card border shadow-none mb-0">
            <div className="card-header bg-transparent py-2 px-3 d-flex justify-content-between align-items-center">
              <span className="fw-semibold small text-primary">
                Subcategories under {String(row.name)} ({children.length})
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
                          <img src={ch.file_url} alt={ch.name} width={34} height={34} className="rounded-pill object-fit-cover border" />
                        ) : (
                          <span className="badge bg-light text-dark">-</span>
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
                          >
                            <i className="ph ph-pencil-simple" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => deleteChild(ch, helpers.reload)}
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
