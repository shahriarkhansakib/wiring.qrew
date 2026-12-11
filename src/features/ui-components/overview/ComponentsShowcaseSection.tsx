"use client";

import React, { useState } from "react";
import { ButtonsAndFormsShowcase } from "./ButtonsAndFormsShowcase";
import { NavigationAndOverlaysShowcase } from "./NavigationAndOverlaysShowcase";
import { SurfacesAndDataShowcase } from "./SurfacesAndDataShowcase";

export function ComponentsShowcaseSection() {
  const [auditEnabled, setAuditEnabled] = useState(true);

  return (
    <>
      <ButtonsAndFormsShowcase auditEnabled={auditEnabled} onAuditChange={setAuditEnabled} />
      <SurfacesAndDataShowcase />
      <NavigationAndOverlaysShowcase auditEnabled={auditEnabled} onAuditChange={setAuditEnabled} />
    </>
  );
}
