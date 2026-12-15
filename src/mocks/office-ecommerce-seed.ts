import type {
  CurrencyCode,
  EcommerceProductDto,
  EcommerceSupplierDto,
  ProductMediaDto,
} from "@/contracts";
import { assetPath } from "@/lib/asset-path";
import type { DataStore } from "@/lib/data-store";
import { buildSeedOrdersAndReviews } from "./office-ecommerce-seed-orders";
import type { LegacyEcommerceCustomerRecord, OfficeEcommerceMockState } from "./office-ecommerce-state";

function makeSeedImage(
  id: string,
  officeId: string,
  fileName: string,
  createdAt: string
): ProductMediaDto {
  return {
    id,
    fileName,
    mimeType: "image/png",
    sizeBytes: 120_000,
    uploadedAt: createdAt,
    objectKey: `offices/${officeId}/products/${fileName}`,
    url: assetPath(`/assets/products/${fileName}`),
  };
}

export function createEmptyEcommerceState(): OfficeEcommerceMockState {
  return {
    products: [],
    orders: [],
    customers: [],
    suppliers: [],
    reviews: [],
    stockMovements: [],
    media: new Map(),
    orderSeq: 1001,
  };
}

export function seedOfficeEcommerceState(
  db: DataStore,
  officeId: string,
  currency: CurrencyCode,
  newUuidV7: () => string
): OfficeEcommerceMockState {
  const mode = db.getOfficeWorkspaceConfig(officeId).mode;
  if (mode !== "ecommerce") {
    return createEmptyEcommerceState();
  }

  const createdAt = "2026-11-18T06:00:00.000Z";
  const pHoneyId = newUuidV7();
  const pTeaId = newUuidV7();
  const pToteId = newUuidV7();
  const pBambooId = newUuidV7();

  const products: EcommerceProductDto[] = [
    {
      id: pHoneyId,
      officeId,
      name: "Sundarban Honey",
      sku: "QW-HNY-250",
      priceMinor: 85000,
      currency,
      stock: 4,
      committed: 2,
      unavailable: 0,
      incoming: 0,
      minimum: 5,
      category: "Food & Beverage",
      description: "Raw wildflower honey harvested in small batches from the Sundarbans.",
      image: makeSeedImage(newUuidV7(), officeId, "sundarban-honey.png", createdAt),
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: "2026-11-23T06:00:00.000Z",
      archivedAt: null,
    },
    {
      id: pTeaId,
      officeId,
      name: "Chittagong Tea",
      sku: "QW-TEA-100",
      priceMinor: 80000,
      currency,
      stock: 28,
      committed: 3,
      unavailable: 0,
      incoming: 0,
      minimum: 10,
      category: "Food & Beverage",
      description: "Single-origin loose black tea packed in a reusable matte steel tin.",
      image: makeSeedImage(newUuidV7(), officeId, "chittagong-tea.png", createdAt),
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: "2026-11-21T06:00:00.000Z",
      archivedAt: null,
    },
    {
      id: pToteId,
      officeId,
      name: "Jute Market Tote",
      sku: "QW-JUT-014",
      priceMinor: 70000,
      currency,
      stock: 3,
      committed: 0,
      unavailable: 0,
      incoming: 0,
      minimum: 5,
      category: "Home & Lifestyle",
      description: "Handwoven heavy-gauge jute tote bag with reinforced cotton handles.",
      image: makeSeedImage(newUuidV7(), officeId, "jute-tote.png", createdAt),
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: "2026-11-23T06:00:00.000Z",
      archivedAt: null,
    },
    {
      id: pBambooId,
      officeId,
      name: "Bamboo Desk Organizer",
      sku: "QW-BAM-022",
      priceMinor: 95000,
      currency,
      stock: 12,
      committed: 2,
      unavailable: 0,
      incoming: 0,
      minimum: 4,
      category: "Home & Lifestyle",
      description: "A compact bamboo organizer with divided storage for a tidy desk.",
      image: makeSeedImage(newUuidV7(), officeId, "bamboo-organizer.png", createdAt),
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
  ];

  const cNadiaId = newUuidV7();
  const cImranId = newUuidV7();
  const cFarzanaId = newUuidV7();
  const cSabbirId = newUuidV7();
  const cTaniaId = newUuidV7();

  const customers: LegacyEcommerceCustomerRecord[] = [
    {
      id: cNadiaId,
      officeId,
      name: "Nadia Rahman",
      email: "nadia.rahman@example.com",
      phone: "+880 1711-220144",
      address: "House 12, Road 4, Nasirabad, Chittagong",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
    {
      id: cImranId,
      officeId,
      name: "Imran Chowdhury",
      email: "imran.chowdhury@example.com",
      phone: "+880 1819-443210",
      address: "Agrabad Commercial Area, Chittagong",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
    {
      id: cFarzanaId,
      officeId,
      name: "Farzana Islam",
      email: "farzana.islam@example.com",
      phone: "+880 1911-885420",
      address: "Khulshi Hills, Block B, Chittagong",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
    {
      id: cSabbirId,
      officeId,
      name: "Sabbir Ahmed",
      email: "sabbir.ahmed@example.com",
      phone: "+880 1670-332198",
      address: "GEC Circle, CDA Avenue, Chittagong",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
    {
      id: cTaniaId,
      officeId,
      name: "Tania Sultana",
      email: "tania.sultana@example.com",
      phone: "+880 1755-660912",
      address: "Halishahar Housing Estate, Chittagong",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
  ];

  const suppliers: EcommerceSupplierDto[] = [
    {
      id: newUuidV7(),
      officeId,
      name: "Sundarban Apiary Co-op",
      contactPerson: "Mahmudul Hasan",
      email: "supply@sundarban-apiary.example",
      phone: "+880 1712-900112",
      address: "Satkhira Range Hub, Khulna",
      website: "https://sundarban-apiary.example",
      notes: "Primary honey collector for 250g retail jars.",
      status: "Active",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
    {
      id: newUuidV7(),
      officeId,
      name: "Chittagong Hill Tea Estates",
      contactPerson: "Sadia Afrin",
      email: "orders@hilltea.example",
      phone: "+880 1814-510290",
      address: "Fatikchhari Tea Road, Chittagong",
      website: "https://hilltea.example",
      notes: "Weekly fresh-pack loose leaf shipments.",
      status: "Active",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
    {
      id: newUuidV7(),
      officeId,
      name: "Bengal Natural Crafts",
      contactPerson: "Rezaul Karim",
      email: "trade@bengalcrafts.example",
      phone: "+880 1915-770321",
      address: "BSCIC Industrial Estate, Chittagong",
      website: "https://bengalcrafts.example",
      notes: "Supplies jute totes and bamboo desk organizers.",
      status: "Active",
      lifecycleStatus: "active",
      fields: {},
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
  ];

  const { orders, reviews, stockMovements } = buildSeedOrdersAndReviews({
    officeId,
    currency,
    newUuidV7,
    productIds: { honey: pHoneyId, tea: pTeaId, tote: pToteId, bamboo: pBambooId },
    customerIds: {
      nadia: cNadiaId,
      imran: cImranId,
      farzana: cFarzanaId,
      sabbir: cSabbirId,
      tania: cTaniaId,
    },
  });

  return { products, orders, customers, suppliers, reviews, stockMovements, media: new Map(), orderSeq: 1049 };
}
