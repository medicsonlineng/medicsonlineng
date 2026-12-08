import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser, clearAuthCache } from "@/lib/auth";
import { isStrictAdminRole } from "@/lib/rbac";
import { Role, Permission, RoleHasPermission, createWithAutoId } from "@/models";

export async function GET() {
  const session = await getSessionUser();
  if (!session || !isStrictAdminRole(session)) {
    return NextResponse.json({ status: false, message: "Forbidden: Super Admin access required." }, { status: 403 });
  }

  await connectDB();
  const [roles, permissions, mappings] = await Promise.all([
    Role.find({}).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    Permission.find({}).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    RoleHasPermission.find({}).lean<Array<{ role_id: number; permission_id: number }>>(),
  ]);

  const rolePermMap: Record<number, number[]> = {};
  for (const r of roles) rolePermMap[Number(r.id)] = [];
  for (const m of mappings) {
    const rid = Number(m.role_id);
    if (!rolePermMap[rid]) rolePermMap[rid] = [];
    rolePermMap[rid].push(Number(m.permission_id));
  }

  return NextResponse.json({
    status: true,
    roles: roles.map((r) => ({ id: Number(r.id), name: String(r.name), title: String(r.title || r.name) })),
    permissions: permissions.map((p) => ({
      id: Number(p.id),
      name: String(p.name),
      title: String(p.title || p.name),
      module: String(p.name).split("_").slice(1).join("_") || "general",
    })),
    rolePermMap,
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session || !session.roles.includes("admin")) {
    return NextResponse.json({ status: false, message: "Admin access required." }, { status: 403 });
  }

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "save_matrix");

  if (action === "create_role") {
    const name = String(body.name || "").trim().toLowerCase().replace(/\s+/g, "_");
    const title = String(body.title || body.name || "").trim();
    if (!name) return NextResponse.json({ status: false, message: "Role name required." }, { status: 422 });
    const role = await createWithAutoId(Role, "roles", { name, title, guard_name: "web", is_fixed: 0 });
    return NextResponse.json({ status: true, data: role, message: "Role created." });
  }

  if (action === "create_permission") {
    const name = String(body.name || "").trim().toLowerCase().replace(/\s+/g, "_");
    const title = String(body.title || body.name || "").trim();
    if (!name) return NextResponse.json({ status: false, message: "Permission name required." }, { status: 422 });
    const perm = await createWithAutoId(Permission, "permissions", { name, title, guard_name: "web", is_fixed: 0 });
    return NextResponse.json({ status: true, data: perm, message: "Permission created." });
  }

  if (action === "reset_permission") {
    const targetRoleId = Number(body.role_id || 0);
    if (!targetRoleId) {
      return NextResponse.json({ status: false, message: "role_id required." }, { status: 422 });
    }
    const targetRole = await Role.findOne({ id: targetRoleId }).lean<{ id: number; name: string }>();
    if (!targetRole) {
      return NextResponse.json({ status: false, message: "Role not found." }, { status: 404 });
    }
    if (targetRole.name === "admin") {
      return NextResponse.json({ status: false, message: "Super Admin permissions cannot be cleared." }, { status: 422 });
    }
    await RoleHasPermission.deleteMany({ role_id: targetRoleId });
    clearAuthCache();
    return NextResponse.json({ status: true, message: "Role permissions reset successfully." });
  }

  // Save role_has_permissions for a single role or all roles
  const roleId = Number(body.role_id || 0);
  const permissionIds: number[] = Array.isArray(body.permission_ids) ? body.permission_ids.map(Number) : [];
  if (!roleId) return NextResponse.json({ status: false, message: "role_id required." }, { status: 422 });

  await RoleHasPermission.deleteMany({ role_id: roleId });
  if (permissionIds.length > 0) {
    await RoleHasPermission.insertMany(
      permissionIds.map((pid) => ({ role_id: roleId, permission_id: pid }))
    );
  }
  clearAuthCache();

  return NextResponse.json({ status: true, message: "Role permissions updated successfully." });
}
