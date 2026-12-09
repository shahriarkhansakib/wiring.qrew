import { SEED_IDS } from "../seed-ids";
import { slugify, type TenantSlug } from "../slugs";
import type { Tenant, TenantWithCounts, TenantWithDetails, User } from "../types";
import { uuidV7 } from "../uuid-v7";
import type { StoreContext } from "./context";

export const slugifyTenantName = slugify;

export function getTenantBySlug(ctx: StoreContext, slug: string): TenantWithDetails | null {
  const normalized = slugifyTenantName(slug || "");
  if (!normalized) return null;
  const match = ctx.data.tenants.find((t) => t.slug === normalized);
  return match ? ctx.getTenantById(match.id) : null;
}

export function getAccountHolderUser(ctx: StoreContext): User {
  const current = ctx.data.currentUser;
  if (current && current.platformRole !== "Platform Owner") {
    const matched = ctx.data.users.find(
      (u) => u.id === current.id || u.email.toLowerCase() === current.email.toLowerCase(),
    );
    if (matched) return matched;
    return {
      id: current.id,
      name: current.name,
      email: current.email,
      platformRole: current.platformRole,
      status: "Active",
      createdAt: new Date().toISOString().split("T")[0],
    };
  }
  return (
    ctx.data.users.find((u) => u.id === SEED_IDS.user.rafiqAccount) ||
    ctx.data.users.find((u) => u.platformRole === "Platform User") ||
    ctx.data.users[0]
  );
}

export function getTenantsForAccount(
  ctx: StoreContext,
  userId?: string | null,
  email?: string | null,
): TenantWithCounts[] {
  const holder =
    (userId && ctx.data.users.find((u) => u.id === userId)) ||
    (email && ctx.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase())) ||
    getAccountHolderUser(ctx);

  const holderEmail = holder?.email?.toLowerCase() || "";
  const memberTenantIds = new Set(
    ctx.data.tenantMembers.filter((tm) => tm.userId === holder?.id).map((tm) => tm.tenantId),
  );

  return ctx.getTenants().filter((t) => {
    if (t.qrewAccountUserId && holder && t.qrewAccountUserId === holder.id) return true;
    if (holderEmail && t.ownerEmail.toLowerCase() === holderEmail) return true;
    return memberTenantIds.has(t.id);
  });
}

export function createTenantFromAccountHub(
  ctx: StoreContext,
  {
    name,
    slug,
    ownerName,
    ownerEmail,
    userId,
  }: {
    name: string;
    slug?: string;
    ownerName?: string;
    ownerEmail?: string;
    userId?: string;
  },
): Tenant {
  const cleanName = name.trim();
  if (cleanName.length < 2) {
    throw new Error("Tenant name must be at least 2 characters.");
  }
  const cleanSlug = slugifyTenantName(slug?.trim() || cleanName);
  if (!cleanSlug || cleanSlug.length < 2) {
    throw new Error("Tenant slug must contain at least 2 letters or numbers.");
  }
  if (ctx.data.tenants.some((t) => t.slug === cleanSlug)) {
    throw new Error(`A sub-platform with slug "/t/${cleanSlug}" already exists.`);
  }

  const holder =
    (userId && ctx.data.users.find((u) => u.id === userId)) || getAccountHolderUser(ctx);
  const resolvedOwnerName = ownerName?.trim() || holder?.name || "Account Owner";
  const resolvedOwnerEmail = ownerEmail?.trim() || holder?.email || "owner@qrew.io";

  const created = ctx.createTenant({
    name: cleanName,
    ownerName: resolvedOwnerName,
    ownerEmail: resolvedOwnerEmail,
    plan: "Enterprise",
    status: "Active",
  });

  created.slug = cleanSlug as TenantSlug;
  created.domain = `${cleanSlug}.qrew.com`;
  created.qrewAccountUserId = holder?.id;
  ctx.save();
  return created;
}

export function registerDemoUser(
  ctx: StoreContext,
  { name, email }: { name: string; email: string },
): User {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (cleanName.length < 2) {
    throw new Error("Please enter your full name (at least 2 characters).");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("Please enter a valid email address.");
  }
  const existing = ctx.data.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (existing) {
    throw new Error("An account with this email already exists. Please sign in instead.");
  }

  const newUser: User = {
    id: uuidV7(),
    name: cleanName,
    email: cleanEmail,
    platformRole: "Platform User",
    status: "Active",
    createdAt: new Date().toISOString().split("T")[0],
  };

  ctx.data.users.unshift(newUser);
  ctx.data.currentUser = {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
    platformRole: newUser.platformRole,
    avatar: newUser.name.charAt(0).toUpperCase(),
  };

  ctx.addAuditLog(
    newUser.name,
    "SIGN_UP",
    "Qrew Account",
    newUser.id,
    `Created Qrew Account for "${newUser.name}" (${newUser.email})`,
  );
  ctx.save();
  return newUser;
}

export function signInDemoUser(
  ctx: StoreContext,
  {
    email,
    fallbackName,
    fallbackRole,
  }: {
    email: string;
    fallbackName?: string;
    fallbackRole?: string;
  },
): User {
  const cleanEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("Please enter a valid email address.");
  }

  let user = ctx.data.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user) {
    const derivedName =
      fallbackName?.trim() ||
      cleanEmail
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
    user = {
      id: uuidV7(),
      name: derivedName,
      email: cleanEmail,
      platformRole: fallbackRole || "Platform User",
      status: "Active",
      createdAt: new Date().toISOString().split("T")[0],
    };
    ctx.data.users.unshift(user);
  }

  ctx.data.currentUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    platformRole: user.platformRole,
    avatar: user.name.charAt(0).toUpperCase(),
  };
  ctx.save();
  return user;
}
