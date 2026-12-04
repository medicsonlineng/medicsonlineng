export default function RouteLoadingSkeleton({
  variant = "public",
}: {
  variant?: "public" | "portal" | "admin";
}) {
  const shimmerCss = `
    .dh-skel-block {
      display: block;
      border-radius: 8px;
      background: linear-gradient(90deg, #eef2f6 25%, #e2e8f0 50%, #eef2f6 75%);
      background-size: 200% 100%;
      animation: dhSkelShimmer 1.3s ease-in-out infinite;
    }
    @keyframes dhSkelShimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
  `;

  if (variant === "admin") {
    return (
      <div className="custom-card p-4 bg-white rounded">
        <style>{shimmerCss}</style>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <span className="dh-skel-block" style={{ width: "32%", height: "24px" }} />
          <span className="dh-skel-block" style={{ width: "16%", height: "32px" }} />
        </div>
        <div className="row g-3 mb-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="col-md-3 col-sm-6">
              <div className="p-3 border rounded">
                <span className="dh-skel-block mb-2" style={{ width: "60%", height: "14px" }} />
                <span className="dh-skel-block" style={{ width: "38%", height: "22px" }} />
              </div>
            </div>
          ))}
        </div>
        <span className="dh-skel-block" style={{ width: "100%", height: "220px" }} />
      </div>
    );
  }

  if (variant === "portal") {
    return (
      <div className="pt-3">
        <style>{shimmerCss}</style>
        <div className="row mb-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="col-xxl-3 col-xl-4 col-md-4 col-sm-6 mb-3">
              <div className="bg-white rounded p-4 border shadow-sm">
                <span className="dh-skel-block mb-2" style={{ width: "68%", height: "14px" }} />
                <span className="dh-skel-block" style={{ width: "42%", height: "24px" }} />
              </div>
            </div>
          ))}
        </div>
        <div className="bg-white rounded p-4 border shadow-sm">
          <span className="dh-skel-block mb-3" style={{ width: "30%", height: "20px" }} />
          <span className="dh-skel-block" style={{ width: "100%", height: "240px" }} />
        </div>
      </div>
    );
  }

  return (
    <section className="ptb-80">
      <style>{shimmerCss}</style>
      <div className="container">
        <span className="dh-skel-block mb-3" style={{ width: "22%", height: "18px" }} />
        <span className="dh-skel-block mb-4" style={{ width: "54%", height: "34px" }} />
        <div className="row">
          {[1, 2, 3].map((i) => (
            <div key={i} className="col-lg-4 col-md-6 mb-4">
              <div className="bg-white rounded p-4 border shadow-sm">
                <span className="dh-skel-block mb-3" style={{ width: "100%", height: "140px" }} />
                <span className="dh-skel-block mb-2" style={{ width: "70%", height: "16px" }} />
                <span className="dh-skel-block" style={{ width: "45%", height: "14px" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
