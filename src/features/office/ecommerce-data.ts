import { assetPath } from "@/lib/asset-path";
import { SEED_IDS } from "@/lib/seed-ids";

export const ECOMMERCE_OFFICE_ID: string = SEED_IDS.office.chittagong;
export const ECOMMERCE_STORAGE_KEY = "qrew_office_ecommerce_v1";
export const PRODUCTS_PAGE_SIZE = 10;

export const ORDER_STATUSES = [
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number] | (string & {});
export type StockStatus = "In Stock" | "Low Stock" | "Out of Stock";

export type CustomFieldValues = Record<string, string | number | boolean>;

export interface OrderItem {
  product: string;
  quantity: number;
  productId?: string;
  unitPrice?: number;
}

export interface EcommerceOrder {
  id: string;
  customer: string;
  customerId?: string;
  email: string;
  phone: string;
  date: string;
  items: OrderItem[];
  total: number;
  paymentStatus: string;
  paymentReference: string;
  status: OrderStatus;
  address: string;
  shippingMethod: string;
  shippingReference: string;
  stockCommitted?: boolean;
  stockDeducted?: boolean;
  customFields?: CustomFieldValues;
}

export interface EcommerceProduct {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  committed: number;
  unavailable: number;
  incoming: number;
  minimum: number;
  image: string | null;
  category: string;
  description: string;
  archived?: boolean;
  customFields?: CustomFieldValues;
}

export interface EcommerceCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  archived?: boolean;
  customFields?: CustomFieldValues;
}

export interface EcommerceReview {
  id: string;
  orderId: string;
  product: string;
  productId?: string;
  customer: string;
  customerId?: string;
  rating: number;
  comment: string;
  date: string;
  status: "Published" | "Hidden";
}

export interface StockMovement {
  id?: string;
  productId: string;
  productName?: string;
  sku?: string;
  transactionType?: string;
  reason?: string;
  previousStock: number;
  change: number;
  updatedStock: number;
  date: string;
  type: string;
  supplierId?: string;
  supplierName?: string;
  referenceNumber?: string;
  notes?: string;
  purchaseCost?: number;
  performedBy?: string;
}

export interface EcommerceSupplier {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  notes: string;
  status: "Active" | "Inactive" | (string & {});
  archived?: boolean;
  customFields?: CustomFieldValues;
}

export interface EcommerceState {
  products: EcommerceProduct[];
  orders: EcommerceOrder[];
  customers: EcommerceCustomer[];
  reviews: EcommerceReview[];
  stockHistory: StockMovement[];
  suppliers: EcommerceSupplier[];
}

const INITIAL_REVIEWS: EcommerceReview[] = [
  {
    id: "REV-2046-HNY",
    orderId: "ORD-1046",
    product: "Sundarban Honey",
    customer: "Farzana Islam",
    rating: 5,
    comment: "Rich, natural flavor and the packaging arrived in excellent condition.",
    date: "2026-11-25",
    status: "Published",
  },
  {
    id: "REV-2046-TOTE",
    orderId: "ORD-1046",
    product: "Jute Market Tote",
    customer: "Farzana Islam",
    rating: 4,
    comment: "Well made and roomy enough for my weekly market shopping.",
    date: "2026-11-25",
    status: "Hidden",
  },
  {
    id: "REV-2044-TEA",
    orderId: "ORD-1044",
    product: "Chittagong Tea",
    customer: "Tania Sultana",
    rating: 4,
    comment: "A smooth cup with a lovely aroma. I would order it again.",
    date: "2026-11-24",
    status: "Published",
  },
  {
    id: "REV-1039-BAM",
    orderId: "ORD-1039",
    product: "Bamboo Desk Organizer",
    customer: "Arif Hossain",
    rating: 5,
    comment: "Neat finish and a useful fit for my home office desk.",
    date: "2026-11-18",
    status: "Published",
  },
];

