"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ADMIN_PERMISSION_ROUTES } from "@/lib/constants";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import AdminModal from "@/components/admin/AdminModal";

interface RoleRow {
  _id: string;
  name: string;
}

interface AdminRow {
  _id: string;
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  status: boolean;
  role_ids: RoleRow[];
}

interface PermRow {
  _id: string;
  admin_role_id?: { _id: string; name: string };
  permissions: Array<{ route: string }>;
}

function AdminCareInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab =
    tabParam === "roles" || tabParam === "permissions" || tabParam === "email-admins"
      ? tabParam
      : "admins";

  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermRow[]>([]);
  const [tab, setTab] = useState<"admins" | "roles" | "permissions" | "email-admins">(initialTab);

  // New Admin form
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");

  // Edit Admin
  const [editingAdmin, setEditingAdmin] = useState<{
    _id: string;
    firstname: string;
    lastname: string;
    roleId: string;
    status: boolean;
  } | null>(null);

  // Role form & edit
  const [roleName, setRoleName] = useState("");
  const [editRole, setEditRole] = useState<{ id: string; name: string } | null>(null);
  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [addRoleOpen, setAddRoleOpen] = useState(false);

  // Permission editor
  const [permRoleId, setPermRoleId] = useState("");
  const [selectedRoutes, setSelectedRoutes] = useState<string[]>([]);

  // Broadcast email to admins
  const [mailSubject, setMailSubject] = useState("");
  const [mailBody, setMailBody] = useState("");
  const [sendingMail, setSendingMail] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = () => {
    fetch("/api/admin/admins")
      .then((r) => r.json())
      .then((j) => {
        if (!j?.data) return;
        setAdmins(j.data.admins || []);
        const rs: RoleRow[] = j.data.roles || [];
        setRoles(rs);
        setPermissions(j.data.permissions || []);
        if (rs[0] && !roleId) setRoleId(rs[0]._id);
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "create", firstname, lastname, username, email, password, role_ids: roleId ? [roleId] : [] }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed.");
    toast.success("Admin created & credentials emailed!");
    setFirstname(""); setLastname(""); setUsername(""); setEmail(""); setPassword("");
    load();
  };

  const saveEditAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin) return;
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "update",
        id: editingAdmin._id,
        firstname: editingAdmin.firstname,
        lastname: editingAdmin.lastname,
        role_ids: editingAdmin.roleId ? [editingAdmin.roleId] : [],
        status: editingAdmin.status,
      }),
    });
    if (res.ok) {
      toast.success("Admin updated!");
      setEditingAdmin(null);
      load();
    } else toast.error("Failed to update admin.");
  };

  const toggleAdminStatus = async (a: AdminRow) => {
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "update",
        id: a._id,
        firstname: a.firstname,
        lastname: a.lastname,
        role_ids: (a.role_ids || []).map((r) => r._id),
        status: !a.status,
      }),
    });
    if (res.ok) {
      toast.success("Admin status updated.");
      load();
    }
  };

  const deleteAdmin = async (id: string) => {
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", id }),
    });
    const json = await res.json();
    if (res.ok) { toast.success("Admin removed."); load(); }
    else toast.error(json?.message?.error?.[0] || "Protected account.");
  };

  const createRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "role-create", name: roleName }),
    });
    if (res.ok) { toast.success("Role created!"); setRoleName(""); load(); }
  };

  const saveEditRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRole) return;
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "role-update", id: editRole.id, name: editRole.name }),
    });
    if (res.ok) {
      toast.success("Role updated!");
      setEditRole(null);
      load();
    }
  };

  const savePermissions = async () => {
    if (!permRoleId) return toast.error("Select a role first.");
    const r = roles.find((item) => item._id === permRoleId);
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "permission-save",
        admin_role_id: permRoleId,
        name: `${r?.name || "Role"} Permissions`,
        routes: selectedRoutes,
      }),
    });
    if (res.ok) {
      toast.success("Role permissions saved!");
      load();
    }
  };

  const sendEmailToAdmins = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingMail(true);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "bulk-mail", subject: mailSubject, message: mailBody }),
      });
      const json = await res.json();
      if (res.ok) {
        toast.success(json?.message?.success?.[0] || "Emails sent!");
        setMailSubject("");
        setMailBody("");
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to send.");
      }
    } finally {
      setSendingMail(false);
    }
  };

  return (
    <div className="table-area">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
        <h5 className="title mb-0">Admin Care &amp; RBAC</h5>
        <div className="btn-group flex-wrap">
          {([
            ["admins", "ALL ADMINS"],
            ["roles", "ROLES"],
            ["permissions", "PERMISSIONS"],
            ["email-admins", "EMAIL TO ADMINS"],
          ] as const).map(([key, label]) => (
            <button key={key} type="button" className={`btn btn-sm ${tab === key ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "admins" && (
        <>
          <div className="d-flex justify-content-end mb-3">
            <button type="button" className="btn btn-sm btn--base" onClick={() => setAddAdminOpen(true)}>
              + Add Admin
            </button>
          </div>

          <AdminModal open={addAdminOpen} onClose={() => setAddAdminOpen(false)} title="Add New Admin" size="lg">
            <form
              onSubmit={async (e) => {
                await createAdmin(e);
                setAddAdminOpen(false);
              }}
              className="row g-3"
            >
              <div className="col-md-6">
                <label className="small fw-bold mb-1">First Name *</label>
                <input className="form--control" required placeholder="First Name" value={firstname} onChange={(e) => setFirstname(e.target.value)} />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold mb-1">Last Name</label>
                <input className="form--control" placeholder="Last Name" value={lastname} onChange={(e) => setLastname(e.target.value)} />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold mb-1">Username *</label>
                <input className="form--control" required placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold mb-1">Email *</label>
                <input type="email" className="form--control" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold mb-1">Password *</label>
                <input type="password" className="form--control" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <div className="col-md-6">
                <label className="small fw-bold mb-1">Assign Role *</label>
                <select className="form--control" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                  {roles.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
                </select>
              </div>
              <div className="col-12 d-flex justify-content-end gap-2 pt-3 border-top">
                <button type="button" className="btn btn--secondary" onClick={() => setAddAdminOpen(false)}>Cancel</button>
                <button type="submit" className="btn--base">Add Admin</button>
              </div>
            </form>
          </AdminModal>

          <AdminModal open={Boolean(editingAdmin)} onClose={() => setEditingAdmin(null)} title="Edit Admin" size="md">
            {editingAdmin && (
              <form onSubmit={saveEditAdmin} className="row g-3">
                <div className="col-md-6">
                  <label className="small fw-bold mb-1">First Name *</label>
                  <input className="form--control" required value={editingAdmin.firstname} onChange={(e) => setEditingAdmin({ ...editingAdmin, firstname: e.target.value })} placeholder="First Name" />
                </div>
                <div className="col-md-6">
                  <label className="small fw-bold mb-1">Last Name</label>
                  <input className="form--control" value={editingAdmin.lastname} onChange={(e) => setEditingAdmin({ ...editingAdmin, lastname: e.target.value })} placeholder="Last Name" />
                </div>
                <div className="col-12">
                  <label className="small fw-bold mb-1">Role *</label>
                  <select className="form--control" value={editingAdmin.roleId} onChange={(e) => setEditingAdmin({ ...editingAdmin, roleId: e.target.value })}>
                    {roles.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
                  </select>
                </div>
                <div className="col-12 d-flex justify-content-end gap-2 pt-3 border-top">
                  <button type="button" className="btn btn--secondary" onClick={() => setEditingAdmin(null)}>Cancel</button>
                  <button type="submit" className="btn--base">Update Admin</button>
                </div>
              </form>
            )}
          </AdminModal>

          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr><th>Name</th><th>Username</th><th>Email</th><th>Roles</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a._id}>
                    <td>{a.firstname} {a.lastname}</td>
                    <td>@{a.username}</td>
                    <td>{a.email}</td>
                    <td>{(a.role_ids || []).map((r) => r.name).join(", ")}</td>
                    <td>
                      <SlidingSwitch checked={Boolean(a.status)} activeLabel="Active" inactiveLabel="Disabled" onChange={() => toggleAdminStatus(a)} />
                    </td>
                    <td>
                      <div className="d-flex gap-1">
                        <button
                          type="button"
                          className="btn btn-sm btn--base"
                          onClick={() =>
                            setEditingAdmin({
                              _id: a._id,
                              firstname: a.firstname,
                              lastname: a.lastname,
                              roleId: a.role_ids?.[0]?._id || roles[0]?._id || "",
                              status: Boolean(a.status),
                            })
                          }
                        >
                          <i className="las la-pencil-alt" />
                        </button>
                        <button type="button" className="btn btn-sm btn--danger" onClick={() => deleteAdmin(a._id)}>
                          <i className="las la-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "roles" && (
        <>
          <div className="d-flex justify-content-end mb-3">
            <button type="button" className="btn btn-sm btn--base" onClick={() => setAddRoleOpen(true)}>
              + Add Role
            </button>
          </div>
          <AdminModal open={addRoleOpen} onClose={() => setAddRoleOpen(false)} title="Add Admin Role" size="md">
            <form
              onSubmit={async (e) => {
                await createRole(e);
                setAddRoleOpen(false);
              }}
            >
              <div className="form-group mb-3">
                <label className="small fw-bold mb-1">Role Name *</label>
                <input className="form--control" required placeholder="e.g. Support Manager" value={roleName} onChange={(e) => setRoleName(e.target.value)} />
              </div>
              <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                <button type="button" className="btn btn--secondary" onClick={() => setAddRoleOpen(false)}>Cancel</button>
                <button type="submit" className="btn--base">Add Role</button>
              </div>
            </form>
          </AdminModal>
          <AdminModal open={Boolean(editRole)} onClose={() => setEditRole(null)} title="Edit Admin Role" size="md">
            {editRole && (
              <form onSubmit={saveEditRole}>
                <div className="form-group mb-3">
                  <label className="small fw-bold mb-1">Role Name *</label>
                  <input className="form--control" required value={editRole.name} onChange={(e) => setEditRole({ ...editRole, name: e.target.value })} />
                </div>
                <div className="d-flex justify-content-end gap-2 pt-3 border-top">
                  <button type="button" className="btn btn--secondary" onClick={() => setEditRole(null)}>Cancel</button>
                  <button type="submit" className="btn--base">Update Role</button>
                </div>
              </form>
            )}
          </AdminModal>
          <ul className="list-group">
            {roles.map((r) => (
              <li key={r._id} className="list-group-item d-flex justify-content-between align-items-center">
                <strong>{r.name}</strong>
                {r.name !== "Super Admin" && (
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn--base" onClick={() => setEditRole({ id: r._id, name: r.name })}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn--danger"
                      onClick={async () => {
                        await fetch("/api/admin/admins", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ op: "role-delete", id: r._id }),
                        });
                        load();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "permissions" && (
        <div>
          <div className="mb-3" style={{ maxWidth: "320px" }}>
            <label className="small fw-bold">Assign Permission Page / Task (Select Role)</label>
            <select
              className="form--control"
              value={permRoleId}
              onChange={(e) => {
                setPermRoleId(e.target.value);
                const existing = permissions.find((p) => p.admin_role_id?._id === e.target.value);
                setSelectedRoutes((existing?.permissions || []).map((x) => x.route));
              }}
            >
              <option value="">Choose Role</option>
              {roles.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
            </select>
          </div>

          <div className="row g-2 mb-4">
            {ADMIN_PERMISSION_ROUTES.map((item) => (
              <div key={item.route} className="col-md-4">
                <label className="d-flex align-items-center gap-2 border rounded p-2 small" style={{ cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={selectedRoutes.includes(item.route)}
                    onChange={() =>
                      setSelectedRoutes((prev) =>
                        prev.includes(item.route)
                          ? prev.filter((x) => x !== item.route)
                          : [...prev, item.route]
                      )
                    }
                  />
                  <span>{item.title}</span>
                </label>
              </div>
            ))}
          </div>
          <button type="button" className="btn--base" onClick={savePermissions}>
            Save Role Permissions
          </button>
        </div>
      )}

      {tab === "email-admins" && (
        <form onSubmit={sendEmailToAdmins} className="p-4 bg-light border rounded">
          <h6 className="mb-3">Email To All Admins</h6>
          <div className="mb-3">
            <label className="small fw-bold">Subject *</label>
            <input className="form--control" required placeholder="Subject..." value={mailSubject} onChange={(e) => setMailSubject(e.target.value)} />
          </div>
          <div className="mb-3">
            <label className="small fw-bold">Message *</label>
            <textarea className="form--control" rows={5} required placeholder="Write message to all admins..." value={mailBody} onChange={(e) => setMailBody(e.target.value)} />
          </div>
          <button type="submit" className="btn--base" disabled={sendingMail}>
            {sendingMail ? "Sending..." : "Send Email"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function AdminCarePage() {
  return (
    <Suspense fallback={<div className="p-4">Loading admin care...</div>}>
      <AdminCareInner />
    </Suspense>
  );
}
