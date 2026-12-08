import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";

// Load .env.local from project root
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

import { connectDB, syncSequence } from "../src/lib/db";
import { uploadToR2 } from "../src/lib/r2";
import { MEDICS_LEGAL_PAGES, MEDICS_HELPLINE, MEDICS_SUPPORT_EMAIL } from "../src/lib/legal-pages";
import { MODELS_BY_TABLE, Plugin, Currency, BedType, BedMaster, MedicineCategory, MedicineForm, Manufacturer, SupplierType, Supplier, Medicine, Blog } from "../src/models";

const KIVI_ROOT =
  process.env.KIVICARE_SOURCE_PATH ||
  "C:\\Users\\TAWAAB\\Videos\\kivicare-191\\codecanyon-53137285-kivicare-complete-clinic-management-system-laravel-flutter\\Admin Panel\\kivicare-laravel-web-1.9.1";

const SQL_PATH =
  process.env.KIVICARE_SQL_PATH ||
  "C:\\Users\\TAWAAB\\Videos\\kivicare-191\\codecanyon-53137285-kivicare-complete-clinic-management-system-laravel-flutter\\Admin Panel\\Database\\kivicare_main.sql";

const FRESH_TABLES = new Set([
  "roles",
  "permissions",
  "role_has_permissions",
  "settings",
  "frontend_settings",
  "constants",
  "notification_templates",
  "notification_template_content_mapping",
  "pages",
  "faqs",
  "taxes",
  "commissions",
  "currencies",
  "bodychart_setting",
  "countries",
  "states",
  "cities",
  "plugins",
  "system_service_category",
]);

function brandSwap(val: unknown): unknown {
  if (typeof val !== "string") return val;
  return val
    .replace(/KiviCare/g, "MedicsOnline")
    .replace(/Kivicare/g, "MedicsOnline")
    .replace(/kivicare\.com/gi, "medicsonline.ng")
    .replace(/kivicare/g, "MedicsOnline");
}

function parseSqlValuesBlock(body: string, cols: string[]): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  let i = 0;
  const len = body.length;

  while (i < len) {
    while (i < len && body[i] !== "(") i++;
    if (i >= len) break;
    i++; // skip '('
    const vals: unknown[] = [];

    while (i < len) {
      while (i < len && /\s/.test(body[i])) i++;
      if (body[i] === ")") {
        i++;
        break;
      }
      if (body[i] === "'") {
        i++;
        let str = "";
        while (i < len) {
          if (body[i] === "\\" && i + 1 < len) {
            const nxt = body[i + 1];
            if (nxt === "n") str += "\n";
            else if (nxt === "r") str += "\r";
            else if (nxt === "t") str += "\t";
            else str += nxt;
            i += 2;
          } else if (body[i] === "'" && body[i + 1] === "'") {
            str += "'";
            i += 2;
          } else if (body[i] === "'") {
            i++;
            break;
          } else {
            str += body[i++];
          }
        }
        vals.push(str);
      } else {
        let tok = "";
        while (i < len && body[i] !== "," && body[i] !== ")") {
          tok += body[i++];
        }
        tok = tok.trim();
        if (tok === "NULL" || tok === "null") {
          vals.push(null);
        } else if (/^-?\d+(\.\d+)?$/.test(tok)) {
          vals.push(Number(tok));
        } else {
          vals.push(tok);
        }
      }
      while (i < len && /\s/.test(body[i])) i++;
      if (body[i] === ",") i++;
    }

    const row: Record<string, unknown> = {};
    for (let idx = 0; idx < cols.length; idx++) {
      const col = cols[idx];
      let v = vals[idx] ?? null;
      if ((col === "created_at" || col === "updated_at" || col === "deleted_at") && typeof v === "string") {
        const d = new Date(v.replace(" ", "T") + "Z");
        v = isNaN(d.getTime()) ? null : d;
      }
      row[col] = v;
    }
    rows.push(row);
  }
  return rows;
}

