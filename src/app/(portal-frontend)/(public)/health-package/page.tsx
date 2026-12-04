import Link from "next/link";
import { v4 as uuidv4 } from "uuid";
import { connectDB } from "@/lib/db/mongoose";
import { HealthPackage, Hospital } from "@/lib/models";
import { getDefaultCurrency } from "@/lib/data/site-data";
import { DEFAULT_HEALTH_PACKAGES } from "@/lib/data/defaults";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default async function HealthPackagePage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string }>;
}) {
  const [{ name }, cur, { t }] = await Promise.all([
    searchParams,
    getDefaultCurrency(),
    getTranslator(),
  ]);
  let items: Array<{
    _id: string;
    uuid?: string;
    name: string;
    title: string;
    description?: string;
    hospitalName?: string;
    hospitalId?: string;
    regular_price: number;
    offer_price?: number | null;
  }> = [];
  let hasDbRecords = false;

  try {
    await connectDB();
    const filter: Record<string, unknown> = { status: true };
    if (name?.trim()) {
      const rx = { $regex: escapeRegExp(name.trim()), $options: "i" };
      filter.$or = [{ name: rx }, { title: rx }, { description: rx }];
    }

    const [activeHospitals, initialDocs] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null }).select("_id").lean(),
      HealthPackage.find(filter)
        .populate("hospital_id", "hospital_name")
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    const activeHospitalIds = activeHospitals.map((h) => h._id);
    const activeHospitalIdSet = new Set(activeHospitalIds.map((id) => id.toString()));
    let docs = initialDocs;

    // Seed starter health packages for the first active hospital when none exist yet
    if (activeHospitalIds.length > 0 && initialDocs.length === 0 && !name?.trim() && (await HealthPackage.countDocuments()) === 0) {
      await HealthPackage.insertMany(
        DEFAULT_HEALTH_PACKAGES.map((p) => ({
          hospital_id: activeHospitalIds[0],
          name: p.name,
          title: p.title,
          description: p.title,
          regular_price: p.regular_price,
          offer_price: p.offer_price,
          slug: p.slug,
          uuid: uuidv4(),
          status: true,
        }))
      ).catch(() => {});
      docs = await HealthPackage.find(filter)
        .populate("hospital_id", "hospital_name")
        .sort({ createdAt: -1 })
        .lean();
    }

    if (docs.length > 0 || activeHospitals.length > 0 || (await HealthPackage.countDocuments()) > 0) {
      hasDbRecords = true;
    }

    const filteredDocs = docs.filter((d) => {
      const hosp = d.hospital_id as { _id?: { toString: () => string } } | null;
      return hosp?._id ? activeHospitalIdSet.has(hosp._id.toString()) : false;
    });

    if (filteredDocs.length > 0) {
      items = filteredDocs.map((d) => {
        const hosp = d.hospital_id as { _id?: { toString: () => string }; hospital_name?: string } | null;
        return {
          _id: d._id.toString(),
          uuid: d.uuid,
          name: d.name,
          title: d.title,
          description: d.description || "",
          hospitalName: hosp?.hospital_name,
          hospitalId: hosp?._id?.toString(),
          regular_price: Number(d.regular_price || 0),
          offer_price: d.offer_price != null && Number(d.offer_price) > 0 ? Number(d.offer_price) : null,
        };
      });
    }
  } catch {
    // Fallback below
  }

  if (!hasDbRecords) {
    const q = (name || "").trim().toLowerCase();
    items = DEFAULT_HEALTH_PACKAGES.filter(
      (d) =>
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q)
    );
  }

  return (
    <>
      <section className="find-parlour-section">
        <section className="find-doctor-section pt-60">
          <div className="banner-flotting-section">
            <form className="banner-flotting-item-form" action="/health-package" method="GET">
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
                          placeholder={`${t("Search")}...`}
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

      <section className="investigation-item-area ptb-80">
        <div className="container">
          {items.length === 0 ? (
            <div className="alert alert-primary text-center">{t("No Record Found!")}</div>
          ) : (
            <div className="row mb-20-none justify-content-center">
              {items.map((pkg) => (
                <div key={pkg._id} className="col-lg-3 col-md-4 col-sm-6 mb-20">
                  <div className="investigation-item h-100 d-flex flex-column justify-content-between">
                    <div>
                      <h3 className="title">{pkg.name}</h3>
                      {pkg.offer_price != null && pkg.offer_price > 0 ? (
                        <>
                          <span className="price text--base">
                            <b>
                              {pkg.offer_price.toFixed(2)} {cur.code}
                            </b>
                          </span>{" "}
                          <span className="price-cut">
                            {pkg.regular_price.toFixed(2)} {cur.code}
                          </span>
                        </>
                      ) : (
                        <span className="price text--base">
                          <b>
                            {pkg.regular_price.toFixed(2)} {cur.code}
                          </b>
                        </span>
                      )}
                      <p className="mt-2 mb-1">{pkg.title}</p>
                      {pkg.description && (
                        <p className="small text-muted mb-2">{pkg.description}</p>
                      )}
                      {pkg.hospitalName && (
                        <p className="small text-muted mb-2">
                          <i className="las la-hospital me-1" />
                          {pkg.hospitalName}
                        </p>
                      )}
                    </div>
                    <div className="mt-3">
                      <Link
                        href={
                          pkg.uuid
                            ? `/health-package/book/${pkg.uuid}`
                            : pkg.hospitalId
                              ? `/find-doctor?hospital=${pkg.hospitalId}`
                              : "/find-doctor"
                        }
                        className="btn--base btn-sm w-100 text-center"
                        style={{ padding: "7px 14px", fontSize: "13px" }}
                      >
                        {t("Book Now")}
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