const INITIAL_ORDERS: EcommerceOrder[] = [
  {
    id: "ORD-1048",
    customer: "Nadia Rahman",
    email: "nadia.rahman@example.com",
    phone: "+880 1712-345678",
    date: "2026-11-25",
    items: [{ product: "Sundarban Honey", quantity: 2 }],
    total: 1850,
    paymentStatus: "Paid",
    paymentReference: "TXN-7K42Q",
    status: "Pending",
    address: "House 18, Road 7, Dhanmondi, Dhaka 1205",
    shippingMethod: "Standard courier",
    shippingReference: "Awaiting dispatch",
  },
  {
    id: "ORD-1047",
    customer: "Imran Chowdhury",
    email: "imran.c@example.com",
    phone: "+880 1811-234567",
    date: "2026-11-24",
    items: [{ product: "Chittagong Tea", quantity: 3 }],
    total: 2400,
    paymentStatus: "Cash on delivery",
    paymentReference: "COD",
    status: "Processing",
    address: "Flat 4B, 22 Agrabad C/A, Chattogram 4100",
    shippingMethod: "Express courier",
    shippingReference: "QW-883104",
  },
  {
    id: "ORD-1046",
    customer: "Farzana Islam",
    email: "farzana.islam@example.com",
    phone: "+880 1915-987654",
    date: "2026-11-23",
    items: [
      { product: "Jute Market Tote", quantity: 1 },
      { product: "Sundarban Honey", quantity: 1 },
    ],
    total: 1550,
    paymentStatus: "Paid",
    paymentReference: "TXN-3P91M",
    status: "Delivered",
    address: "12/B Khulna Road, Sonadanga, Khulna 9100",
    shippingMethod: "Standard courier",
    shippingReference: "QW-883021",
  },
  {
    id: "ORD-1045",
    customer: "Sabbir Ahmed",
    email: "sabbir.a@example.com",
    phone: "+880 1610-456789",
    date: "2026-11-22",
    items: [{ product: "Bamboo Desk Organizer", quantity: 2 }],
    total: 1900,
    paymentStatus: "Payment due",
    paymentReference: "INV-1045",
    status: "Pending",
    address: "House 9, Block C, Bashundhara R/A, Dhaka 1229",
    shippingMethod: "Standard courier",
    shippingReference: "Awaiting dispatch",
  },
  {
    id: "ORD-1044",
    customer: "Tania Sultana",
    email: "tania.s@example.com",
    phone: "+880 1777-112233",
    date: "2026-11-21",
    items: [
      { product: "Chittagong Tea", quantity: 1 },
      { product: "Jute Market Tote", quantity: 1 },
    ],
    total: 1500,
    paymentStatus: "Paid",
    paymentReference: "TXN-8D13R",
    status: "Shipped",
    address: "3 Lake Drive, Sonadanga, Khulna 9100",
    shippingMethod: "Express courier",
    shippingReference: "QW-882794",
  },
  {
    id: "ORD-1039",
    customer: "Arif Hossain",
    email: "arif.hossain@example.com",
    phone: "+880 1855-223344",
    date: "2026-11-18",
    items: [{ product: "Bamboo Desk Organizer", quantity: 1 }],
    total: 950,
    paymentStatus: "Paid",
    paymentReference: "TXN-2A16C",
    status: "Delivered",
    address: "House 6, Road 2, Nasirabad, Chattogram 4000",
    shippingMethod: "Standard courier",
    shippingReference: "QW-882305",
  },
];

const INITIAL_PRODUCTS: EcommerceProduct[] = [
  {
    id: "PRD-1001",
    name: "Sundarban Honey",
    sku: "QW-HNY-250",
    price: 850,
    stock: 4,
    committed: 0,
    unavailable: 0,
    incoming: 0,
    minimum: 5,
    image: "honey",
    category: "Food & Beverage",
    description: "Raw honey collected from the Sundarbans, packed in a 250g jar.",
  },
  {
    id: "PRD-1002",
    name: "Chittagong Tea",
    sku: "QW-TEA-100",
    price: 800,
    stock: 28,
    committed: 0,
    unavailable: 0,
    incoming: 0,
    minimum: 6,
    image: "tea",
    category: "Food & Beverage",
    description: "Locally sourced black tea from the Chittagong Hill Tracts.",
  },
  {
    id: "PRD-1003",
    name: "Jute Market Tote",
    sku: "QW-JUT-014",
    price: 700,
    stock: 3,
    committed: 0,
    unavailable: 0,
    incoming: 0,
    minimum: 5,
    image: "tote",
    category: "Home & Lifestyle",
    description: "Reusable hand-woven jute tote for everyday shopping.",
  },
  {
    id: "PRD-1004",
    name: "Bamboo Desk Organizer",
    sku: "QW-BAM-022",
    price: 950,
    stock: 12,
    committed: 0,
    unavailable: 0,
    incoming: 0,
    minimum: 4,
    image: "bamboo",
    category: "Home & Lifestyle",
    description: "A compact bamboo organizer with divided storage for a tidy desk.",
  },
];