function buildFileIndex(rootDir: string): Map<string, string> {
  const index = new Map<string, string>();
  function walk(d: string) {
    if (!fs.existsSync(d)) return;
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        const lower = entry.name.toLowerCase();
        if (!index.has(lower)) index.set(lower, full);
        const base = path.parse(lower).name;
        if (!index.has(base)) index.set(base, full);
      }
    }
  }
  walk(rootDir);
  return index;
}

function mimeFromExt(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".pdf": "application/pdf",
  };
  return map[ext] || "application/octet-stream";
}

async function main() {
  const modeArg = process.argv.find((a) => a.startsWith("--mode="))?.split("=")[1] || "demo";
  const isDemo = modeArg !== "fresh";
  console.log(`\n=== MedicsOnline (KiviCare v1.9.1) SQL → MongoDB Seeder [mode=${modeArg}] ===`);

  if (!fs.existsSync(SQL_PATH)) {
    throw new Error(`SQL dump not found at ${SQL_PATH}`);
  }

  await connectDB();
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB connection db unavailable");

  // 1. Clean drop of ALL existing collections (removes legacy DoctorHub collections cleanly)
  const existingCols = await db.listCollections().toArray();
  console.log(`Dropping ${existingCols.length} existing collections in MongoDB...`);
  for (const c of existingCols) {
    if (c.name.startsWith("system.")) continue;
    await db.dropCollection(c.name).catch(() => {});
  }

  // 2. Parse SQL dump INSERT INTO statements
  console.log(`Reading SQL dump (${(fs.statSync(SQL_PATH).size / 1024 / 1024).toFixed(2)} MB)...`);
  const sql = fs.readFileSync(SQL_PATH, "utf8");
  const insertRegex = /INSERT INTO\s+`([^`]+)`\s*\(([^)]+)\)\s*VALUES\s*([\s\S]*?);(?=\r?\n|$)/g;

  const groupedRows: Record<string, Record<string, unknown>[]> = {};
  let match: RegExpExecArray | null;
  while ((match = insertRegex.exec(sql)) !== null) {
    const tbl = match[1];
    if (!MODELS_BY_TABLE[tbl]) continue;
    if (!isDemo && !FRESH_TABLES.has(tbl) && tbl !== "users" && tbl !== "model_has_roles") continue;
    const cols = match[2].split(",").map((c) => c.trim().replace(/`/g, ""));
    const parsed = parseSqlValuesBlock(match[3], cols);
    if (!groupedRows[tbl]) groupedRows[tbl] = [];
    groupedRows[tbl].push(...parsed);
  }

  // Filter fresh-mode users to Super Admin only
  if (!isDemo && groupedRows.users) {
    groupedRows.users = groupedRows.users.filter((u) => Number(u.id) === 1 || u.user_type === "admin");
    if (groupedRows.model_has_roles) {
      const adminIds = new Set(groupedRows.users.map((u) => Number(u.id)));
      groupedRows.model_has_roles = groupedRows.model_has_roles.filter((r) =>
        adminIds.has(Number(r.model_id))
      );
    }
  }

  // Normalize user emails to @medicsonline.ng
  if (groupedRows.users) {
    for (const u of groupedRows.users) {
      if (typeof u.email === "string") {
        u.email = u.email
          .replace(/^john@gmail\.com$/i, "patient@medicsonline.ng")
          .replace(/@kivicare\.com$/i, "@medicsonline.ng")
          .replace(/@gmail\.com$/i, "@medicsonline.ng");
      }
    }
  }

  // 3. Apply MedicsOnline branding rewrites to settings, frontend_settings, pages, faqs, notification templates
  if (groupedRows.settings) {
    const seenSettings = new Map<string, Record<string, unknown>>();
    for (const row of groupedRows.settings) {
      const name = String(row.name || "");
      if (name === "short_description" || name === "inquriy_email" || name === "app_name") {
        row.val = brandSwap(row.val);
      }
      if (name === "is_multi_vendor") {
        // Keep seeded setting value (0 or 1; admin can toggle anytime)
      }
      seenSettings.set(name, row);
    }
    // Ensure core MedicsOnline branding & logo settings are explicitly present
    const now = new Date();
    const forcedSettings: Array<[string, string, string]> = [
      ["app_name", "MedicsOnline", "bussiness"],
      ["logo", "/img/logo/logo.webp", "bussiness"],
      ["mini_logo", "/img/logo/mini_logo.webp", "bussiness"],
      ["dark_logo", "/img/logo/dark_logo.webp", "bussiness"],
      ["dark_mini_logo", "/img/logo/dark_mini_logo.webp", "bussiness"],
      ["favicon", "/img/logo/favicon.webp", "bussiness"],
      ["site_description", "MedicsOnline Complete Clinic Management System", "bussiness"],
      ["inquriy_email", MEDICS_SUPPORT_EMAIL, "bussiness"],
      ["helpline_number", MEDICS_HELPLINE, "bussiness"],
      ["is_multi_vendor", "1", "module_settings"],
      ["is_cancellation_charge", "1", "cancellation_charge"],
      ["cancellation_type", "percentage", "cancellation_charge"],
      ["cancellation_charge", "10", "cancellation_charge"],
      ["cancellation_charge_hours", "24", "cancellation_charge"],
      ["patient_app_play_store", "#", "app_config"],
      ["patient_app_app_store", "#", "app_config"],
      ["clinicadmin_app_play_store", "#", "app_config"],
      ["clinicadmin_app_app_store", "#", "app_config"],
      ["customer_app_play_store", "#", "app_config"],
      ["customer_app_app_store", "#", "app_config"],
      ["doctor_app_play_store", "#", "app_config"],
      ["doctor_app_app_store", "#", "app_config"],
    ];
    let nextSid = Math.max(0, ...groupedRows.settings.map((r) => Number(r.id || 0))) + 1;
    for (const [name, val, type] of forcedSettings) {
      if (seenSettings.has(name)) {
        seenSettings.get(name)!.val = val;
      } else {
        seenSettings.set(name, {
          id: nextSid++,
          name,
          val,
          type,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        });
      }
    }
    groupedRows.settings = Array.from(seenSettings.values());
  }

  for (const tbl of ["frontend_settings", "pages", "faqs", "notification_template_content_mapping"]) {
    if (!groupedRows[tbl]) continue;
    for (const row of groupedRows[tbl]) {
      for (const k of Object.keys(row)) {
        if (typeof row[k] === "string") {
          row[k] = brandSwap(row[k]);
        }
      }
    }
  }

  // Override seeded `pages` with clean MedicsOnline Nigeria legal & support copy
  if (groupedRows.pages) {
    const pageBySlug = new Map(MEDICS_LEGAL_PAGES.map((p) => [p.slug, p]));
    for (const row of groupedRows.pages) {
      const rep = pageBySlug.get(String(row.slug || ""));
      if (rep) {
        row.name = rep.name;
        row.description = rep.description;
        row.sequence = rep.sequence;
        row.status = 1;
      }
    }
  }

  // 4. Upload demo media to Cloudflare R2 (R2_PUBLIC_BUCKET) & attach `url` to `media` rows
  if (isDemo && groupedRows.media && groupedRows.media.length > 0) {
    console.log(`Indexing KiviCare dummy-images for ${groupedRows.media.length} media rows...`);
    const fileIdx = buildFileIndex(path.join(KIVI_ROOT, "public", "dummy-images"));
    const imgIdx = buildFileIndex(path.join(KIVI_ROOT, "public", "img"));
    const uploadedCache = new Map<string, string>();
    const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
    let uploadedCount = 0;

    // Upload unique local matches in batches of 8
    const mediaRows = groupedRows.media;
    const toUpload: Array<{ localPath: string; r2Key: string }> = [];
    const seenKeys = new Set<string>();

    for (const row of mediaRows) {
      const fileName = String(row.file_name || "");
      const name = String(row.name || "");
      const localPath =
        fileIdx.get(fileName.toLowerCase()) ||
        fileIdx.get(name.toLowerCase()) ||
        imgIdx.get(fileName.toLowerCase()) ||
        null;

      if (localPath) {
        const cleanKey = `kivicare/seed-media/${path.basename(localPath)}`;
        row.url = publicBase ? `${publicBase}/${cleanKey}` : `/img/default.webp`;
        if (!seenKeys.has(cleanKey)) {
          seenKeys.add(cleanKey);
          toUpload.push({ localPath, r2Key: cleanKey });
        }
      } else {
        // Fallback to clean local KiviCare UI images based on collection/model
        const mt = String(row.model_type || "");
        if (mt.includes("User") || mt.includes("Doctor")) row.url = "/img/avatar/avatar.webp";
        else if (mt.includes("Clinic")) row.url = "/img/frontend/clinic-default.webp";
        else row.url = "/img/default.webp";
      }
    }

    if (process.env.R2_ACCESS_KEY_ID && process.env.R2_PUBLIC_BUCKET && toUpload.length > 0) {
      console.log(`Uploading ${toUpload.length} unique media files to Cloudflare R2 (${process.env.R2_PUBLIC_BUCKET})...`);
      const BATCH = 10;
      for (let i = 0; i < toUpload.length; i += BATCH) {
        const slice = toUpload.slice(i, i + BATCH);
        await Promise.all(
          slice.map(async ({ localPath, r2Key }) => {
            try {
              const buf = fs.readFileSync(localPath);
              const res = await uploadToR2({
                buffer: buf,
                originalName: path.basename(localPath),
                mimeType: mimeFromExt(localPath),
                explicitKey: r2Key,
                isPrivate: false,
              });
              uploadedCache.set(r2Key, res.url);
              uploadedCount++;
            } catch (err) {
              console.warn(`  R2 upload skipped for ${r2Key}:`, (err as Error).message);
            }
          })
        );
      }
      console.log(`Uploaded ${uploadedCount}/${toUpload.length} media assets to Cloudflare R2.`);
    }
  }

  // 5. Bulk insert every table in batches (cities has 47,940 rows -> batch 5000)
  let totalInserted = 0;
  for (const [tbl, rows] of Object.entries(groupedRows)) {
    if (!rows.length) continue;
    const Model = MODELS_BY_TABLE[tbl];
    const CHUNK = 5000;
    for (let i = 0; i < rows.length; i += CHUNK) {
      await Model.collection.insertMany(rows.slice(i, i + CHUNK), { ordered: false });
    }
    const maxId = rows.reduce((m, r) => Math.max(m, Number(r.id || 0)), 0);
    if (maxId > 0) await syncSequence(tbl, maxId);
    totalInserted += rows.length;
    console.log(`  Seeded ${tbl.padEnd(42)} : ${rows.length} rows`);
  }

  // 6. Seed additional essential KiviCare v1.9.1 runtime records (Pharma plugin active, NGN currency option, sample Beds/Pharma/Blogs in demo mode)
  const now = new Date();
  await Plugin.collection.insertOne({
    id: 1,
    plugin_name: "pharma",
    name: "Pharma",
    description: "Complete Pharmacy, Medicine Inventory, Suppliers, Purchase Orders & Prescription Billing Addon",
    version: "1.9.1",
    status: 1,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });
  await syncSequence("plugins", 1);

  // Prioritize Nigerian Naira (NGN / ₦) as default primary currency (USD kept available in Settings -> Currency)
  await Currency.updateMany({}, { $set: { is_primary: 0 } });
  const existingNgn = await Currency.findOne({ currency_code: "NGN" });
  if (existingNgn) {
    await Currency.updateOne({ _id: existingNgn._id }, { $set: { is_primary: 1, currency_symbol: "₦", updated_at: now } });
  } else {
    const curCount = await Currency.countDocuments();
    await Currency.collection.insertOne({
      id: curCount + 1,
      currency_name: "Nigerian Naira",
      currency_symbol: "₦",
      currency_code: "NGN",
      is_primary: 1,
      currency_position: "left",
      no_of_decimal: 2,
      thousand_separator: ",",
      decimal_separator: ".",
      created_at: now,
      updated_at: now,
      deleted_at: null,
    });
    await syncSequence("currencies", curCount + 1);
  }

  if (isDemo) {
    // Seed Bed Types & Bed Master so Bed Management & Live Bed Status work immediately
    const existingBeds = await BedType.countDocuments();
    if (existingBeds === 0) {
      await BedType.collection.insertMany([
        { id: 1, type: "General Ward", description: "Standard multi-patient recovery ward", created_at: now, updated_at: now, deleted_at: null },
        { id: 2, type: "ICU", description: "Intensive Care Unit with 24/7 monitoring", created_at: now, updated_at: now, deleted_at: null },
        { id: 3, type: "Private Suite", description: "Private room with dedicated care", created_at: now, updated_at: now, deleted_at: null },
        { id: 4, type: "Maternity", description: "Obstetrics and neonatal care suite", created_at: now, updated_at: now, deleted_at: null },
      ]);
      await syncSequence("bed_type", 4);

      await BedMaster.collection.insertMany([
        { id: 1, bed: "GW-101", bed_type_id: 1, charges: 25000, capacity: 1, description: "Window bed, Ward A", status: 1, is_under_maintenance: 0, clinic_id: 1, clinic_admin_id: 3, created_at: now, updated_at: now, deleted_at: null },
        { id: 2, bed: "GW-102", bed_type_id: 1, charges: 25000, capacity: 1, description: "Standard bed, Ward A", status: 1, is_under_maintenance: 0, clinic_id: 1, clinic_admin_id: 3, created_at: now, updated_at: now, deleted_at: null },
        { id: 3, bed: "ICU-201", bed_type_id: 2, charges: 180000, capacity: 1, description: "Ventilator equipped ICU bay", status: 1, is_under_maintenance: 0, clinic_id: 1, clinic_admin_id: 3, created_at: now, updated_at: now, deleted_at: null },
        { id: 4, bed: "PS-301", bed_type_id: 3, charges: 75000, capacity: 1, description: "Executive private suite", status: 1, is_under_maintenance: 0, clinic_id: 1, clinic_admin_id: 3, created_at: now, updated_at: now, deleted_at: null },
        { id: 5, bed: "MAT-401", bed_type_id: 4, charges: 45000, capacity: 1, description: "Maternity care room", status: 1, is_under_maintenance: 1, clinic_id: 1, clinic_admin_id: 3, created_at: now, updated_at: now, deleted_at: null },
      ]);
      await syncSequence("bed_master", 5);
    }

    // Seed Pharma categories, forms, manufacturers, suppliers, and medicines so Pharma module is rich immediately
    const existingMeds = await Medicine.countDocuments();
    if (existingMeds === 0) {
      await MedicineCategory.collection.insertMany([
        { id: 1, name: "Antibiotics", status: 1, created_at: now, updated_at: now },
        { id: 2, name: "Analgesics", status: 1, created_at: now, updated_at: now },
        { id: 3, name: "Cardiovascular", status: 1, created_at: now, updated_at: now },
        { id: 4, name: "Vitamins & Supplements", status: 1, created_at: now, updated_at: now },
      ]);
      await syncSequence("medicine_categories", 4);

      await MedicineForm.collection.insertMany([
        { id: 1, name: "Tablet", status: 1, created_at: now, updated_at: now },
        { id: 2, name: "Capsule", status: 1, created_at: now, updated_at: now },
        { id: 3, name: "Syrup", status: 1, created_at: now, updated_at: now },
        { id: 4, name: "Injection", status: 1, created_at: now, updated_at: now },
      ]);
      await syncSequence("medicine_forms", 4);

      await Manufacturer.collection.insertMany([
        { id: 1, name: "Pfizer Healthcare", status: 1, created_at: now, updated_at: now },
        { id: 2, name: "Novartis Pharma", status: 1, created_at: now, updated_at: now },
        { id: 3, name: "GSK Pharmaceuticals", status: 1, created_at: now, updated_at: now },
      ]);
      await syncSequence("manufacturers", 3);

      await SupplierType.collection.insertMany([
        { id: 1, name: "Wholesale Distributor", status: 1, created_at: now, updated_at: now },
        { id: 2, name: "Direct Manufacturer", status: 1, created_at: now, updated_at: now },
      ]);
      await syncSequence("supplier_types", 2);

      await Supplier.collection.insertMany([
        { id: 1, first_name: "Fidson", last_name: "MedSupply NG", email: "orders@fidsonmed.medicsonline.ng", contact_number: "+234 809 111 4000", supplier_type_id: 1, payment_terms: "Net 30", pharma_id: 5, status: 1, created_at: now, updated_at: now, deleted_at: null },
        { id: 2, first_name: "Emzor", last_name: "Pharma Direct", email: "supply@emzordirect.medicsonline.ng", contact_number: "+234 803 222 5000", supplier_type_id: 2, payment_terms: "Net 15", pharma_id: 5, status: 1, created_at: now, updated_at: now, deleted_at: null },
      ]);
      await syncSequence("suppliers", 2);

      const futureDate = "2028-12-31";
      const soonDate = "2026-01-01";
      await Medicine.collection.insertMany([
        { id: 1, name: "Amoxicillin 500mg", dosage: "500mg", category_id: 1, form_id: 2, manufacturer_id: 3, supplier_id: 1, pharma_id: 5, clinic_id: 1, batch_no: "AMX-2026-01", expiry_date: futureDate, quntity: 250, re_order_level: 30, purchase_price: 2200, selling_price: 3500, is_inclusive_tax: 0, note: "Take after meals", status: 1, created_at: now, updated_at: now, deleted_at: null },
        { id: 2, name: "Paracetamol 500mg", dosage: "500mg", category_id: 2, form_id: 1, manufacturer_id: 3, supplier_id: 1, pharma_id: 5, clinic_id: 1, batch_no: "PCM-2026-04", expiry_date: futureDate, quntity: 500, re_order_level: 50, purchase_price: 650, selling_price: 1200, is_inclusive_tax: 0, note: "Fever & pain relief", status: 1, created_at: now, updated_at: now, deleted_at: null },
        { id: 3, name: "Atorvastatin 20mg", dosage: "20mg", category_id: 3, form_id: 1, manufacturer_id: 1, supplier_id: 2, pharma_id: 5, clinic_id: 1, batch_no: "ATR-2026-09", expiry_date: futureDate, quntity: 18, re_order_level: 25, purchase_price: 5800, selling_price: 8500, is_inclusive_tax: 0, note: "Low stock sample", status: 1, created_at: now, updated_at: now, deleted_at: null },
        { id: 4, name: "Vitamin D3 Syrup", dosage: "100ml", category_id: 4, form_id: 3, manufacturer_id: 2, supplier_id: 2, pharma_id: 5, clinic_id: 1, batch_no: "VTD-2025-02", expiry_date: soonDate, quntity: 12, re_order_level: 10, purchase_price: 3400, selling_price: 5200, is_inclusive_tax: 0, note: "Expired sample batch", status: 1, created_at: now, updated_at: now, deleted_at: null },
      ]);
      await syncSequence("medicines", 4);
    }

    // Seed Health Blogs if empty so Landing Page Section 9 & /blogs look complete
    const existingBlogs = await Blog.countDocuments();
    if (existingBlogs === 0) {
      await Blog.collection.insertMany([
        {
          id: 1,
          title: "5 Preventive Health Screenings Every Adult Should Schedule Annually",
          author_id: 1,
          tags: "Preventive Care,Wellness,Checkup",
          total_views: 142,
          description:
            "<p>Annual preventive health screenings detect silent conditions like hypertension, diabetes, and cholesterol imbalances years before symptoms appear. Book a quick wellness screening with MedicsOnline clinics near you.</p>",
          status: 1,
          image: "/img/frontend/blog-detail-img.jpeg",
          created_at: now,
          updated_at: now,
          deleted_at: null,
        },
        {
          id: 2,
          title: "Telemedicine vs. In-Clinic Visits: Choosing the Right Care Option",
          author_id: 1,
          tags: "Telemedicine,Online Consult,Doctors",
          total_views: 98,
          description:
            "<p>Video consultations save travel time for follow-ups, prescription refills, and initial symptom triage, while in-clinic visits remain essential for physical exams and diagnostic imaging.</p>",
          status: 1,
          image: "/img/frontend/service-detail-img.jpeg",
          created_at: now,
          updated_at: now,
          deleted_at: null,
        },
        {
          id: 3,
          title: "Understanding Digital Prescriptions & Pharmacy Pickup Workflows",
          author_id: 1,
          tags: "Pharmacy,Prescriptions,Health Tech",
          total_views: 76,
          description:
            "<p>With MedicsOnline integrated encounters and pharmacy dispensing, your doctor sends digital prescriptions directly to the clinic pharmacy with real-time stock verification and transparent billing.</p>",
          status: 1,
          image: "/img/frontend/doctor-img.jpeg",
          created_at: now,
          updated_at: now,
          deleted_at: null,
        },
      ]);
      await syncSequence("blogs", 3);
    }
  }

  // 7. Ensure common featured Nigerian categories & showcase CMS defaults
  const ClinicsCategoryModel = MODELS_BY_TABLE.clinics_categories;
  const FrontendSettingModel = MODELS_BY_TABLE.frontend_settings;
  if (ClinicsCategoryModel) {
    const ngFeaturedCats = [
      { id: 20, slug: "immunisation-child-wellness", name: "Immunisation & Child Wellness", description: "NPI childhood vaccines, yellow fever immunisation cards, and paediatric growth clinics across Nigeria." },
      { id: 21, slug: "diagnostics-lab-tests", name: "Diagnostics & Lab Tests", description: "Full blood count, malaria/Widal panels, kidney & liver function tests, urinalysis, and pre-employment screening." },
      { id: 22, slug: "hypertension-diabetes-care", name: "Hypertension & Diabetes Care", description: "Routine blood pressure monitoring, HbA1c sugar control, ECG screening, and chronic disease management." },
      { id: 23, slug: "sickle-cell-haematology", name: "Sickle Cell & Haematology", description: "Genotype screening, hydroxyurea monitoring, crisis prevention, and specialist haematology consultations." },
      { id: 24, slug: "antenatal-maternity", name: "Antenatal & Maternity", description: "Antenatal clinic visits, obstetric ultrasound scans, safe delivery packages, and postnatal maternal care." },
      { id: 25, slug: "malaria-typhoid-care", name: "Malaria & Typhoid Care", description: "Rapid malaria parasite testing, Widal fever workup, and prompt ACT or IV clinical treatment across Nigeria." },
    ];
    for (const c of ngFeaturedCats) {
      await ClinicsCategoryModel.updateOne(
        { id: c.id },
        {
          $set: { ...c, parent_id: null, status: 1, featured: 1, updated_at: now, deleted_at: null },
          $setOnInsert: { created_at: now, created_by: 1, updated_by: 1, deleted_by: null },
        },
        { upsert: true }
      );
    }
    await syncSequence("clinics_categories", 25);
  }
  if (FrontendSettingModel) {
    await FrontendSettingModel.updateOne(
      { key: "section_2" },
      {
        $set: {
          value: JSON.stringify({
            section_2: 1,
            title: "Category",
            subtitle: "Popular Nigerian Specialties",
            category_id: ["25", "24", "23", "22", "21"],
          }),
          updated_at: now,
        },
      }
    );
    await FrontendSettingModel.updateOne(
      { key: "footer-setting" },
      {
        $set: {
          value: JSON.stringify({
            footer_setting: 1,
            enable_quick_link: 1,
            enable_top_service: 1,
            service_id: ["1", "2", "3"],
            enable_top_category: 1,
            category_id: ["25", "24", "23", "22", "21", "20"],
          }),
          updated_at: now,
        },
      }
    );
  }

  console.log(`\n✅ Seeding complete! Total SQL rows imported: ${totalInserted}`);
  console.log("Demo Accounts (all use MedicsOnline default password '12345678'):");
  console.log("  - Admin       : admin@medicsonline.ng");
  console.log("  - Demo Admin  : demo@medicsonline.ng");
  console.log("  - Clinic Admin: vendor@medicsonline.ng");
  console.log("  - Pharma      : pharma@medicsonline.ng");
  console.log("  - Patient     : patient@medicsonline.ng (Email OTP in demo = 123456)");
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
