export const dynamic = "force-dynamic";

export default function PortalAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <link rel="stylesheet" href="/backend/css/fontawesome-all.min.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/bootstrap.min.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/line-awesome.min.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/animate.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/nice-select.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/style.css" precedence="admin" />
      <style>{`
        body, h1, h2, h3, h4, h5, h6, .nav-tabs .nav-link, .submit-btn {
          font-family: var(--font-karla), "Karla", sans-serif;
        }
      `}</style>
      {children}
    </>
  );
}
