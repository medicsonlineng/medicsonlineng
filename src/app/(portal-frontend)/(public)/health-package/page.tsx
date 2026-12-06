import Link from "next/link";
import { getDefaultCurrency, getPublicHealthPackageCatalog } from "@/lib/data/site-data";
import { DEFAULT_HEALTH_PACKAGES } from "@/lib/data/defaults";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function HealthPackagePage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string }>;
}) {
  const [{ name }, cur, { t }, catalog] = await Promise.all([
    searchParams,
    getDefaultCurrency(),
    getTranslator(),
    getPublicHealthPackageCatalog(),
  ]);
  const q = (name || "").trim().toLowerCase();
  const sourceItems = (catalog.hasAnyDb ? catalog.items : DEFAULT_HEALTH_PACKAGES) as Array<{
    _id: string;
    uuid?: string;
    name: string;
    title: string;
    description?: string;
    hospitalName?: string;
    hospitalLocation?: string;
    branchNames?: string[];
    hospitalId?: string;
    regular_price: number;
    offer_price?: number | null;
  }>;

  const items = sourceItems.filter(
    (d) =>
      !q ||
      d.name.toLowerCase().includes(q) ||
      d.title.toLowerCase().includes(q) ||
      (d.description || "").toLowerCase().includes(q) ||
      (d.hospitalName || "").toLowerCase().includes(q) ||
      (d.hospitalLocation || "").toLowerCase().includes(q) ||
      (d.branchNames || []).some((b) => b.toLowerCase().includes(q))
  );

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
                        <p className="small text-muted mb-1">
                          <i className="las la-hospital me-1" />
                          {pkg.hospitalName}
                        </p>
                      )}
                      {pkg.branchNames && pkg.branchNames.length > 0 && (
                        <p className="small text-muted mb-1">
                          <i className="las la-code-branch me-1" />
                          {pkg.branchNames.slice(0, 3).join(", ")}
                        </p>
                      )}
                      {pkg.hospitalLocation && (
                        <p className="small text-muted mb-2">
                          <i className="las la-map-marker me-1" />
                          {pkg.hospitalLocation}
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
