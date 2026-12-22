"use client";

import React, { useState } from "react";
import {
  isApiError,
  useAddPlatformTenantDomain,
  useCheckPlatformTenantDomain,
  usePlatformTenantDomains,
  useRemovePlatformTenantDomain,
  useSetPrimaryPlatformTenantDomain,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Section,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { PlatformTenantDomainDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import { PlatformDomainCard } from "./PlatformDomainCard";
import { PlatformEmailSenderSection } from "./PlatformEmailSenderSection";
import { PlatformTenantBrandingSection } from "./PlatformTenantBrandingSection";
import styles from "./PlatformTenantDomainsTab.module.css";

interface PlatformTenantDomainsTabProps {
  readonly tenantId: string;
  readonly tenantName: string;
  readonly canManage: boolean;
}

export function PlatformTenantDomainsTab({
  tenantId,
  tenantName,
  canManage,
}: PlatformTenantDomainsTabProps) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const [hostnameInput, setHostnameInput] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<PlatformTenantDomainDto | null>(null);

  const domainsQuery = usePlatformTenantDomains(tenantId);
  const addMutation = useAddPlatformTenantDomain(tenantId);
  const checkMutation = useCheckPlatformTenantDomain(tenantId);
  const primaryMutation = useSetPrimaryPlatformTenantDomain(tenantId);
  const removeMutation = useRemovePlatformTenantDomain(tenantId);

  if (domainsQuery.isLoading) {
    return (
      <Stack gap="4" role="status" aria-busy="true" aria-label="Loading domains and branding">
        <Skeleton height="96px" />
        <Skeleton height="200px" />
        <Skeleton height="180px" />
      </Stack>
    );
  }

  if (domainsQuery.isError || !domainsQuery.data) {
    const err = domainsQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <Alert
        variant={isForbidden ? "warning" : "danger"}
        title={isForbidden ? "Access denied" : "Unable to load domains and branding"}
        description={
          isApiError(err) ? err.message : `Could not load domain settings for this ${t.tenant}.`
        }
        action={
          isForbidden ? undefined : (
            <Button size="sm" variant="secondary" onClick={() => void domainsQuery.refetch()}>
              Retry
            </Button>
          )
        }
      />
    );
  }

  const { domains, emailSender, brand, inviteReadiness } = domainsQuery.data;

  async function handleAddDomain(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    const trimmed = hostnameInput.trim();
    if (!trimmed) {
      setAddError("Enter a hostname such as app.clientdomain.com.");
      return;
    }
    setAddError(null);
    setActionError(null);
    try {
      const created = await addMutation.mutateAsync({ hostname: trimmed });
      setHostnameInput("");
      showToast(`Added ${created.hostname}. Copy the DNS records and run Check now.`, "success");
    } catch (err) {
      if (isApiError(err)) {
        const hostDetail = err.details?.find((d) => d.field === "hostname")?.message;
        setAddError(hostDetail ?? err.message);
      } else {
        setAddError("Could not add domain.");
      }
    }
  }

  async function handleCheck(domainId: string) {
    if (!canManage) return;
    setActionError(null);
    setCheckingId(domainId);
    try {
      const updated = await checkMutation.mutateAsync(domainId);
      showToast(
        updated.lastRecheckFailed
          ? `Recheck failed for ${updated.hostname}; address remains active.`
          : `${updated.hostname} is ${updated.status}.`,
        updated.lastRecheckFailed ? "warning" : "success"
      );
    } catch (err) {
      setActionError(isApiError(err) ? err.message : "Could not check domain.");
    } finally {
      setCheckingId(null);
    }
  }

  async function handleSetPrimary(domainId: string) {
    if (!canManage) return;
    setActionError(null);
    setPrimaryId(domainId);
    try {
      const updated = await primaryMutation.mutateAsync(domainId);
      showToast(`${updated.hostname} is now the primary address.`, "success");
    } catch (err) {
      setActionError(isApiError(err) ? err.message : "Could not set primary domain.");
    } finally {
      setPrimaryId(null);
    }
  }

  async function handleConfirmRemove() {
    if (!canManage || !removeTarget) return;
    setActionError(null);
    try {
      await removeMutation.mutateAsync(removeTarget.id);
      showToast(`Removed ${removeTarget.hostname} in Qrew.`, "info");
      setRemoveTarget(null);
    } catch (err) {
      setActionError(isApiError(err) ? err.message : "Could not remove domain.");
      setRemoveTarget(null);
    }
  }

  return (
    <Stack gap="5">
      {!canManage ? (
        <Alert
          variant="info"
          title="Read-only access"
          description={`You can inspect addresses, email sender records, and branding for this ${t.tenant}, but you cannot modify them.`}
        />
      ) : null}

      {!inviteReadiness.ready ? (
        <Alert
          variant="warning"
          title="Not ready for white-label invitations"
          description={
            !inviteReadiness.hasActiveDomain && !inviteReadiness.emailVerified
              ? "No custom address is active and the email sender is not verified yet. Staff invitations will fall back to the default Qrew address and sender."
              : !inviteReadiness.hasActiveDomain
                ? "No custom address is active yet. Staff invitation links will use the default Qrew address."
                : "The email sender is not verified yet. Staff invitations will be sent from the default Qrew sender."
          }
        />
      ) : null}

      {actionError ? (
        <Alert variant="danger" title="Domain action failed" description={actionError} />
      ) : null}

      <Section title="Custom addresses">
        <Stack gap="4">
          <Alert
            variant="info"
            title="Manual step required in Vercel"
            description="After adding a hostname here, also add it to the Vercel project by hand in the Vercel dashboard. Qrew keeps no Vercel token."
          />

          <form onSubmit={(e) => void handleAddDomain(e)}>
            <div className={styles.addRow}>
              <Input
                label="Add hostname"
                placeholder="app.clientdomain.com"
                value={hostnameInput}
                disabled={!canManage || addMutation.isPending}
                error={addError ?? undefined}
                onChange={(e) => {
                  setHostnameInput(e.target.value);
                  setAddError(null);
                }}
              />
              <Button
                type="submit"
                variant="primary"
                disabled={!canManage || addMutation.isPending}
                loading={addMutation.isPending}
              >
                Add
              </Button>
            </div>
          </form>

          {domains.length === 0 ? (
            <EmptyState
              variant="card"
              title="No custom addresses yet"
              description={`Add an address above to serve this ${t.tenant} on its own domain.`}
            />
          ) : (
            <Stack gap="3">
              {domains.map((domain) => (
                <PlatformDomainCard
                  key={domain.id}
                  domain={domain}
                  canManage={canManage}
                  isChecking={checkingId === domain.id}
                  isSettingPrimary={primaryId === domain.id}
                  isRemoving={removeMutation.isPending && removeTarget?.id === domain.id}
                  onCheck={(id) => void handleCheck(id)}
                  onSetPrimary={(id) => void handleSetPrimary(id)}
                  onRemove={(target) => setRemoveTarget(target)}
                />
              ))}
            </Stack>
          )}
        </Stack>
      </Section>

      <PlatformEmailSenderSection
        key={`${tenantId}-${emailSender.domain ?? "none"}-${emailSender.status}`}
        tenantId={tenantId}
        emailSender={emailSender}
        canManage={canManage}
      />

      <PlatformTenantBrandingSection
        key={`${tenantId}-${brand.displayName}-${brand.logoUrl ?? ""}-${brand.iconUrl ?? ""}`}
        tenantId={tenantId}
        fallbackName={tenantName}
        brand={brand}
        canManage={canManage}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => void handleConfirmRemove()}
        title={`Remove ${removeTarget?.hostname ?? "domain"}?`}
        confirmLabel="Remove domain"
        variant="danger"
        loading={removeMutation.isPending}
        description={
          <div>
            <p>
              Removal takes effect in Qrew immediately. To prevent domain takeover, also complete
              these manual steps:
            </p>
            <ol className={styles.checklist}>
              <li>Remove the domain from the Vercel project in the Vercel dashboard.</li>
              <li>Delete the CNAME / DNS record at the DNS provider.</li>
            </ol>
          </div>
        }
      />
    </Stack>
  );
}