const INITIAL_SUPPLIERS: EcommerceSupplier[] = [
  {
    id: "SUP-1001",
    name: "Sundarban Agro Foods",
    contactPerson: "Abdul Karim",
    email: "sales@sundarbanagro.example",
    phone: "+880 1711-100100",
    address: "Khulna Industrial Zone, Khulna",
    website: "https://sundarbanagro.example",
    notes: "Primary honey and food-beverage supplier.",
    status: "Active",
  },
  {
    id: "SUP-1002",
    name: "Sylhet Tea Growers",
    contactPerson: "Sharmeen Akter",
    email: "orders@sylhetteagrowers.example",
    phone: "+880 1811-200200",
    address: "Airport Road, Sylhet",
    website: "https://sylhetteagrowers.example",
    notes: "Tea and seasonal product supplier.",
    status: "Active",
  },
];

export function buildSeedEcommerceState(): EcommerceState {
  const products: EcommerceProduct[] = structuredClone(INITIAL_PRODUCTS);
  const orders: EcommerceOrder[] = structuredClone(INITIAL_ORDERS);
  const reviews: EcommerceReview[] = structuredClone(INITIAL_REVIEWS);
  const suppliers: EcommerceSupplier[] = structuredClone(INITIAL_SUPPLIERS);
  const customers: EcommerceCustomer[] = [];

  orders.forEach((order) => {
    let customer = customers.find((item) => item.email.toLowerCase() === order.email.toLowerCase());
    if (!customer) {
      customer = {
        id: `CUS-${String(customers.length + 1).padStart(4, "0")}`,
        name: order.customer,
        email: order.email,
        phone: order.phone,
        address: order.address,
        archived: false,
      };
      customers.push(customer);
    }
    order.customerId = customer.id;
    order.items.forEach((item) => {
      const product = products.find((entry) => entry.name === item.product);
      if (product) {
        item.productId = product.id;
        item.unitPrice = product.price;
      }
    });
  });

  reviews.forEach((review) => {
    const product = products.find((item) => item.name === review.product);
    const customer = customers.find((item) => item.name === review.customer);
    if (product) review.productId = product.id;
    if (customer) review.customerId = customer.id;
  });

  const stockHistory: StockMovement[] = [];
  products.forEach((product) => {
    const fulfilledItems = orders
      .filter((order) => order.status === "Shipped" || order.status === "Delivered")
      .flatMap((order) =>
        order.items
          .filter((item) => item.productId === product.id)
          .map((item) => ({ order, item }))
      )
      .sort((a, b) => a.order.date.localeCompare(b.order.date));

    let stock = product.stock + fulfilledItems.reduce((sum, entry) => sum + entry.item.quantity, 0);
    stockHistory.push({
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      previousStock: 0,
      change: stock,
      updatedStock: stock,
      date: "2026-11-17T09:00:00+06:00",
      type: "Opening balance",
    });
    fulfilledItems.forEach(({ order, item }) => {
      const previousStock = stock;
      stock -= item.quantity;
      stockHistory.push({
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        previousStock,
        change: -item.quantity,
        updatedStock: stock,
        date: `${order.date}T12:00:00+06:00`,
        type: `Order ${order.id}`,
      });
    });
  });

  products.forEach((product) => {
    product.committed = 0;
  });
  orders.forEach((order) => {
    if (order.status === "Pending" || order.status === "Processing") {
      order.stockCommitted = true;
      order.stockDeducted = false;
      order.items.forEach((item) => {
        const product = products.find((entry) => entry.id === item.productId);
        if (product) product.committed += item.quantity;
      });
    } else if (order.status === "Shipped" || order.status === "Delivered") {
      order.stockCommitted = false;
      order.stockDeducted = true;
    } else {
      order.stockCommitted = false;
      order.stockDeducted = false;
    }
  });

  return { products, orders, customers, reviews, stockHistory, suppliers };
}

export function loadEcommerceState(): EcommerceState {
  const seed = buildSeedEcommerceState();
  if (typeof window === "undefined") return seed;
  try {
    const raw = window.localStorage.getItem(ECOMMERCE_STORAGE_KEY);
    if (!raw) {
      saveEcommerceState(seed);
      return seed;
    }
    const saved = JSON.parse(raw) as Partial<EcommerceState> | null;
    if (!saved || !Array.isArray(saved.products) || !Array.isArray(saved.stockHistory)) {
      return seed;
    }
    const normalizedProducts = saved.products.map((p) => ({
      ...p,
      stock: Math.max(0, Number(p.stock) || 0),
      committed: Math.max(0, Number(p.committed) || 0),
      unavailable: Math.max(0, Number(p.unavailable) || 0),
      incoming: Math.max(0, Number(p.incoming) || 0),
    }));
    return {
      products: normalizedProducts,
      orders: Array.isArray(saved.orders) ? saved.orders : seed.orders,
      customers: Array.isArray(saved.customers) ? saved.customers : seed.customers,
      reviews: Array.isArray(saved.reviews) ? saved.reviews : seed.reviews,
      stockHistory: saved.stockHistory,
      suppliers: Array.isArray(saved.suppliers) ? saved.suppliers : seed.suppliers,
    };
  } catch {
    return seed;
  }
}

