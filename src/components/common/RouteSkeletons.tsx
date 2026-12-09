import React from "react";

export function FrontendListingSkeleton() {
  return (
    <div>
      <div className="iq-breadcrumb section-bg py-4">
        <div className="container">
          <div className="placeholder-glow d-flex align-items-center justify-content-between">
            <span className="placeholder rounded col-3" style={{ height: 28 }} />
            <span className="placeholder rounded col-2" style={{ height: 18 }} />
          </div>
        </div>
      </div>
      <section className="section-spacing">
        <div className="container">
          <div className="placeholder-glow mb-4 d-flex gap-3 flex-wrap">
            <span className="placeholder rounded col-4 col-md-3" style={{ height: 42 }} />
            <span className="placeholder rounded col-3 col-md-2" style={{ height: 42 }} />
            <span className="placeholder rounded col-3 col-md-2" style={{ height: 42 }} />
          </div>
          <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-3 row-cols-xl-4 g-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="col">
                <div className="services-card p-3 rounded h-100 placeholder-glow">
                  <span className="placeholder rounded w-100 d-block" style={{ height: 190 }} />
                  <span className="placeholder rounded col-8 mt-3 d-block" style={{ height: 20 }} />
                  <span className="placeholder rounded col-5 mt-2 d-block" style={{ height: 18 }} />
                  <span className="placeholder rounded col-12 mt-3 d-block" style={{ height: 44 }} />
                  <span className="placeholder rounded col-12 mt-3 d-block" style={{ height: 38 }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function FrontendDetailSkeleton() {
  return (
    <div>
      <div className="iq-breadcrumb section-bg py-4">
        <div className="container">
          <div className="placeholder-glow d-flex align-items-center justify-content-between">
            <span className="placeholder rounded col-4" style={{ height: 28 }} />
            <span className="placeholder rounded col-2" style={{ height: 18 }} />
          </div>
        </div>
      </div>
      <section className="section-spacing">
        <div className="container">
          <div className="row g-4 placeholder-glow">
            <div className="col-lg-5">
              <span className="placeholder rounded w-100 d-block" style={{ height: 340 }} />
            </div>
            <div className="col-lg-7">
              <div className="section-bg rounded p-4 h-100">
                <span className="placeholder rounded col-4 d-block mb-3" style={{ height: 24 }} />
                <span className="placeholder rounded col-7 d-block mb-3" style={{ height: 32 }} />
                <span className="placeholder rounded col-12 d-block mb-2" style={{ height: 16 }} />
                <span className="placeholder rounded col-10 d-block mb-4" style={{ height: 16 }} />
                <span className="placeholder rounded col-5 d-block" style={{ height: 46 }} />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function BackendPageSkeleton() {
  return (
    <div className="container-fluid py-3 placeholder-glow">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <span className="placeholder rounded d-block mb-2" style={{ width: 200, height: 26 }} />
          <span className="placeholder rounded d-block" style={{ width: 320, height: 14 }} />
        </div>
        <span className="placeholder rounded" style={{ width: 120, height: 36 }} />
      </div>
      <div className="card border-0 shadow-sm p-4">
        <div className="d-flex gap-2 mb-3">
          <span className="placeholder rounded col-3" style={{ height: 36 }} />
          <span className="placeholder rounded col-2" style={{ height: 36 }} />
        </div>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="py-2 border-bottom">
            <span className="placeholder rounded col-12 d-block" style={{ height: 24 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

