import { connectDB } from "@/lib/db/mongoose";
import { HealthPackage } from "@/lib/models";
import { getDefaultCurrency } from "@/lib/data/site-data";
import { DEFAULT_HEALTH_PACKAGES } from "@/lib/data/defaults";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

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
    name: string;
    title: string;
    regular_price: number;
    offer_price?: number | null;
  }> = [];
  try {
    await connectDB();
    const filter: Record<string, unknown> = { status: true };
    if (name) filter.name = { $regex: name.trim(), $options: "i" };
    const docs = await HealthPackage.find(filter).sort({ createdAt: -1 }).lean();
    items = docs.map((d) => ({
      _id: d._id.toString(),
      name: d.name,
      title: d.title,
      regular_price: Number(d.regular_price || 0),
      offer_price: d.offer_price != null ? Number(d.offer_price) : null,
    }));
  } catch {
    // Fallback below
  }

  if (items.length === 0) {
    const q = (name || "").trim().toLowerCase();
    items = DEFAULT_HEALTH_PACKAGES.filter((d) => !q || d.name.toLowerCase().includes(q));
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
                <div key={pkg._id} className="col-lg-3 col-md-3 col-sm-6 mb-20">
                  <div className="investigation-item">
                    <h3 className="title">{pkg.name}</h3>
                    {pkg.offer_price != null ? (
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
                    <p>{pkg.title}</p>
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
