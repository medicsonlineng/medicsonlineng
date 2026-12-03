export default function MaintenanceView({
  title,
  details,
}: {
  title: string;
  details: string;
}) {
  return (
    <section
      style={{
        minHeight: "100vh",
        backgroundColor: "#ffffff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
        textAlign: "center",
      }}
    >
      <div style={{ maxWidth: "640px", width: "100%" }}>
        <img
          src="/error-images/maintenance-mode.webp"
          alt="System Maintenance"
          style={{ maxWidth: "360px", width: "100%", marginBottom: "28px" }}
        />
        <h2 style={{ fontSize: "28px", fontWeight: 700, color: "#343a40", marginBottom: "14px" }}>
          {title}
        </h2>
        <div
          style={{ fontSize: "15px", color: "#6e768e", lineHeight: 1.7 }}
          dangerouslySetInnerHTML={{ __html: details }}
        />
      </div>
    </section>
  );
}
