import React from "react";
import { notFound } from "next/navigation";
import { isDocsEnabled } from "@/api/config";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  if (!isDocsEnabled()) {
    notFound();
  }
  return <>{children}</>;
}
