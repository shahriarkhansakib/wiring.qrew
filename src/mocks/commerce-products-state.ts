import type {
  CustomerDto,
  CustomFieldEntity,
  FieldDefinitionDto,
  OrderDetailDto,
  ProductDetailDto,
  ProductDto,
  ProductVariantDto,
  StockMovementDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { uuidV7 } from "@/lib/uuid-v7";
import { seedCommerceCustomers, seedCustomerFieldDefinitions } from "./commerce-customers-state";
import { seedCommerceOrders, type OrderIdempotencyEntry } from "./commerce-orders-state";
import { presentImages, type MockImageObject } from "./commerce-images-state";
import { seedCommerceStockMovements } from "./commerce-stock-state";
import { seedFileFieldDefinitions } from "./ops-files-seed-fields";

export interface CommerceOfficeState {
  fieldDefinitions: FieldDefinitionDto[];
  products: ProductDetailDto[];
  customers: CustomerDto[];
  stockMovements: StockMovementDto[];
  orders: OrderDetailDto[];
  nextOrderNumber: number;
  orderIdempotencyKeys: Map<string, OrderIdempotencyEntry>;
  imageObjects: Map<string, MockImageObject>;
}

const STATE_BY_DB = new WeakMap<DataStore, Map<string, CommerceOfficeState>>();

function seedOfficeCommerceState(
  db: DataStore,
  tenantId: string,
  officeId: string
): CommerceOfficeState {
  const now = "2026-03-01T10:00:00.000Z";
  const fieldDefinitions: FieldDefinitionDto[] = [
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "product",
      key: "brand",
      label: "Brand",
      type: "text",
      required: false,
      options: [],
      sortOrder: 10,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "product",
      key: "material",
      label: "Material",
      type: "select",
      required: false,
      options: ["Cotton", "Linen", "Polyester", "Leather"],
      sortOrder: 20,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "variant",
      key: "barcode",
      label: "Barcode",
      type: "text",
      required: false,
      options: [],
      sortOrder: 10,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    ...seedCustomerFieldDefinitions(tenantId, officeId, now),
    ...seedFileFieldDefinitions(tenantId, officeId, now),
  ];

  const teeId = uuidV7();
  const mugId = uuidV7();
  const products: ProductDetailDto[] = [
    {
      id: teeId,
      tenantId,
      officeId,
      name: "Classic Crewneck Tee",
      optionNames: ["Size", "Color"],
      imageKeys: [],
      images: [],
      fields: { brand: "Qrew Basics", material: "Cotton" },
      status: "active",
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      variants: [
        {
          id: uuidV7(),
          productId: teeId,
          sku: "TEE-S-BLK",
          options: { Size: "S", Color: "Black" },
          priceMinor: 2500,
          stockOnHand: 42,
          lowStockThreshold: 10,
          fields: { barcode: "890100000001" },
          status: "active",
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: uuidV7(),
          productId: teeId,
          sku: "TEE-M-BLK",
          options: { Size: "M", Color: "Black" },
          priceMinor: 2500,
          stockOnHand: 18,
          lowStockThreshold: 10,
          fields: { barcode: "890100000002" },
          status: "active",
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: uuidV7(),
          productId: teeId,
          sku: "TEE-L-WHT",
          options: { Size: "L", Color: "White" },
          priceMinor: 2800,
          stockOnHand: 6,
          lowStockThreshold: 10,
          fields: {},
          status: "active",
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
    },
    {
      id: mugId,
      tenantId,
      officeId,
      name: "Ceramic Travel Mug",
      optionNames: [],
      imageKeys: [],
      images: [],
      fields: { brand: "Qrew Studio" },
      status: "active",
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      variants: [
        {
          id: uuidV7(),
          productId: mugId,
          sku: "MUG-STD-01",
          options: {},
          priceMinor: 1850,
          stockOnHand: 35,
          lowStockThreshold: 5,
          fields: {},
          status: "active",
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
    },
  ];

  const customers = seedCommerceCustomers(db, tenantId, officeId);
  const stockMovements = seedCommerceStockMovements(products, now);
  const { orders, nextOrderNumber } = seedCommerceOrders(tenantId, officeId, products, customers, now);
  return { fieldDefinitions, products, customers, stockMovements, orders, nextOrderNumber, orderIdempotencyKeys: new Map(), imageObjects: new Map() };
}

export function getCommerceOfficeState(
  db: DataStore,
  tenantId: string,
  officeId: string
): CommerceOfficeState {
  let byOffice = STATE_BY_DB.get(db);
  if (!byOffice) {
    byOffice = new Map();
    STATE_BY_DB.set(db, byOffice);
  }
  const key = `${tenantId}:${officeId}`;
  let state = byOffice.get(key);
  if (!state) {
    state = seedOfficeCommerceState(db, tenantId, officeId);
    byOffice.set(key, state);
  }
  return state;
}

export function stripProductVariants(detail: ProductDetailDto): ProductDto {
  return {
    id: detail.id,
    tenantId: detail.tenantId,
    officeId: detail.officeId,
    name: detail.name,
    optionNames: detail.optionNames,
    imageKeys: detail.imageKeys,
    images: presentImages(detail),
    fields: detail.fields,
    status: detail.status,
    archivedAt: detail.archivedAt,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  };
}

export function allOfficeSkus(state: CommerceOfficeState, excludeVariantId?: string): Set<string> {
  const skus = new Set<string>();
  for (const product of state.products) {
    for (const variant of product.variants) {
      if (variant.id === excludeVariantId) continue;
      skus.add(variant.sku.trim().toLowerCase());
    }
  }
  return skus;
}

export function optionComboKey(
  optionNames: readonly string[],
  options: Record<string, string>
): string {
  return optionNames.map((name) => `${name}=${(options[name] ?? "").trim().toLowerCase()}`).join("|");
}

export function validateVariantOptions(
  optionNames: readonly string[],
  options: Record<string, string>,
  fieldPrefix: string
): Array<{ field: string; message: string }> {
  const details: Array<{ field: string; message: string }> = [];
  const expected = new Set(optionNames);
  const providedKeys = Object.keys(options);

  for (const name of optionNames) {
    if (!options[name] || !options[name].trim()) {
      details.push({
        field: `${fieldPrefix}.options.${name}`,
        message: `Option "${name}" is required`,
      });
    }
  }
  for (const key of providedKeys) {
    if (!expected.has(key)) {
      details.push({
        field: `${fieldPrefix}.options.${key}`,
        message: `Unknown option "${key}"`,
      });
    }
  }
  return details;
}

export function validateCustomFieldValues(
  definitions: readonly FieldDefinitionDto[],
  entity: CustomFieldEntity,
  values: Record<string, unknown>,
  fieldPrefix: string,
  checkRequired: boolean
): Array<{ field: string; message: string }> {
  const activeDefs = definitions.filter((d) => d.entity === entity && d.retiredAt === null);
  const defByKey = new Map(activeDefs.map((d) => [d.key, d] as const));
  const details: Array<{ field: string; message: string }> = [];

  for (const [key, raw] of Object.entries(values)) {
    const def = defByKey.get(key);
    if (!def) {
      details.push({
        field: `${fieldPrefix}.${key}`,
        message: `Unknown custom field "${key}"`,
      });
      continue;
    }
    if (raw === null || raw === undefined || raw === "") continue;
    if (def.type === "number" && (typeof raw !== "number" || Number.isNaN(raw))) {
      details.push({ field: `${fieldPrefix}.${key}`, message: `${def.label} must be a number` });
    } else if (def.type === "checkbox" && typeof raw !== "boolean") {
      details.push({ field: `${fieldPrefix}.${key}`, message: `${def.label} must be true or false` });
    } else if (def.type === "select" && (typeof raw !== "string" || !def.options.includes(raw))) {
      details.push({
        field: `${fieldPrefix}.${key}`,
        message: `${def.label} must be one of: ${def.options.join(", ")}`,
      });
    } else if (
      def.type === "multiselect" &&
      (!Array.isArray(raw) || raw.some((v) => typeof v !== "string" || !def.options.includes(v)))
    ) {
      details.push({
        field: `${fieldPrefix}.${key}`,
        message: `${def.label} contains an invalid option`,
      });
    }
  }

  if (checkRequired) {
    for (const def of activeDefs) {
      if (!def.required) continue;
      const val = values[def.key];
      const empty =
        val === undefined ||
        val === null ||
        val === "" ||
        (Array.isArray(val) && val.length === 0);
      if (empty) {
        details.push({ field: `${fieldPrefix}.${def.key}`, message: `${def.label} is required` });
      }
    }
  }

  return details;
}

export function findVariantInState(
  state: CommerceOfficeState,
  variantId: string
): { product: ProductDetailDto; variant: ProductVariantDto } | null {
  for (const product of state.products) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (variant) return { product, variant };
  }
  return null;
}

export function validateCreateProductVariants(
  state: CommerceOfficeState,
  optionNames: readonly string[],
  fields: Record<string, unknown>,
  variants: ReadonlyArray<{
    readonly sku: string;
    readonly options: Record<string, string>;
    readonly fields: Record<string, unknown>;
  }>
): {
  readonly validationDetails: Array<{ field: string; message: string }>;
  readonly duplicateSkuDetails: Array<{ field: string; message: string }>;
} {
  const validationDetails = validateCustomFieldValues(
    state.fieldDefinitions,
    "product",
    fields,
    "fields",
    true
  );
  const existingSkus = allOfficeSkus(state);
  const seenSkus = new Set<string>();
  const seenCombos = new Set<string>();
  const duplicateSkuDetails: Array<{ field: string; message: string }> = [];

  variants.forEach((variant, index) => {
    const normalizedSku = variant.sku.trim().toLowerCase();
    if (existingSkus.has(normalizedSku) || seenSkus.has(normalizedSku)) {
      duplicateSkuDetails.push({
        field: `variants.${index}.sku`,
        message: `SKU "${variant.sku}" already exists in this office`,
      });
    }
    seenSkus.add(normalizedSku);

    validationDetails.push(
      ...validateVariantOptions(optionNames, variant.options, `variants.${index}`)
    );

    const combo = optionComboKey(optionNames, variant.options);
    if (seenCombos.has(combo)) {
      validationDetails.push({
        field: `variants.${index}.options`,
        message: "Duplicate option combination in variants list",
      });
    }
    seenCombos.add(combo);

    validationDetails.push(
      ...validateCustomFieldValues(
        state.fieldDefinitions,
        "variant",
        variant.fields,
        `variants.${index}.fields`,
        true
      )
    );
  });

  return { validationDetails, duplicateSkuDetails };
}
