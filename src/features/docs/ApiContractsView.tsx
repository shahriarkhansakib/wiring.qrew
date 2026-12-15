"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import "@scalar/api-reference-react/style.css";
import { ensureMockReady } from "@/api/mock-ready";
import { Alert, Badge, PageHeader, Stack } from "@/components/ui";
import type { OpenApiLoadResult } from "@/lib/docs-assets";
import { useTheme } from "@/theme";
import styles from "./ApiContractsView.module.css";
import { useTerms } from "@/lib/terms";

const ScalarApiReference = dynamic(
  () => import("@scalar/api-reference-react").then((mod) => mod.ApiReferenceReact),
  {
    ssr: false,
    loading: () => (
      <div className={styles.scalarLoading}>Loading interactive OpenAPI explorer…</div>
    ),
  },
);

type MockWorkerStatus = "starting" | "ready" | "error";

export function ApiContractsView({ result }: { result: OpenApiLoadResult }) {
  const terms = useTerms();
  const { resolvedMode } = useTheme();
  const [mockStatus, setMockStatus] = useState<MockWorkerStatus>("starting");

  useEffect(() => {
    let cancelled = false;
    ensureMockReady()
      .then(() => {
        if (!cancelled) setMockStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setMockStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Stack direction="vertical" gap="5" className={styles.page}>
      <PageHeader
        title="API Contracts"
        badge={<Badge variant="accent">OpenAPI 3.1</Badge>}
        description={`Interactive /api/v1 specification generated from Zod 4 contracts in src/contracts/, including read-only QrewFlow & ${terms.Office} Config specs. Live Try-It-Out requests run against MSW.`}
      />

      {!result.ok ? (
        <Alert
          variant="warning"
          title="OpenAPI specification unavailable"
          description={`${result.reason} Run ${result.command} to generate it.`}
        />
      ) : (
        <>
          <div className={styles.metaRow}>
            <Badge variant="neutral">{result.endpointCount} endpoints</Badge>
            <Badge variant="neutral">{result.schemaCount} schemas</Badge>
            <Badge variant="neutral">{result.tagCount} tags</Badge>
            {mockStatus === "ready" ? (
              <Badge variant="success">MSW Try-It-Out ready</Badge>
            ) : mockStatus === "error" ? (
              <Badge variant="warning">MSW unavailable in this context</Badge>
            ) : (
              <Badge variant="info">Starting MSW worker…</Badge>
            )}
          </div>

          <div className={styles.scalarShell}>
            <ScalarApiReference
              configuration={{
                content: result.spec,
                forceDarkModeState: resolvedMode,
                hideDarkModeToggle: true,
                hideClientButton: true,
                theme: "default",
                defaultOpenAllTags: false,
              }}
            />
          </div>
        </>
      )}
    </Stack>
  );
}
