import Link from "next/link";
import { connectDB } from "@/lib/db/mongoose";
import { Hospital, Investigation, InvestigationCategory } from "@/lib/models";
import { getDefaultCurrency } from "@/lib/data/site-data";
import { DEFAULT_INVESTIGATIONS } from "@/lib/data/defaults";
import { GlobalConst } from "@/lib/constants";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default async function InvestigationPage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string; category?: string; hospital?: string }>;
}) {
  const [{ name, category, hospital }, cur, { t }] = await Promise.all([
    searchParams,
    getDefaultCurrency(),
    getTranslator(),
  ]);

  let items: Array<{
    _id: string;
    name: string;
    hospitalId?: string;
    hospitalName?: string;
    regular_price: number;
    offer_price?: number | null;
    isHomeService?: boolean;
  }> = [];
  let hospitalList: Array<{ _id: string; hospital_name: string }> = [];
  let hasDbRecords = false;

  try {
    await connectDB();
    const filter: Record<string, unknown> = { status: true };
    if (hospital) filter.hospital_id = hospital;
    if (name?.trim()) {
      filter.name = { $regex: escapeRegExp(name.trim()), $options: "i" };
    }

    const [activeHospitals, cats, docs] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null }).select("hospital_name").sort({ hospital_name: 1 }).lean(),
      InvestigationCategory.find({ status: true }).lean(),
      Investigation.find(filter)
        .populate("hospital_id", "hospital_name")
        .populate("category_ids", "numeric_id name")
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    hospitalList = activeHospitals.map((h) => ({ _id: h._id.toString(), hospital_name: h.hospital_name }));
    const activeHospitalIdSet = new Set(activeHospitals.map((h) => h._id.toString()));
    const homeCatId = cats.find((c) => c.numeric_id === GlobalConst.HOME_SERVICE_CATEGORY_ID)?._id?.toString();
    const invCatId = cats.find((c) => c.numeric_id !== GlobalConst.HOME_SERVICE_CATEGORY_ID)?._id?.toString();

    if (docs.length > 0 || activeHospitals.length > 0 || (await Investigation.countDocuments()) > 0) {
      hasDbRecords = true;
    }

    const filteredDocs = docs.filter((d) => {
      const hospObj = d.hospital_id as { _id?: { toString: () => string } } | null;
      const hid = hospObj?._id?.toString();
      if (!hid || !activeHospitalIdSet.has(hid)) return false;
      const catArr = (d.category_ids as Array<{ _id?: { toString: () => string } }>) || [];
      if (category === "home-service" && homeCatId && !catArr.some((c) => c._id?.toString() === homeCatId)) {
        return false;
      }
      if (category === "investigation" && invCatId && !catArr.some((c) => c._id?.toString() === invCatId)) {
        return false;
      }
      return true;
    });

    if (filteredDocs.length > 0) {
      items = filteredDocs.map((d) => {
        const hospObj = d.hospital_id as { _id?: unknown; hospital_name?: string } | null;
        const catArr = (d.category_ids as Array<{ numeric_id?: number; name?: string }>) || [];
        return {
          _id: d._id.toString(),
          name: d.name,
          hospitalId: hospObj?._id ? String(hospObj._id) : undefined,
          hospitalName: hospObj?.hospital_name,
          regular_price: Number(d.regular_price || 0),
          offer_price: d.offer_price != null && Number(d.offer_price) > 0 ? Number(d.offer_price) : null,
          isHomeService: catArr.some((c) => c.numeric_id === GlobalConst.HOME_SERVICE_CATEGORY_ID),
        };
      });
    }
  } catch {
    // Fallback below
  }

  if (!hasDbRecords) {
    const q = (name || "").trim().toLowerCase();
    items = DEFAULT_INVESTIGATIONS.filter((d) => !q || d.name.toLowerCase().includes(q)).map((d) => ({
      ...d,
      isHomeService: true,
    }));
  }

  return (
    <>
      <section className="find-parlour-section">
        <section className="find-doctor-section pt-60">
          <div className="banner-flotting-section">
            <form className="banner-flotting-item-form" action="/investigation" method="GET">
              <div className="container">
                <div className="banner-flotting-item">
                  <div className="row mb-20-none justify-content-center align-items-center">
                    <div className="col-lg-4 col-md-6 mb-20">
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
                    <div className="col-lg-3 col-md-6 mb-20">
                      <select name="hospital" defaultValue={hospital || ""} className="form--control">
                        <option value="">{t("All Hospitals")}</option>
                        {hospitalList.map((h) => (
                          <option key={h._id} value={h._id}>{h.hospital_name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-lg-2 col-md-6 mb-20">
                      <select name="category" defaultValue={category || ""} className="form--control">
                        <option value="">{t("All Types")}</option>
                        <option value="home-service">{t("Home Service")}</option>
                        <option value="investigation">{t("Lab Investigation")}</option>
                      </select>
                    </div>
                    <div className="col-lg-3 col-md-6 mb-20">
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
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
            <div>
              <h3 className="title mb-1">{t("Available Investigations & Diagnostic Services")}</h3>
              <p className="text-muted small mb-0">
                {t("Compare laboratory pricing across verified hospitals or schedule doorstep sample collection.")}
              </p>
            </div>
            <Link href="/home-service" className="btn--base">
              <i className="las la-ambulance me-1" /> {t("Book Home Service")}
            </Link>
          </div>

          {items.length === 0 ? (
            <div className="alert alert-primary text-center">{t("No Record Found!")}</div>
          ) : (
            <div className="row mb-20-none justify-content-center">
              {items.map((item) => (
                <div key={item._id} className="col-lg-3 col-md-4 col-sm-6 mb-20">
                  <div className="investigation-item h-100 d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                        <h5 className="title text-uppercase mb-0">{item.name}</h5>
                        {item.isHomeService && (
                          <span className="badge bg-info text-dark" style={{ fontSize: "10px", flexShrink: 0 }}>
                            {t("Home Service")}
                          </span>
                        )}
                      </div>
                      {item.offer_price != null && item.offer_price > 0 ? (
                        <>
                          <span className="price">
                            {t("Price")}: {item.offer_price.toFixed(2)} {cur.code}
                          </span>{" "}
                          <span className="price-cut">
                            {item.regular_price.toFixed(2)} {cur.code}
                          </span>
                        </>
                      ) : (
                        <span className="price">
                          {t("Price")}: {item.regular_price.toFixed(2)} {cur.code}
                        </span>
                      )}
                      {item.hospitalName && (
                        <p className="small text-muted mt-2 mb-0">
                          <i className="las la-hospital me-1" />
                          {item.hospitalName}
                        </p>
                      )}
                    </div>

                    {item.isHomeService && (
                      <div className="mt-3 pt-2 border-top">
                        <Link
                          href={item.hospitalId ? `/home-service?hospital=${item.hospitalId}` : "/home-service"}
                          className="btn--base w-100 text-center"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                        >
                          <i className="las la-home me-1" /> {t("Book Home Visit")}
                        </Link>
                      </div>
                    )}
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
