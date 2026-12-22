import type {
  DomainDnsRecordDto,
  PlatformEmailSenderDto,
  PlatformTenantDomainDto,
  PlatformTenantDomainsResponse,
  TenantBrandDto,
  TenantInviteReadinessDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { SEED_IDS } from "@/lib/seed-ids";
import type { Tenant } from "@/lib/types";
import { newUuidV7, nowIso } from "./office-state";

export interface TenantDomainsState {
  domains: PlatformTenantDomainDto[];
  emailSender: PlatformEmailSenderDto;
  brand: {
    displayName: string | null;
    logoUrl: string | null;
    iconUrl: string | null;
  };
}

const stateByDb = new WeakMap<DataStore, Map<string, TenantDomainsState>>();

export function buildDomainRecords(
  hostname: string,
  status: "pending" | "verified" | "failing",
  checkedAt: string | null,
  dnsError: string | null = null
): DomainDnsRecordDto[] {
  return [
    {
      id: `dns-${hostname}`,
      category: "dns",
      recordType: "CNAME",
      host: hostname,
      value: "cname.vercel-dns.com",
      status,
      lastCheckedAt: checkedAt,
      errorMessage: dnsError,
    },
    {
      id: `cert-${hostname}`,
      category: "certificate",
      recordType: "TXT",
      host: `_acme-challenge.${hostname}`,
      value: `qrew-tls-${hostname.replace(/[^a-z0-9]/g, "-")}`,
      status: status === "failing" ? "verified" : status,
      lastCheckedAt: checkedAt,
      errorMessage: null,
    },
  ];
}

export function buildEmailSenderRecords(
  domain: string,
  status: "pending" | "verified" | "failing",
  checkedAt: string | null
): DomainDnsRecordDto[] {
  return [
    {
      id: `email-dkim-${domain}`,
      category: "email",
      recordType: "TXT",
      host: `mail._domainkey.${domain}`,
      value: `k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCqrew${domain.replace(/[^a-z0-9]/g, "")}`,
      status,
      lastCheckedAt: checkedAt,
      errorMessage: status === "failing" ? "Brevo DKIM record not found in DNS." : null,
    },
    {
      id: `email-dmarc-${domain}`,
      category: "email",
      recordType: "TXT",
      host: `_dmarc.${domain}`,
      value: "v=DMARC1; p=none; rua=mailto:dmarc@qrew.app",
      status,
      lastCheckedAt: checkedAt,
      errorMessage: null,
    },
  ];
}

function createInitialTenantState(tenant: Tenant): TenantDomainsState {
  const seededAt = "2026-12-01T08:00:00.000Z";
  if (tenant.id.toLowerCase() === SEED_IDS.tenant.sst.toLowerCase()) {
    return {
      domains: [
        {
          id: newUuidV7(),
          tenantId: tenant.id,
          hostname: "app.sst.com",
          status: "active",
          isPrimary: true,
          records: buildDomainRecords("app.sst.com", "verified", seededAt),
          lastCheckedAt: seededAt,
          lastRecheckFailed: false,
          lastRecheckError: null,
          createdAt: seededAt,
          updatedAt: seededAt,
        },
      ],
      emailSender: {
        domain: "sst.com",
        fromAddress: "no-reply@sst.com",
        status: "verified",
        records: buildEmailSenderRecords("sst.com", "verified", seededAt),
        lastCheckedAt: seededAt,
      },
      brand: {
        displayName: "SST Logistics",
        logoUrl: null,
        iconUrl: null,
      },
    };
  }

  if (tenant.id.toLowerCase() === SEED_IDS.tenant.apex.toLowerCase()) {
    return {
      domains: [
        {
          id: newUuidV7(),
          tenantId: tenant.id,
          hostname: "app.apex.com",
          status: "pending",
          isPrimary: false,
          records: buildDomainRecords("app.apex.com", "pending", null),
          lastCheckedAt: null,
          lastRecheckFailed: false,
          lastRecheckError: null,
          createdAt: seededAt,
          updatedAt: seededAt,
        },
      ],
      emailSender: {
        domain: "apex.com",
        fromAddress: "no-reply@apex.com",
        status: "pending",
        records: buildEmailSenderRecords("apex.com", "pending", null),
        lastCheckedAt: null,
      },
      brand: {
        displayName: null,
        logoUrl: null,
        iconUrl: null,
      },
    };
  }

  return {
    domains: [],
    emailSender: {
      domain: null,
      fromAddress: null,
      status: "unconfigured",
      records: [],
      lastCheckedAt: null,
    },
    brand: {
      displayName: null,
      logoUrl: null,
      iconUrl: null,
    },
  };
}

export function getAllTenantDomainMaps(db: DataStore): Map<string, TenantDomainsState> {
  let map = stateByDb.get(db);
  if (!map) {
    map = new Map();
    stateByDb.set(db, map);
    for (const tenant of db.getTenants()) {
      map.set(tenant.id.toLowerCase(), createInitialTenantState(tenant));
    }
  }
  return map;
}

export function getTenantDomainsState(db: DataStore, tenant: Tenant): TenantDomainsState {
  const map = getAllTenantDomainMaps(db);
  const key = tenant.id.toLowerCase();
  let state = map.get(key);
  if (!state) {
    state = createInitialTenantState(tenant);
    map.set(key, state);
  }
  return state;
}

export function isHostnameTaken(db: DataStore, hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  const map = getAllTenantDomainMaps(db);
  for (const state of map.values()) {
    if (state.domains.some((d) => d.status !== "removed" && d.hostname.toLowerCase() === normalized)) {
      return true;
    }
  }
  return false;
}

export function toTenantBrandDto(tenant: Tenant, state: TenantDomainsState): TenantBrandDto {
  return {
    displayName: state.brand.displayName ?? tenant.name,
    logoUrl: state.brand.logoUrl,
    iconUrl: state.brand.iconUrl,
  };
}

export function computeInviteReadiness(state: TenantDomainsState): TenantInviteReadinessDto {
  const hasActiveDomain = state.domains.some((d) => d.status === "active");
  const emailVerified = state.emailSender.status === "verified";
  return {
    hasActiveDomain,
    emailVerified,
    ready: hasActiveDomain && emailVerified,
  };
}

export function toPlatformTenantDomainsResponse(
  tenant: Tenant,
  state: TenantDomainsState,
  emptyOverride = false
): PlatformTenantDomainsResponse {
  if (emptyOverride) {
    return {
      domains: [],
      emailSender: {
        domain: null,
        fromAddress: null,
        status: "unconfigured",
        records: [],
        lastCheckedAt: null,
      },
      brand: toTenantBrandDto(tenant, state),
      inviteReadiness: {
        hasActiveDomain: false,
        emailVerified: false,
        ready: false,
      },
    };
  }
  return {
    domains: state.domains.map((d) => ({ ...d, records: d.records.map((r) => ({ ...r })) })),
    emailSender: {
      ...state.emailSender,
      records: state.emailSender.records.map((r) => ({ ...r })),
    },
    brand: toTenantBrandDto(tenant, state),
    inviteReadiness: computeInviteReadiness(state),
  };
}

export function createPendingDomain(tenantId: string, hostname: string): PlatformTenantDomainDto {
  const now = nowIso();
  return {
    id: newUuidV7(),
    tenantId,
    hostname,
    status: "pending",
    isPrimary: false,
    records: buildDomainRecords(hostname, "pending", null),
    lastCheckedAt: null,
    lastRecheckFailed: false,
    lastRecheckError: null,
    createdAt: now,
    updatedAt: now,
  };
}
