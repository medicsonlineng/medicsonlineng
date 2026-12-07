import React from "react";
import { SettingsWorkspace } from "@/components/backend/SettingsWorkspace";

export default async function SettingsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  return <SettingsWorkspace section={section} />;
}
