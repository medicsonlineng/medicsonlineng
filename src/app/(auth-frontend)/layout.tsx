export default function FrontendAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href="/modules/frontend/style.css" />
      {children}
    </>
  );
}
