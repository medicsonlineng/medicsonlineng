import { connectDB } from "@/lib/db/mongoose";
import { Branch } from "@/lib/models";
import { DEFAULT_BRANCHES } from "@/lib/data/defaults";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function BranchPage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string }>;
}) {
  const [{ name }, { t }] = await Promise.all([searchParams, getTranslator()]);
  let branches: Array<{ _id: string; name: string }> = [];
  try {
    await connectDB();
    const filter: Record<string, unknown> = { status: true };
    if (name) filter.name = { $regex: name.trim(), $options: "i" };
    const docs = await Branch.find(filter).sort({ createdAt: -1 }).lean();
    branches = docs.map((b) => ({ _id: b._id.toString(), name: b.name }));
  } catch {
    // Fallback below
  }

  if (branches.length === 0) {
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

      <section className="branch-item-area ptb-80">
        <div className="container">
          {branches.length === 0 ? (
            <div className="alert alert-primary text-center">{t("No Record Found!")}</div>
          ) : (
            <div className="row mb-20-none justify-content-center">
              {branches.map((br) => (
                <div key={br._id} className="col-xl-4 col-lg-4 col-md-6 col-sm-6 mb-50">
                  <div className="branch-item">
                    <div className="icon-wrapper">
                      <div className="icon-area">
                        <i className="las la-hospital" />
                      </div>
                    </div>
                    <h4>{br.name}</h4>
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
