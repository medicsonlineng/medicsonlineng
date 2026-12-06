import Link from "next/link";
import { getDefaultCurrency, getPublicInvestigationCatalog } from "@/lib/data/site-data";
import { DEFAULT_INVESTIGATIONS } from "@/lib/data/defaults";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function InvestigationPage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string; category?: string; hospital?: string }>;
}) {
  const [{ name, category, hospital }, cur, { t }, catalog] = await Promise.all([
    searchParams,
    getDefaultCurrency(),
    getTranslator(),
    getPublicInvestigationCatalog(),
  ]);

  const hospitalList = catalog.hospitalList;
  const q = (name || "").trim().toLowerCase();

  type InvestigationItem = {
    _id: string;
    name: string;
    hospitalId?: string;
    hospitalName?: string;
    hospitalLocation?: string;
    branchNames?: string[];
    regular_price: number;
    offer_price?: number | null;
    isHomeService?: boolean;
  };

  const items: InvestigationItem[] = catalog.hasAnyDb
    ? catalog.items.filter((d) => {
        if (hospital && d.hospitalId !== hospital) return false;
        if (category === "home-service" && catalog.homeCatId && !d.categoryIds.includes(catalog.homeCatId)) {
          return false;
        }
        if (category === "investigation" && catalog.invCatId && !d.categoryIds.includes(catalog.invCatId)) {
          return false;
        }
        if (
          q &&
          !d.name.toLowerCase().includes(q) &&
          !(d.hospitalName || "").toLowerCase().includes(q) &&
          !(d.hospitalLocation || "").toLowerCase().includes(q) &&
          !(d.branchNames || []).some((b) => b.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
    : DEFAULT_INVESTIGATIONS.filter((d) => !q || d.name.toLowerCase().includes(q)).map((d) => ({
        ...d,
        hospitalName: d.hospital_name,
        hospitalLocation: "Lagos, Nigeria",
        branchNames: [],
        isHomeService: true,
      }));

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
                          <option key={h._id} value={h._id}>
                            {h.hospital_name}
                            {h.location ? ` — ${h.location}` : ""}
                          </option>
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
                        <p className="small text-muted mt-2 mb-1">
                          <i className="las la-hospital me-1" />
                          {item.hospitalName}
                        </p>
                      )}
                      {item.branchNames && item.branchNames.length > 0 && (
                        <p className="small text-muted mb-1">
                          <i className="las la-code-branch me-1" />
                          {item.branchNames.slice(0, 3).join(", ")}
                        </p>
                      )}
                      {item.hospitalLocation && (
                        <p className="small text-muted mb-0">
                          <i className="las la-map-marker me-1" />
                          {item.hospitalLocation}
                        </p>
                      )}
                    </div>

                    {item.isHomeService && (
                      <div className="mt-3 pt-2 border-top">
                        <Link
                          href={
                            item.hospitalId
                              ? `/home-service?hospital=${item.hospitalId}&investigation=${item._id}`
                              : "/home-service"
                          }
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
