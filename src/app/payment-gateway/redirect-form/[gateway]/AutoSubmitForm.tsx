"use client";

import { useEffect, useRef } from "react";

export default function AutoSubmitForm({
  actionUrl,
  method,
  fields,
}: {
  actionUrl: string;
  method: string;
  fields: Record<string, string>;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    formRef.current?.submit();
  }, []);

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <p>Redirecting to payment gateway...</p>
      <form ref={formRef} action={actionUrl} method={method}>
        {Object.entries(fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
      </form>
    </div>
  );
}
