import Link from "next/link";
import { connectDB } from "@/lib/db/mongoose";
import { Branch, Hospital } from "@/lib/models";
import { DEFAULT_BRANCHES } from "@/lib/data/defaults";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default async function BranchPage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string }>;
}) {
  const [{ name }, { t }] = await Promise.all([searchParams, getTranslator()]);
  let branches: Array<{
    _id: string;
    name: string;
    hospitalId?: string;
    hospitalName?: string;
    location?: string;
    departments?: string[];
  }> = [];
  let hasDbRecords = false;

  try {
    await connectDB();
    const [activeHospitals, anyBranchCount] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null })
        .select("_id hospital_name address")
        .lean(),
      Branch.countDocuments(),
    ]);
    const activeHospitalIds = activeHospitals.map((h) => h._id);
    const totalCount = await Branch.countDocuments({
      status: true,
      ...(activeHospitalIds.length > 0 ? { hospital_id: { $in: activeHospitalIds } } : {}),
    });

    if (anyBranchCount > 0 || activeHospitals.length > 0) {
      hasDbRecords = true;
    }

    if (totalCount > 0 && activeHospitalIds.length > 0) {
      const filter: Record<string, unknown> = {
        status: true,
        hospital_id: { $in: activeHospitalIds },
      };
      const docs = await Branch.find(filter)
        .populate("hospital_id", "hospital_name address")
        .populate({ path: "department_ids", match: { status: true }, select: "name" })
        .sort({ createdAt: -1 })
        .lean();

      const q = (name || "").trim().toLowerCase();
      branches = docs
        .map((b) => {
          const hosp = b.hospital_id as {
            _id?: { toString: () => string };
            hospital_name?: string;
            address?: { city?: string; state?: string; country?: string; address?: string };
          } | null;
          const locParts = [
            hosp?.address?.address,
            hosp?.address?.city,
            hosp?.address?.state,
            hosp?.address?.country,
          ].filter(Boolean);
          const depts = (
            (b.department_ids || []) as unknown as Array<{ name?: string } | null>
          )
            .filter((d): d is { name: string } => Boolean(d?.name))
            .map((d) => d.name);
          return {
            _id: b._id.toString(),
            name: b.name,
            hospitalId: hosp?._id?.toString(),
            hospitalName: hosp?.hospital_name,
            location: locParts.join(", "),
            departments: depts,
          };
        })
        .filter((b) => {
          if (!q) return true;
          const hay = [b.name, b.hospitalName, b.location, ...(b.departments || [])]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });
    }
  } catch {
    // Fallback below
  }

  if (!hasDbRecords) {
    const q = (name || "").trim().toLowerCase();
    branches = DEFAULT_BRANCHES.filter((b) => !q || b.name.toLowerCase().includes(q));
  }

  return (
    <>
      <section className="find-parlour-section">
        <section className="find-doctor-section pt-60">
          <div className="banner-flotting-section">
            <form className="banner-flotting-item-form" action="/branch" method="GET">
              <div className="container">
                <div className="banner-flotting-item">
                  <div className="row mb-20-none justify-content-center">
                    <div className="col-lg-9 col-md-9 col-sm-8 mb-20">
                      <div className="search-investigation">
                        <input
                          type="text"
                          name="name"
                          defaultValue={name || ""}
                          className="form--control"
                          placeholder={t("Search branch, hospital, or city...")}
                        />
                      </div>
                    </div>
                    <div className="col-lg-3 col-md-3 col-sm-4 mb-20">
                      <div className="search-btn-area">
                        <button type="submit" className="btn--base search-btn w-100">
                          <i className="fas fa-search me-1" /> {t("Search")}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </section>
      </section>

      <section className="branch-item-area ptb-80">
        <div className="container">
          {branches.length === 0 ? (
            <div className="alert alert-primary text-center">{t("No Record Found!")}</div>
          ) : (
            <div className="row mb-20-none justify-content-center">
              {branches.map((br) => (
                <div key={br._id} className="col-xl-4 col-lg-4 col-md-6 col-sm-6 mb-50">
                  <Link
                    href={
                      br.hospitalId
                        ? `/find-doctor?hospital=${br.hospitalId}&branch=${br._id}`
                        : "/find-doctor"
                    }
                    className="d-block text-decoration-none h-100"
                  >
                    <div className="branch-item h-100">
                      <div className="icon-wrapper">
                        <div className="icon-area">
                          <i className="las la-hospital" />
                        </div>
                      </div>
                      <h4>{br.name}</h4>
                      {br.hospitalName && (
                        <p className="small text-muted mb-1">{br.hospitalName}</p>
                      )}
                      {br.location && (
                        <p className="small text-muted mb-1">
                          <i className="las la-map-marker me-1" />
                          {br.location}
                        </p>
                      )}
                      {br.departments && br.departments.length > 0 && (
                        <p className="small text--base mb-0">
                          {br.departments.slice(0, 3).join(" · ")}
                        </p>
                      )}
                    </div>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
