import { SEED_IDS } from "../seed-ids";
import type { OfficeSlug, TenantSlug } from "../slugs";
import type {
  CurrentUser,
  Office,
  OfficeStaff,
  Tenant,
  TenantMember,
  User,
} from "../types/tenancy";

export const TENANCY_SEED: {
  currentUser: CurrentUser;
  users: User[];
  tenants: Tenant[];
  offices: Office[];
  tenantMembers: TenantMember[];
  officeStaff: OfficeStaff[];
} = {
  currentUser: {
    id: SEED_IDS.user.sakib,
    name: "Sakib",
    email: "sakib@qrew.io",
    platformRole: "Platform Owner",
    avatar: "S",
  },
  users: [
    { id: SEED_IDS.user.sakib, name: "Sakib", email: "sakib@qrew.io", platformRole: "Platform Owner", status: "Active", createdAt: "2026-08-01" },
    { id: SEED_IDS.user.mina, name: "Mina Chowdhury", email: "mina@qrew.io", platformRole: "Platform Admin", status: "Active", createdAt: "2026-08-15" },
    { id: SEED_IDS.user.jack, name: "Jack Rahman", email: "jack@qrew.io", platformRole: "Platform User", status: "Active", createdAt: "2026-09-01" },
    { id: SEED_IDS.user.fahim, name: "Fahim Karim", email: "fahim@qrew.io", platformRole: "Platform User", status: "Active", createdAt: "2026-09-10" },
    { id: SEED_IDS.user.nusrat, name: "Nusrat Jahan", email: "nusrat@qrew.io", platformRole: "Platform User", status: "Active", createdAt: "2026-09-22" },
    { id: SEED_IDS.user.rafiq, name: "Rafiqul Islam", email: "rafiq@qrew.io", phone: "+880 1711-234567", platformRole: "Platform User", status: "Active", createdAt: "2026-10-02" },
    { id: SEED_IDS.user.rafiqAccount, name: "Rafiqul Islam", email: "rafiqul.islam@meridian.com", phone: "+880 1711-234567", platformRole: "Platform User", status: "Active", createdAt: "2026-10-05" },
    { id: SEED_IDS.user.tanvir, name: "Tanvir Hasan", email: "tanvir@qrew.io", platformRole: "Platform User", status: "Active", createdAt: "2026-10-18" },
    { id: SEED_IDS.user.tariq, name: "Tariqul Alam", email: "tariq@apex.com", phone: "+880 1712-987654", platformRole: "Platform User", status: "Active", createdAt: "2026-10-01" },
  ],
  tenants: [
    {
      id: SEED_IDS.tenant.sst,
      name: "SST",
      slug: "sst" as TenantSlug,
      ownerName: "Rafiqul Islam",
      ownerEmail: "rafiq@sst.com",
      phone: "+880 1711-234567",
      address: "Port Access Road, Agrabad C/A, Chittagong",
      status: "Active",
      plan: "Enterprise",
      createdAt: "2026-09-12",
    },
    {
      id: SEED_IDS.tenant.apex,
      name: "Apex Logistics",
      slug: "apex" as TenantSlug,
      ownerName: "Tariqul Alam",
      ownerEmail: "tariq@apex.com",
      phone: "+880 1712-987654",
      address: "Gulshan Center Point, Road 90, Gulshan-2, Dhaka",
      status: "Active",
      plan: "Professional",
      createdAt: "2026-10-01",
    },
    {
      id: SEED_IDS.tenant.meridian,
      name: "Meridian Group",
      slug: "meridian-group" as TenantSlug,
      ownerName: "Rafiqul Islam",
      ownerEmail: "rafiqul.islam@meridian.com",
      qrewAccountUserId: SEED_IDS.user.rafiqAccount,
      phone: "+880 1711-234567",
      address: "Gulshan-2, Dhaka",
      domain: "meridian-group.qrew.com",
      status: "Active",
      plan: "Enterprise",
      createdAt: "2026-10-05",
    },
  ],
  offices: [
    {
      id: SEED_IDS.office.chittagong,
      tenantId: SEED_IDS.tenant.sst,
      name: "Chittagong Store",
      slug: "chittagong-store" as OfficeSlug,
      location: "Port Access Road, Chittagong",
      status: "Active",
      createdAt: "2026-09-15",
    },
    {
      id: SEED_IDS.office.mongla,
      tenantId: SEED_IDS.tenant.sst,
      name: "Mongla Office",
      slug: "mongla-office" as OfficeSlug,
      location: "Mongla Port Area, Bagerhat, Khulna",
      status: "Active",
      createdAt: "2026-09-18",
    },
    {
      id: SEED_IDS.office.dhaka,
      tenantId: SEED_IDS.tenant.apex,
      name: "Dhaka Corporate Office",
      slug: "dhaka-corporate-office" as OfficeSlug,
      location: "Gulshan-2, Dhaka",
      status: "Active",
      createdAt: "2026-10-05",
    },
    {
      id: SEED_IDS.office.sylhet,
      tenantId: SEED_IDS.tenant.apex,
      name: "Sylhet Regional Depot",
      slug: "sylhet-regional-depot" as OfficeSlug,
      location: "Airport Road, Subidbazar, Sylhet",
      status: "Active",
      createdAt: "2026-10-12",
    },
  ],
  tenantMembers: [
    { id: "d63f7d6b-a2ce-7ce3-a84f-28d85c34e1e9", tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.rafiq, tenantRole: "Tenant Admin", status: "Active", joinedAt: "2026-09-12" },
    { id: "b151e5ab-b507-7398-a22f-9ca7b3243aa8", tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.jack, tenantRole: "Tenant Manager", status: "Active", joinedAt: "2026-09-14" },
    { id: "94efcc62-bce7-7bfa-9e48-2570afb44710", tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.nusrat, tenantRole: "Tenant Member", status: "Active", joinedAt: "2026-09-25" },
    { id: "32578639-131d-7bac-8ff3-3d6ff5666bf8", tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.tanvir, tenantRole: "Tenant Member", status: "Active", joinedAt: "2026-10-05" },
    { id: "062995d5-f441-7a84-adcf-2b4633f41e1f", tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.mina, tenantRole: "Tenant Member", status: "Active", joinedAt: "2026-10-10" },
    { id: "bc9a1b62-e60c-70a6-aea3-07a1dbe54ff0", tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.fahim, tenantRole: "Tenant Member", status: "Active", joinedAt: "2026-10-12" },
    { id: "bb55536f-8f91-791e-8b04-8e107689a90b", tenantId: SEED_IDS.tenant.apex, userId: SEED_IDS.user.tariq, tenantRole: "Tenant Admin", status: "Active", joinedAt: "2026-10-01" },
    { id: "d13ae3dc-6d74-7cd2-a8ff-cd9872aab5b4", tenantId: SEED_IDS.tenant.apex, userId: SEED_IDS.user.fahim, tenantRole: "Tenant Manager", status: "Active", joinedAt: "2026-10-05" },
    { id: "8d1a2b07-2d0c-764d-8b7f-94b86b52ef96", tenantId: SEED_IDS.tenant.apex, userId: SEED_IDS.user.mina, tenantRole: "Tenant Member", status: "Active", joinedAt: "2026-10-08" },
    { id: "fa3bf075-584e-7926-a5cd-8c074dc7306c", tenantId: SEED_IDS.tenant.meridian, userId: SEED_IDS.user.rafiqAccount, tenantRole: "Tenant Admin", status: "Active", joinedAt: "2026-10-05" },
  ],
  officeStaff: [
    { id: "3a82b34e-22b7-7c19-901b-264526c99409", officeId: SEED_IDS.office.chittagong, tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.rafiq, officeRole: "Office Manager", status: "Active", assignedAt: "2026-09-15" },
    { id: "d1031b9a-ea57-7fa6-87bb-6fc22361e795", officeId: SEED_IDS.office.chittagong, tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.jack, officeRole: "Office Supervisor", status: "Active", assignedAt: "2026-09-16" },
    { id: "e7c47714-ffe5-709c-82f7-b0e356562be2", officeId: SEED_IDS.office.chittagong, tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.nusrat, officeRole: "Office Staff", status: "Active", assignedAt: "2026-09-26" },
    { id: "fd1885ae-7a07-75b5-bc5d-3372c2f00e2e", officeId: SEED_IDS.office.mongla, tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.tanvir, officeRole: "Office Staff", status: "Active", assignedAt: "2026-10-06" },
    { id: "e1daeafb-3fad-7ecc-a319-182d0219241c", officeId: SEED_IDS.office.dhaka, tenantId: SEED_IDS.tenant.apex, userId: SEED_IDS.user.tariq, officeRole: "Office Manager", status: "Active", assignedAt: "2026-10-05" },
    { id: "277e3476-073c-74f5-8349-75fc6a9b203d", officeId: SEED_IDS.office.dhaka, tenantId: SEED_IDS.tenant.apex, userId: SEED_IDS.user.fahim, officeRole: "Operations Lead", status: "Active", assignedAt: "2026-10-06" },
    { id: "28bd8be4-4e40-793b-8760-5d6a6e319cbb", officeId: SEED_IDS.office.sylhet, tenantId: SEED_IDS.tenant.apex, userId: SEED_IDS.user.mina, officeRole: "Depot Supervisor", status: "Active", assignedAt: "2026-10-12" },
  ],
};
