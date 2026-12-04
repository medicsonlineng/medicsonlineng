import { Types } from "mongoose";
import { connectDB } from "@/lib/db/mongoose";
import { Branch, Doctor, Hospital } from "@/lib/models";
import { DEFAULT_DOCTORS, DEFAULT_SEARCH_HOSPITALS } from "@/lib/data/defaults";
import { getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import DoctorSearchClient, {
  DoctorCardItem,
  SearchHospital,
} from "@/components/frontend/DoctorSearchClient";

export const dynamic = "force-dynamic";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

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
    if (
      q &&
      !d.name.toLowerCase().includes(q) &&
      !d.specialty.toLowerCase().includes(q)
    ) {
      return false;
    }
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

export default async function UserFindDoctorPage({
  searchParams,
}: {
  searchParams: Promise<{
    hospital?: string;
    branch?: string;
    department?: string;
    name?: string;
    payment?: string;
    msg?: string;
  }>;
}) {
  const [sp, cur] = await Promise.all([searchParams, getDefaultCurrency()]);
  let hospitalsData: SearchHospital[] = [];
  let doctorsData: DoctorCardItem[] = [];
  let hasDbRecords = false;

  try {
    await connectDB();
    const [hospitals, branches, anyHospitalCount, anyDoctorCount] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null }).select("hospital_name").lean(),
      Branch.find({ status: true })
        .populate({ path: "department_ids", match: { status: true }, select: "name" })
        .lean(),
      Hospital.countDocuments({ deleted_at: null }),
      Doctor.countDocuments(),
    ]);

    if (anyHospitalCount > 0 || anyDoctorCount > 0) {
      hasDbRecords = true;
      const activeHospitalIds = hospitals.map((h) => h._id);
      const activeBranchIds = branches
        .filter((b) => activeHospitalIds.some((hid) => hid.toString() === b.hospital_id.toString()))
        .map((b) => b._id);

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
              } | null>
            )
              .filter((d): d is { _id: { toString: () => string }; name: string } => Boolean(d))
              .map((d) => ({ _id: d._id.toString(), name: d.name })),
          })),
      }));

      if (activeHospitalIds.length > 0 && activeBranchIds.length > 0) {
        const filter: Record<string, unknown> = {
          status: 1,
          hospital_id: { $in: activeHospitalIds },
          branch_id: { $in: activeBranchIds },
        };
        if (sp.hospital) {
          if (Types.ObjectId.isValid(sp.hospital)) filter.hospital_id = sp.hospital;
          else filter._id = null;
        }
        if (sp.branch) {
          if (Types.ObjectId.isValid(sp.branch)) filter.branch_id = sp.branch;
          else filter._id = null;
        }
        if (sp.department) {
          if (Types.ObjectId.isValid(sp.department)) filter.department_id = sp.department;
          else filter._id = null;
        }
        if (sp.name?.trim()) {
          const rx = { $regex: escapeRegExp(sp.name.trim()), $options: "i" };
          filter.$or = [{ name: rx }, { specialty: rx }, { title: rx }];
        }

        const docs = await Doctor.find(filter)
          .populate("hospital_id", "hospital_name")
          .populate("branch_id", "name")
          .sort({ createdAt: -1 })
          .lean();
        doctorsData = docs.map((d) => ({
          _id: d._id.toString(),
          slug: d.slug,
          name: d.name,
          title: d.title,
          qualification: d.qualification,
          specialty: d.specialty,
          fees: Number(d.fees || 0),
          imageUrl: getPublicAssetUrl(d.image, "doctor"),
          hospitalName: (d.hospital_id as { hospital_name?: string } | null)?.hospital_name,
          branchName: (d.branch_id as { name?: string } | null)?.name,
        }));
      }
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
      curCode={cur.code}
      basePath="/user/find-doctor"
    />
  );
}
