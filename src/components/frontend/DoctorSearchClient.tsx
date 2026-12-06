"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import PaginationBar from "@/components/shared/PaginationBar";
import { useI18n } from "@/components/shared/I18nContext";

export interface SearchHospital {
  _id: string;
  hospital_name: string;
  branches: Array<{
    _id: string;
    name: string;
    departments: Array<{ _id: string; name: string }>;
  }>;
}

export interface DoctorCardItem {
  _id: string;
  slug: string;
  name: string;
  title: string;
  qualification: string;
  specialty: string;
  fees: number;
  avg_rating?: number;
  review_count?: number;
  imageUrl: string;
  hospitalName?: string;
  branchName?: string;
}

const PAGE_SIZE = 10;

export default function DoctorSearchClient({
  hospitals,
  doctors,
  initialFilters,
  curCode = "NGN",
  basePath = "/find-doctor",
}: {
  hospitals: SearchHospital[];
  doctors: DoctorCardItem[];
  initialFilters: {
    hospital?: string;
    branch?: string;
    department?: string;
    name?: string;
    payment?: string;
    msg?: string;
  };
  curCode?: string;
  basePath?: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [hospitalId, setHospitalId] = useState(initialFilters.hospital || "");
  const [branchId, setBranchId] = useState(initialFilters.branch || "");
  const [departmentId, setDepartmentId] = useState(initialFilters.department || "");
  const [name, setName] = useState(initialFilters.name || "");
  const [page, setPage] = useState(1);
  const toastedPaymentRef = useRef<string | null>(null);

  useEffect(() => {
    setHospitalId(initialFilters.hospital || "");
    setBranchId(initialFilters.branch || "");
    setDepartmentId(initialFilters.department || "");
    setName(initialFilters.name || "");
    setPage(1);
  }, [
    initialFilters.hospital,
    initialFilters.branch,
    initialFilters.department,
    initialFilters.name,
  ]);

  useEffect(() => {
    const key = `${initialFilters.payment || ""}:${initialFilters.msg || ""}`;
    if (!initialFilters.payment || toastedPaymentRef.current === key) return;
    toastedPaymentRef.current = key;
    if (initialFilters.payment === "canceled") {
      toast.warning(initialFilters.msg || t("Payment was canceled."));
    } else if (initialFilters.payment === "failed" || initialFilters.payment === "error") {
      toast.error(initialFilters.msg || t("Payment could not be completed. Please try again."));
    }
  }, [initialFilters.payment, initialFilters.msg, t]);

  const branches = useMemo(() => {
    const h = hospitals.find((item) => item._id === hospitalId);
    return h?.branches || [];
  }, [hospitals, hospitalId]);

  const departments = useMemo(() => {
    const b = branches.find((item) => item._id === branchId);
    return b?.departments || [];
  }, [branches, branchId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (hospitalId) qs.set("hospital", hospitalId);
    if (branchId) qs.set("branch", branchId);
    if (departmentId) qs.set("department", departmentId);
    if (name.trim()) qs.set("name", name.trim());
    router.push(`${basePath}${qs.toString() ? `?${qs.toString()}` : ""}`);
  };

  const totalPages = Math.max(1, Math.ceil(doctors.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageDoctors = doctors.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <section className="find-parlour-section">
        <div className="banner-flotting-section pt-5">
          <div className="container">
            <div className="banner-flotting-item">
              <form className="banner-flotting-item-form" onSubmit={handleSearch}>
                <div className="flotting-item-inputdata">
                  <div className="form-group">
                    <select
                      className="form--control select2-basic"
                      name="hospital"
                      id="hospitalSelect"
                      value={hospitalId}
                      onChange={(e) => {
                        setHospitalId(e.target.value);
                        setBranchId("");
                        setDepartmentId("");
                      }}
                    >
                      <option value="">{t("Select Hospital")}</option>
                      {hospitals.map((h) => (
                        <option key={h._id} value={h._id}>
                          {h.hospital_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <select
                      className="form--control select2-basic"
                      name="branch"
                      id="branchSelect"
                      value={branchId}
                      onChange={(e) => {
                        setBranchId(e.target.value);
                        setDepartmentId("");
                      }}
                    >
                      <option value="">{t("Select Branch")}</option>
                      {branches.map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <select
                      className="form--control select2-basic"
                      name="department"
                      id="departmentSelect"
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                    >
                      <option value="">{t("Select Department")}</option>
                      {departments.map((d) => (
                        <option key={d._id} value={d._id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group dr-name">
                    <input
                      type="text"
                      className="form--control"
                      name="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t("Doctor Name or Specialty")}
                      spellCheck={false}
                    />
                    <i className="fas fa-user" />
                  </div>
                </div>
                <div className="form-group pt-3">
                  <button type="submit" className="btn--base search-btn w-100">
                    <i className="fas fa-search me-1" /> {t("Search")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>

      <section className="doctor-list-section pt-60 pb-80">
        <div className="container">
          <div className="row justify-content-center mb-20-none">
            {pageDoctors.length === 0 ? (
              <div className="col-xl-8">
                <div className="alert alert-primary alert-section-bg text-center">
                  {t("No Record Found!")}
                </div>
              </div>
            ) : (
              pageDoctors.map((dr) => (
                <div key={dr._id} className="col-lg-6 col-md-10 mb-20">
                  <div className="doctor-card">
                    <div className="doctor-thumb">
                      <Link href={`/doctor/${dr.slug}`}>
                        <img src={dr.imageUrl} alt={dr.name} />
                      </Link>
                    </div>
                    <div className="doctor-details">
                      <h4 className="title">
                        <Link href={`/doctor/${dr.slug}`} className="text-decoration-none text-reset">
                          <i className="las la-user" /> {dr.name}
                        </Link>
                      </h4>
                      <p>{dr.title}</p>
                      <strong>{dr.qualification}</strong>
                      <p>{`{ ${dr.specialty} }`}</p>
                      {Number(dr.review_count || 0) > 0 && (
                        <div className="d-flex align-items-center gap-1 small mb-2">
                          <i className="fas fa-star text-warning" />
                          <strong style={{ color: "#1E293B" }}>
                            {Number(dr.avg_rating || 0).toFixed(1)}
                          </strong>
                          <span className="text-muted">
                            ({dr.review_count} {Number(dr.review_count) === 1 ? t("review") : t("reviews")})
                          </span>
                        </div>
                      )}
                      {(dr.hospitalName || dr.fees > 0) && (
                        <p className="small text-muted mb-2">
                          {dr.hospitalName ? `${dr.hospitalName}` : ""}
                          {dr.branchName ? ` · ${dr.branchName}` : ""}
                          {dr.fees > 0 ? ` · ${dr.fees.toFixed(2)} ${curCode}` : ""}
                        </p>
                      )}
                      <div className="booking-btn d-flex flex-wrap gap-2">
                        <Link href={`/get-service/${dr.slug}`} className="btn--base btn">
                          {t("Book Now")}
                        </Link>
                        <Link
                          href={`/doctor/${dr.slug}`}
                          className="btn btn-outline-primary"
                          style={{
                            borderRadius: 6,
                            fontSize: 13,
                            fontWeight: 600,
                            display: "inline-flex",
                            alignItems: "center",
                            padding: "8px 14px",
                          }}
                        >
                          {t("View Profile")}
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <PaginationBar page={safePage} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </section>
    </>
  );
}