export function saveEcommerceState(state: EcommerceState): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(
      ECOMMERCE_STORAGE_KEY,
      JSON.stringify({
        products: state.products,
        orders: state.orders,
        customers: state.customers,
        reviews: state.reviews,
        stockHistory: state.stockHistory,
        suppliers: state.suppliers,
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function isEcommerceOffice(officeId?: string | null): boolean {
  return officeId === ECOMMERCE_OFFICE_ID;
}

export function formatMoney(amount: number, currencySymbol?: string): string {
  if (currencySymbol && currencySymbol !== "৳") {
    return `${currencySymbol}${new Intl.NumberFormat("en-BD", {
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0)}`;
  }
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatProductPrice(amount: number, currencySymbol = "৳"): string {
  return `${currencySymbol}${new Intl.NumberFormat("en-BD", {
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0)}`;
}

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function statusClass(status: string): string {
  return status.toLowerCase().replace(/\s+/g, "-");
}

export function productAvailable(product: Pick<EcommerceProduct, "stock" | "committed" | "unavailable">): number {
  return Math.max(
    0,
    (Number(product.stock) || 0) -
      (Number(product.committed) || 0) -
      (Number(product.unavailable) || 0)
  );
}

export function productStockStatus(
  product: Pick<EcommerceProduct, "stock" | "committed" | "unavailable" | "minimum">
): StockStatus {
  const available = productAvailable(product);
  if (available <= 0) return "Out of Stock";
  if (available <= product.minimum) return "Low Stock";
  return "In Stock";
}

export function productImage(kind?: string | null): string {
  if (!kind) return "";
  if (
    kind.startsWith("data:image/") ||
    kind.startsWith("http://") ||
    kind.startsWith("https://") ||
    kind.startsWith("/")
  ) {
    return kind;
  }
  const catalogPhotos: Record<string, string> = {
    honey: "/assets/products/sundarban-honey.png",
    tea: "/assets/products/chittagong-tea.png",
    tote: "/assets/products/jute-tote.png",
    bamboo: "/assets/products/bamboo-organizer.png",
  };
  return catalogPhotos[kind] ? assetPath(catalogPhotos[kind]) : "";
}

export function reviewMetrics(productId: string, reviews: EcommerceReview[]) {
  const allReviews = reviews.filter((review) => review.productId === productId);
  const published = allReviews.filter((review) => review.status === "Published");
  return {
    total: allReviews.length,
    count: published.length,
    average: published.length
      ? published.reduce((sum, review) => sum + review.rating, 0) / published.length
      : 0,
    distribution: [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: published.filter((review) => review.rating === rating).length,
    })),
  };
}

export function productUnitsSold(productId: string, orders: EcommerceOrder[]): number {
  return orders
    .filter((order) => order.status === "Shipped" || order.status === "Delivered")
    .reduce(
      (sum, order) =>
        sum +
        order.items
          .filter((item) => item.productId === productId)
          .reduce((itemSum, item) => itemSum + item.quantity, 0),
      0
    );
}

export function productRevenue(productId: string, orders: EcommerceOrder[]): number {
  return orders
    .filter((order) => order.status === "Shipped" || order.status === "Delivered")
    .reduce(
      (sum, order) =>
        sum +
        order.items
          .filter((item) => item.productId === productId)
          .reduce((itemSum, item) => itemSum + item.quantity * (item.unitPrice || 0), 0),
      0
    );
}

export function nextEcommerceId(records: Array<{ id?: string }>, prefix: string): string {
  const next =
    records.reduce((max, record) => {
      if (!record.id || typeof record.id !== "string") return max;
      const suffix = Number(record.id.replace(`${prefix}-`, ""));
      return Number.isFinite(suffix) ? Math.max(max, suffix) : max;
    }, 0) + 1;
  return `${prefix}-${String(next).padStart(4, "0")}`;
}
