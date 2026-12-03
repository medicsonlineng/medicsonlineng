"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ADMIN_PERMISSION_ROUTES } from "@/lib/constants";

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

export default function AdminCarePage() {
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermRow[]>([]);
  const [tab, setTab] = useState<"admins" | "roles" | "permissions">("admins");

  // New Admin form
  const [firstname, setFirstname] = useState("");
  const [lastname, setLastname] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");

  // New Role form
  const [roleName, setRoleName] = useState("");

  // Permission editor
  const [permRoleId, setPermRoleId] = useState("");
  const [selectedRoutes, setSelectedRoutes] = useState<string[]>([]);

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
    toast.success("Admin created!");
    setFirstname(""); setLastname(""); setUsername(""); setEmail(""); setPassword("");
    load();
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

  return (
    <div className="table-area">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h5 className="title mb-0">Admin Care & RBAC</h5>
        <div className="btn-group">
          {(["admins", "roles", "permissions"] as const).map((t) => (
            <button key={t} type="button" className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab(t)}>
              {t.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {tab === "admins" && (
        <>
          <form onSubmit={createAdmin} className="row g-2 p-3 mb-4 bg-light rounded">
            <div className="col-md-2"><input className="form--control" required placeholder="First Name" value={firstname} onChange={(e) => setFirstname(e.target.value)} /></div>
            <div className="col-md-2"><input className="form--control" placeholder="Last Name" value={lastname} onChange={(e) => setLastname(e.target.value)} /></div>
            <div className="col-md-2"><input className="form--control" required placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} /></div>
            <div className="col-md-2"><input type="email" className="form--control" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="col-md-2"><input type="password" className="form--control" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            <div className="col-md-2">
              <select className="form--control" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
              </select>
            </div>
            <div className="col-12 mt-2"><button type="submit" className="btn--base">+ Add Admin</button></div>
          </form>

          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr><th>Name</th><th>Username</th><th>Email</th><th>Roles</th><th>Action</th></tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a._id}>
                    <td>{a.firstname} {a.lastname}</td>
                    <td>@{a.username}</td>
                    <td>{a.email}</td>
                    <td>{(a.role_ids || []).map((r) => r.name).join(", ")}</td>
                    <td>
                      <button type="button" className="btn btn-sm btn--danger" onClick={() => deleteAdmin(a._id)}>
                        <i className="las la-trash" />
                      </button>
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
          <form onSubmit={createRole} className="d-flex gap-2 mb-4">
            <input className="form--control" style={{ maxWidth: "300px" }} required placeholder="New Role Name" value={roleName} onChange={(e) => setRoleName(e.target.value)} />
            <button type="submit" className="btn--base">+ Add Role</button>
          </form>
          <ul className="list-group">
            {roles.map((r) => (
              <li key={r._id} className="list-group-item d-flex justify-content-between align-items-center">
                <strong>{r.name}</strong>
                {r.name !== "Super Admin" && (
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
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "permissions" && (
        <div>
          <div className="mb-3" style={{ maxWidth: "320px" }}>
            <label className="small fw-bold">Select Role</label>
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
    </div>
  );
}
