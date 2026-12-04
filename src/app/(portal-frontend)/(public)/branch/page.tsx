import Link from "next/link";
import { DEFAULT_BRANCHES } from "@/lib/data/defaults";
import { getPublicBranchCatalog } from "@/lib/data/site-data";
import { getTranslator } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function BranchPage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string }>;
}) {
  const [{ name }, { t }, catalog] = await Promise.all([
    searchParams,
    getTranslator(),
    getPublicBranchCatalog(),
  ]);
  type BranchCardItem = {
    _id: string;
    name: string;
    hospitalId?: string;
    hospitalName?: string;
    location?: string;
    departments?: string[];
  };

  const q = (name || "").trim().toLowerCase();
  const sourceBranches: BranchCardItem[] = catalog.hasAnyDb
    ? (catalog.branches as BranchCardItem[])
    : (DEFAULT_BRANCHES as BranchCardItem[]);

  const branches = sourceBranches.filter((b) => {
    if (!q) return true;
    const hay = [b.name, b.hospitalName, b.location, ...(b.departments || [])]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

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
