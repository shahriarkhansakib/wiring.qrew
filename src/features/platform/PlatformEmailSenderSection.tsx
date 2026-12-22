"use client";

import React, { useState } from "react";
import {
  isApiError,
  useCheckPlatformEmailSender,
  useConfigurePlatformEmailSender,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Badge, Button, Input, Section, Stack, type BadgeVariant } from "@/components/ui";
import type { EmailSenderStatus, PlatformEmailSenderDto } from "@/contracts";
import styles from "./PlatformTenantDomainsTab.module.css";

interface PlatformEmailSenderSectionProps {
  readonly tenantId: string;
  readonly emailSender: PlatformEmailSenderDto;
  readonly canManage: boolean;
}

function senderBadgeVariant(status: EmailSenderStatus): BadgeVariant {
  if (status === "verified") return "success";
  if (status === "failing") return "danger";
  if (status === "pending") return "warning";
  return "neutral";
}

export function PlatformEmailSenderSection({
  tenantId,
  emailSender,
  canManage,
}: PlatformEmailSenderSectionProps) {
  const { showToast } = useUiFeedback();
  const [domainInput, setDomainInput] = useState(emailSender.domain ?? "");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const configureMutation = useConfigurePlatformEmailSender(tenantId);
  const checkMutation = useCheckPlatformEmailSender(tenantId);

  async function handleConfigure(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    const trimmed = domainInput.trim();
    if (!trimmed) {
      setErrorMessage("Enter a sender domain such as example.com.");
      return;
    }
    setErrorMessage(null);
    try {
      await configureMutation.mutateAsync({ domain: trimmed });
      showToast(`Configured email sender no-reply@${trimmed}.`, "success");
    } catch (err) {
      setErrorMessage(isApiError(err) ? err.message : "Could not save email sender.");
    }
  }

  async function handleCheck() {
    if (!canManage) return;
    setErrorMessage(null);
    try {
      const updated = await checkMutation.mutateAsync();
      showToast(
        updated.status === "verified"
          ? `Verified email sender ${updated.fromAddress}.`
          : "Email sender records are still failing.",
        updated.status === "verified" ? "success" : "warning"
      );
    } catch (err) {
      setErrorMessage(isApiError(err) ? err.message : "Could not check email sender.");
    }
  }

  async function handleCopy(recordId: string, value: string) {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedId(recordId);
      setTimeout(() => setCopiedId((prev) => (prev === recordId ? null : prev)), 2000);
    } catch {
      // Clipboard may be unavailable.
    }
  }

  return (
    <Section title="Email sender">
      <Stack gap="4">
        <Stack direction="horizontal" align="center" justify="between" gap="2" wrap>
          <Stack direction="horizontal" align="center" gap="2" wrap>
            <span className={styles.monoValue}>
              {emailSender.fromAddress ?? "Using default Qrew sender"}
            </span>
            <Badge variant={senderBadgeVariant(emailSender.status)}>{emailSender.status}</Badge>
          </Stack>
          <Button
            size="sm"
            variant="secondary"
            disabled={!canManage || !emailSender.domain || checkMutation.isPending}
            loading={checkMutation.isPending}
            onClick={() => void handleCheck()}
          >
            Check now
          </Button>
        </Stack>

        {errorMessage ? (
          <Alert variant="danger" title="Email sender update failed" description={errorMessage} />
        ) : null}

        <form onSubmit={(e) => void handleConfigure(e)}>
          <div className={styles.addRow}>
            <Input
              label="Sender domain"
              placeholder="e.g. clientdomain.com"
              value={domainInput}
              disabled={!canManage || configureMutation.isPending}
              onChange={(e) => {
                setDomainInput(e.target.value);
                setErrorMessage(null);
              }}
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={!canManage || configureMutation.isPending}
              loading={configureMutation.isPending}
            >
              Save sender
            </Button>
          </div>
        </form>

        {emailSender.records.length > 0 ? (
          <div className={styles.recordsWrap}>
            <table className={styles.recordsTable}>
              <thead>
                <tr>
                  <th scope="col">Check</th>
                  <th scope="col">Type</th>
                  <th scope="col">Host</th>
                  <th scope="col">Value</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {emailSender.records.map((rec) => (
                  <tr key={rec.id}>
                    <td>Email</td>
                    <td>
                      <span className={styles.monoValue}>{rec.recordType}</span>
                    </td>
                    <td>
                      <span className={styles.monoValue}>{rec.host}</span>
                    </td>
                    <td>
                      <div className={styles.recordValueCell}>
                        <span className={styles.monoValue}>{rec.value}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Copy ${rec.recordType} value for ${rec.host}`}
                          onClick={() => void handleCopy(rec.id, rec.value)}
                        >
                          {copiedId === rec.id ? "Copied" : "Copy"}
                        </Button>
                      </div>
                    </td>
                    <td>
                      <Badge
                        variant={
                          rec.status === "verified"
                            ? "success"
                            : rec.status === "failing"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {rec.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Stack>
    </Section>
  );
}
