import { DEFAULT_DOCTORS, DEFAULT_SEARCH_HOSPITALS } from "@/lib/data/defaults";
import { getDefaultCurrency, getPublicDoctorCatalog } from "@/lib/data/site-data";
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

export default async function FindDoctorPage({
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
  const [sp, cur, catalog] = await Promise.all([
    searchParams,
    getDefaultCurrency(),
    getPublicDoctorCatalog(),
  ]);
  let hospitalsData: SearchHospital[] = [];
  let doctorsData: DoctorCardItem[] = [];

  if (catalog.hasAnyDb) {
    const rawHospitals = catalog.hospitals as Array<{
      _id: string;
      hospital_name: string;
      location?: string;
    }>;
    const rawBranches = catalog.branches as Array<{
      _id: string;
      name: string;
      hospital_id: string;
      department_ids?: Array<{ _id: string; name: string } | null>;
    }>;
    const activeHospitalIdSet = new Set(rawHospitals.map((h) => String(h._id)));
    const activeBranchIdSet = new Set(
      rawBranches
        .filter((b) => activeHospitalIdSet.has(String(b.hospital_id)))
        .map((b) => String(b._id))
    );

    hospitalsData = rawHospitals.map((h) => ({
      _id: String(h._id),
      hospital_name: h.hospital_name,
      location: h.location || "",
      branches: rawBranches
        .filter((b) => String(b.hospital_id) === String(h._id))
        .map((b) => ({
          _id: String(b._id),
          name: b.name,
          departments: (b.department_ids || [])
            .filter((d): d is { _id: string; name: string } => Boolean(d && d._id))
            .map((d) => ({ _id: String(d._id), name: d.name })),
        })),
    }));

    const q = sp.name?.trim().toLowerCase() || "";
    doctorsData = catalog.doctors
      .filter((d) => {
        if (!activeHospitalIdSet.has(d.hospital_id) || !activeBranchIdSet.has(d.branch_id)) {
          return false;
        }
        if (sp.hospital && d.hospital_id !== sp.hospital) return false;
        if (sp.branch && d.branch_id !== sp.branch) return false;
        if (sp.department && d.department_id !== sp.department) return false;
        if (
          q &&
          !d.name.toLowerCase().includes(q) &&
          !d.specialty.toLowerCase().includes(q) &&
          !d.title.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((d) => ({
        _id: d._id,
        slug: d.slug,
        name: d.name,
        title: d.title,
        qualification: d.qualification,
        specialty: d.specialty,
        fees: d.fees,
        imageUrl: d.imageUrl,
        hospitalName: d.hospitalName || undefined,
        hospitalLocation: (d as { hospitalLocation?: string }).hospitalLocation || undefined,
        branchName: d.branchName || undefined,
      }));
  } else {
    hospitalsData = DEFAULT_SEARCH_HOSPITALS;
    doctorsData = filterFallbackDoctors(sp);
  }

  return (
    <DoctorSearchClient
      hospitals={hospitalsData}
      doctors={doctorsData}
      initialFilters={sp}
      curCode={cur.code}
    />
  );
}
