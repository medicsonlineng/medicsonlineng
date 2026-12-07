import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { BackendShell } from "@/components/backend/BackendShell";

export default async function BackendAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/admin/login");
  }
  if (user.roles.length === 1 && user.roles[0] === "user") {
    redirect("/");
  }

  return (
    <>
      <link rel="stylesheet" href="/css/libs.min.css" />
      <link rel="stylesheet" href="/css/backend.css" />
      <link rel="stylesheet" href="/css/custom.css" />
      <link rel="stylesheet" href="/custom-css/dashboard.css" />
      <link rel="stylesheet" href="/css/customizer.css" />
      <BackendShell>{children}</BackendShell>
    </>
  );
}
