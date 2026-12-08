import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/rbac";
import { uploadToR2, getSignedPrivateUrl, deleteFromR2 } from "@/lib/r2";
import { logActivity } from "@/lib/notifications";
import {
  ActivityLog,
  Media,
  User,
  Clinic,
  ClinicsService,
  Appointment,
  PatientEncounter,
  BillingRecord,
  Setting,
  FrontendSetting,
  Medicine,
  BedMaster,
  BedAllocation,
  createWithAutoId,
} from "@/models";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isSuperAdminRole(session)) {
    return NextResponse.json({ status: false, message: "Forbidden: Super Admin access required." }, { status: 403 });
  }

  await connectDB();
  const mode = request.nextUrl.searchParams.get("mode") || "backups";

  if (mode === "logs") {
    const logs = await ActivityLog.find({})
      .sort({ id: -1 })
      .limit(200)
      .lean<Array<Record<string, unknown>>>();
    return NextResponse.json({ status: true, data: logs });
  }

  const backups = await Media.find({
    model_type: "App\\Backup\\DatabaseSnapshot",
    collection_name: "db_backup",
  })
    .sort({ id: -1 })
    .lean<Array<Record<string, unknown>>>();

  const list = await Promise.all(
    backups.map(async (b) => {
      let key = "";
      try {
        const cp = JSON.parse(String(b.custom_properties || "{}"));
        key = String(cp.key || "");
      } catch {
        key = "";
      }
      const downloadUrl = key ? await getSignedPrivateUrl(key, 3600) : String(b.url || "");
      return {
        id: Number(b.id),
        name: String(b.name || b.file_name),
        size: Number(b.size || 0),
        key,
        download_url: downloadUrl,
        created_at: b.created_at,
      };
    })
  );

  return NextResponse.json({ status: true, data: list });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session || !session.roles.includes("admin")) {
    return NextResponse.json({ status: false, message: "Admin access required." }, { status: 403 });
  }

  await connectDB();
  const body = await request.json().catch(() => ({}));

  if (body.action === "delete" && body.id) {
    const rec = await Media.findOne({ id: Number(body.id) }).lean<Record<string, unknown>>();
    if (rec?.custom_properties) {
      try {
        const cp = JSON.parse(String(rec.custom_properties));
        if (cp.key) await deleteFromR2(String(cp.key), true);
      } catch {
        // ignore
      }
    }
    await Media.deleteOne({ id: Number(body.id) });
    return NextResponse.json({ status: true, message: "Backup deleted." });
  }

  // Generate comprehensive JSON snapshot of core MedicsOnline collections
  const [users, clinics, services, appointments, encounters, billings, settings, frontend, medicines, beds, allocs] =
    await Promise.all([
      User.find({}).lean(),
      Clinic.find({}).lean(),
      ClinicsService.find({}).lean(),
      Appointment.find({}).lean(),
      PatientEncounter.find({}).lean(),
      BillingRecord.find({}).lean(),
      Setting.find({}).lean(),
      FrontendSetting.find({}).lean(),
      Medicine.find({}).lean(),
      BedMaster.find({}).lean(),
      BedAllocation.find({}).lean(),
    ]);

  const snapshot = {
    app: "MedicsOnline",
    created_at: new Date().toISOString(),
    created_by: session.email,
    counts: {
      users: users.length,
      clinics: clinics.length,
      services: services.length,
      appointments: appointments.length,
      encounters: encounters.length,
      billings: billings.length,
      medicines: medicines.length,
      beds: beds.length,
    },
    collections: {
      users,
      clinics,
      services,
      appointments,
      encounters,
      billings,
      settings,
      frontend,
      medicines,
      beds,
      allocs,
    },
  };

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `medicsonline-backup-${stamp}.json`;
  const buffer = Buffer.from(JSON.stringify(snapshot, null, 2), "utf8");

  const uploaded = await uploadToR2({
    buffer,
    originalName: fileName,
    mimeType: "application/json",
    folder: "backups",
    isPrivate: true,
  });

  await createWithAutoId(Media, "media", {
    model_type: "App\\Backup\\DatabaseSnapshot",
    model_id: 1,
    collection_name: "db_backup",
    name: fileName,
    file_name: uploaded.fileName,
    mime_type: "application/json",
    disk: "r2_private",
    conversions_disk: "r2_private",
    size: uploaded.size,
    manipulations: "[]",
    custom_properties: JSON.stringify({ key: uploaded.key, bucket: uploaded.bucket }),
    generated_conversions: "[]",
    responsive_images: "[]",
    url: uploaded.url,
  });

  await logActivity({
    logName: "backups",
    event: "created",
    description: `Created database backup ${fileName} (${Math.round(uploaded.size / 1024)} KB)`,
    causerId: session.id,
  });

  return NextResponse.json({ status: true, message: `Backup "${fileName}" created & uploaded to Cloudflare R2!` });
}
