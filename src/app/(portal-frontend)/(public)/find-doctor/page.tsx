import { connectDB } from "@/lib/db/mongoose";
import { Branch, Doctor, Hospital } from "@/lib/models";
import { DEFAULT_DOCTORS, DEFAULT_SEARCH_HOSPITALS } from "@/lib/data/defaults";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import DoctorSearchClient, {
  DoctorCardItem,
  SearchHospital,
} from "@/components/frontend/DoctorSearchClient";

export const dynamic = "force-dynamic";

function filterFallbackDoctors(sp: {
  hospital?: string;
  branch?: string;
  department?: string;
  name?: string;
}): DoctorCardItem[] {
  const q = sp.name?.trim().toLowerCase() || "";
  return DEFAULT_DOCTORS.filter((d) => {
    if (sp.hospital && d.hospital_id !== sp.hospital) return false;
    if (sp.branch && d.branch_id !== sp.branch) return false;
    if (sp.department && d.department_id !== sp.department) return false;
    if (q && !d.name.toLowerCase().includes(q)) return false;
    return true;
  }).map((d) => ({
    _id: d._id,
    slug: d.slug,
    name: d.name,
    title: d.title,
    qualification: d.qualification,
    specialty: d.specialty,
    fees: d.fees,
    imageUrl: getPublicAssetUrl(d.image, "doctor"),
  }));
}

export default async function FindDoctorPage({
  searchParams,
}: {
  searchParams: Promise<{
    hospital?: string;
    branch?: string;
    department?: string;
    name?: string;
  }>;
}) {
  const sp = await searchParams;
  let hospitalsData: SearchHospital[] = [];
  let doctorsData: DoctorCardItem[] = [];
  let hasDbRecords = false;

  try {
    await connectDB();
    const [hospitals, branches, totalActiveDoctors] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null }).select("hospital_name").lean(),
      Branch.find({ status: true }).populate("department_ids", "name").lean(),
      Doctor.countDocuments({ status: 1 }),
    ]);

    if (hospitals.length > 0 || totalActiveDoctors > 0) {
      hasDbRecords = true;
      hospitalsData = hospitals.map((h) => ({
        _id: h._id.toString(),
        hospital_name: h.hospital_name,
        branches: branches
          .filter((b) => b.hospital_id.toString() === h._id.toString())
          .map((b) => ({
            _id: b._id.toString(),
            name: b.name,
            departments: (
              (b.department_ids || []) as unknown as Array<{
                _id: { toString: () => string };
                name: string;
              }>
            ).map((d) => ({ _id: d._id.toString(), name: d.name })),
          })),
      }));

      // Fixed Laravel search bug: each filter works independently + always enforces status: 1
      const filter: Record<string, unknown> = { status: 1 };
      if (sp.hospital) filter.hospital_id = sp.hospital;
      if (sp.branch) filter.branch_id = sp.branch;
      if (sp.department) filter.department_id = sp.department;
      if (sp.name) filter.name = { $regex: sp.name.trim(), $options: "i" };

      const docs = await Doctor.find(filter).sort({ createdAt: -1 }).lean();
      doctorsData = docs.map((d) => ({
        _id: d._id.toString(),
        slug: d.slug,
        name: d.name,
        title: d.title,
        qualification: d.qualification,
        specialty: d.specialty,
        fees: Number(d.fees || 0),
        imageUrl: getPublicAssetUrl(d.image, "doctor"),
      }));
    }
  } catch {
    // Fall back to seeded demo doctors below
  }

  if (!hasDbRecords) {
    hospitalsData = DEFAULT_SEARCH_HOSPITALS;
    doctorsData = filterFallbackDoctors(sp);
  }

  return (
    <DoctorSearchClient
      hospitals={hospitalsData}
      doctors={doctorsData}
      initialFilters={sp}
    />
  );
}
