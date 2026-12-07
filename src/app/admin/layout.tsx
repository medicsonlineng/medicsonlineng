export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href="/css/libs.min.css" />
      <link rel="stylesheet" href="/css/backend.css" />
      <link rel="stylesheet" href="/css/custom.css" />
      {children}
    </>
  );
}
