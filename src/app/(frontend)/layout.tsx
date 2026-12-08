import React from "react";
import { getHeaderFooterLayoutData } from "@/lib/frontend-data";
import { FrontendHeader } from "@/components/frontend/FrontendHeader";
import { FrontendFooter } from "@/components/frontend/FrontendFooter";
import { AutoLocationSync } from "@/components/common/AutoLocationSync";

export default async function FrontendLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const layoutData = await getHeaderFooterLayoutData();

  return (
    <>
      <link rel="stylesheet" href="/modules/frontend/style.css" />
      <AutoLocationSync />
      <FrontendHeader headerConfig={layoutData.headerConfig} />
      <main>{children}</main>
      <FrontendFooter
        footerConfig={layoutData.footerConfig}
        settings={layoutData.settings}
        pages={layoutData.pages}
        topServices={layoutData.topServices}
        topCategories={layoutData.topCategories}
      />
    </>
  );
}
