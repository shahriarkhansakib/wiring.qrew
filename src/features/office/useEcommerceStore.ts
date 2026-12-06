"use client";

import { useSyncExternalStore } from "react";
import type { OfficePageId } from "@/lib/office-sections-config";
import {
  buildSeedEcommerceState,
  loadEcommerceState,
  nextEcommerceId,
  productAvailable,
  saveEcommerceState,
  type CustomFieldValues,
  type EcommerceCustomer,
  type EcommerceOrder,
  type EcommerceProduct,
  type EcommerceState,
  type EcommerceSupplier,
  type OrderStatus,
  type StockMovement,
} from "./ecommerce-data";

export interface ActionResult {
  ok: boolean;
  tone: "success" | "warning" | "danger";
  message: string;
  supplierId?: string;
}

class EcommerceController {
  private state: EcommerceState = buildSeedEcommerceState();
  private hydrated = false;
  private listeners = new Set<() => void>();
  private serverSnapshot = this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getServerSnapshot = (): EcommerceState => this.serverSnapshot;

  getSnapshot = (): EcommerceState => {
    if (typeof window !== "undefined" && !this.hydrated) {
      this.hydrated = true;
      this.state = loadEcommerceState();
    }
    return this.state;
  };

  private commit(next: EcommerceState) {
    this.state = next;
    saveEcommerceState(next);
    this.listeners.forEach((l) => l());
  }

  private recordMovement(
    draft: EcommerceState,
    product: EcommerceProduct,
    previousStock: number,
    updatedStock: number,
    type: string,
    performedBy: string,
    details: Partial<StockMovement> = {}
  ) {
    draft.stockHistory.push({
      id: nextEcommerceId(draft.stockHistory, "MOV"),
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      transactionType:
        details.transactionType || (updatedStock >= previousStock ? "Stock In" : "Stock Out"),
      reason: details.reason || type,
      previousStock,
      change: updatedStock - previousStock,
      updatedStock,
      date: new Date().toISOString(),
      type,
      supplierId: details.supplierId || "",
      supplierName: details.supplierName || "",
      referenceNumber: details.referenceNumber || "",
      notes: details.notes || "",
      purchaseCost: details.purchaseCost,
      performedBy,
    });
  }

  changeOrderStatus(
    orderId: string,
    nextStatus: OrderStatus,
    performedBy = "Current User"
  ): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const order = draft.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, tone: "danger", message: "Order not found." };
    if (order.status === nextStatus) {
      return { ok: true, tone: "success", message: `${orderId} is already ${nextStatus}.` };
    }

    if (nextStatus === "Pending" || nextStatus === "Processing") {
      if (!order.stockCommitted && !order.stockDeducted) {
        for (const item of order.items) {
          const product = draft.products.find((entry) => entry.id === item.productId);
          if (!product) {
            return {
              ok: false,
              tone: "danger",
              message: `Product ${item.product || "item"} could not be found.`,
            };
          }
          if (productAvailable(product) < item.quantity) {
            return {
              ok: false,
              tone: "danger",
              message: `Insufficient available stock for ${product.name}.`,
            };
          }
        }
        order.items.forEach((item) => {
          const product = draft.products.find((entry) => entry.id === item.productId);
          if (product) product.committed = (Number(product.committed) || 0) + item.quantity;
        });
        order.stockCommitted = true;
      }
    } else if (nextStatus === "Shipped" || nextStatus === "Delivered") {
      if (!order.stockDeducted) {
        for (const item of order.items) {
          const product = draft.products.find((entry) => entry.id === item.productId);
          if (!product) {
            return {
              ok: false,
              tone: "danger",
              message: `Product ${item.product || "item"} could not be found.`,
            };
          }
          if (productAvailable(product) < item.quantity) {
            return {
              ok: false,
              tone: "danger",
              message: `Insufficient available stock for ${product.name}.`,
            };
          }
        }
        order.items.forEach((item) => {
          const product = draft.products.find((entry) => entry.id === item.productId);
          if (!product) return;
          if (order.stockCommitted) {
            product.committed = Math.max(0, (Number(product.committed) || 0) - item.quantity);
          }
          const previousStock = product.stock;
          product.stock = Math.max(0, product.stock - item.quantity);
          this.recordMovement(draft, product, previousStock, product.stock, `Order ${order.id}`, performedBy, {
            transactionType: "Order Fulfillment",
            reason: "Customer order fulfilled",
            referenceNumber: order.id,
            notes: `${item.quantity} unit(s) deducted for order ${order.id}`,
          });
        });
        order.stockCommitted = false;
        order.stockDeducted = true;
      }
    } else if (nextStatus === "Cancelled") {
      if (order.stockCommitted) {
        order.items.forEach((item) => {
          const product = draft.products.find((entry) => entry.id === item.productId);
          if (!product) return;
          product.committed = Math.max(0, (Number(product.committed) || 0) - item.quantity);
          this.recordMovement(draft, product, product.stock, product.stock, `Order ${order.id}`, performedBy, {
            transactionType: "Stock Reservation Release",
            reason: "Customer order cancelled",
            referenceNumber: order.id,
            notes: `${item.quantity} reserved unit(s) released`,
          });
        });
        order.stockCommitted = false;
      }
    }

    order.status = nextStatus;
    this.commit(draft);
    return { ok: true, tone: "success", message: `${orderId} status updated to ${nextStatus}.` };
  }

  toggleReviewStatus(reviewId: string) {
    const draft = structuredClone(this.getSnapshot());
    const review = draft.reviews.find((r) => r.id === reviewId);
    if (!review) return;
    review.status = review.status === "Published" ? "Hidden" : "Published";
    this.commit(draft);
  }

  saveCustomer(
    customerId: string | null,
    values: Omit<EcommerceCustomer, "id" | "archived">
  ): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const email = values.email.trim();
    const duplicate = email
      ? draft.customers
          .filter((c) => !c.archived)
          .some((c) => c.id !== customerId && c.email.toLowerCase() === email.toLowerCase())
      : false;
    if (duplicate) {
      return { ok: false, tone: "warning", message: "A customer with this email already exists." };
    }
    const existing = customerId ? draft.customers.find((c) => c.id === customerId) : null;
    if (existing) {
      Object.assign(existing, values, { email, archived: false });
    } else {
      draft.customers.push({
        id: nextEcommerceId(draft.customers, "CUS"),
        ...values,
        email,
        archived: false,
      });
    }
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: existing ? "Customer updated." : "Customer added.",
    };
  }

  archiveCustomer(customerId: string): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const customer = draft.customers.find((c) => c.id === customerId);
    if (!customer) return { ok: false, tone: "danger", message: "Customer not found." };
    customer.archived = true;
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: "Customer removed. Order history was preserved.",
    };
  }

  saveProduct(
    productId: string | null,
    values: {
      name: string;
      sku: string;
      price: number;
      category: string;
      image: string | null;
      description: string;
      minimum: number;
      initialStock?: number;
      customFields?: CustomFieldValues;
    },
    performedBy = "Current User"
  ): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const sku = values.sku.trim();
    const duplicateSku = sku
      ? draft.products.some(
          (item) => item.id !== productId && item.sku.toLowerCase() === sku.toLowerCase()
        )
      : false;
    if (duplicateSku) {
      return { ok: false, tone: "warning", message: "A product with this SKU already exists." };
    }

    const existing = productId ? draft.products.find((p) => p.id === productId) : null;
    if (existing) {
      Object.assign(existing, {
        name: values.name,
        sku,
        price: values.price,
        category: values.category,
        image: values.image,
        description: values.description,
        minimum: values.minimum,
        customFields: { ...(existing.customFields || {}), ...(values.customFields || {}) },
        archived: false,
      });
    } else {
      const initialStock = Math.max(0, Number(values.initialStock) || 0);
      const added: EcommerceProduct = {
        id: nextEcommerceId(draft.products, "PRD"),
        name: values.name,
        sku,
        price: values.price,
        category: values.category,
        image: values.image,
        description: values.description,
        minimum: values.minimum,
        stock: initialStock,
        committed: 0,
        unavailable: 0,
        incoming: 0,
        archived: false,
        customFields: values.customFields || {},
      };
      draft.products.push(added);
      if (initialStock > 0) {
        this.recordMovement(draft, added, 0, initialStock, "Initial stock", performedBy);
      }
    }

    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: existing ? "Product updated." : "Product added.",
    };
  }

  archiveProduct(productId: string): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const product = draft.products.find((p) => p.id === productId);
    if (!product) return { ok: false, tone: "danger", message: "Product not found." };
    product.archived = true;
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: "Product archived. Order and stock history was preserved.",
    };
  }

  restoreProduct(productId: string): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const product = draft.products.find((p) => p.id === productId);
    if (!product) return { ok: false, tone: "danger", message: "Product not found." };
    if (!product.archived) {
      return { ok: false, tone: "warning", message: "Product is already active." };
    }
    product.archived = false;
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: "Product restored.",
    };
  }

  deleteArchivedProduct(productId: string): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const product = draft.products.find((p) => p.id === productId);
    if (!product) return { ok: false, tone: "danger", message: "Product not found." };
    if (!product.archived) {
      return {
        ok: false,
        tone: "warning",
        message: "Archive the product before permanently deleting it.",
      };
    }

    const dependentOrder = draft.orders.find(
      (order) =>
        !order.stockDeducted && order.items.some((item) => item.productId === productId)
    );
    if (dependentOrder) {
      return {
        ok: false,
        tone: "warning",
        message: `Cannot permanently delete this product while order ${dependentOrder.id} still needs it.`,
      };
    }

    draft.products = draft.products.filter((item) => item.id !== productId);
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: "Product permanently deleted. Order and stock history was preserved.",
    };
  }

  adjustStock(
    productId: string,
    action: "add" | "reduce",
    values: {
      quantity: number;
      reason: string;
      supplierId?: string;
      purchaseCost?: number;
      referenceNumber?: string;
      notes?: string;
    },
    performedBy = "Current User"
  ): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const product = draft.products.find((p) => p.id === productId);
    if (!product || !values.reason || !Number.isInteger(values.quantity) || values.quantity <= 0) {
      return {
        ok: false,
        tone: "warning",
        message: "Select a product and enter a positive whole-number quantity.",
      };
    }

    if (action === "add" && values.reason === "New Purchase" && !values.supplierId) {
      return { ok: false, tone: "warning", message: "Select a supplier for a New Purchase." };
    }

    if (action === "reduce") {
      const avail = productAvailable(product);
      if (values.quantity > avail) {
        return {
          ok: false,
          tone: "danger",
          message: `Cannot reduce more than the ${avail} available units.`,
        };
      }
      const previousStock = product.stock;
      product.stock = Math.max(0, previousStock - values.quantity);
      if (values.reason === "Damaged" || values.reason === "Expired") {
        product.unavailable = (Number(product.unavailable) || 0) + values.quantity;
      }
      this.recordMovement(draft, product, previousStock, product.stock, values.reason, performedBy, {
        transactionType: "Stock Out",
        reason: values.reason,
        referenceNumber: values.referenceNumber,
        notes: values.notes,
      });
      this.commit(draft);
      return {
        ok: true,
        tone: "success",
        message: `${values.quantity} unit(s) reduced from ${product.name}.`,
      };
    }

    const previousStock = product.stock;
    product.stock = previousStock + values.quantity;
    const supplier = draft.suppliers.find((s) => s.id === values.supplierId);
    this.recordMovement(draft, product, previousStock, product.stock, values.reason, performedBy, {
      transactionType: "Stock In",
      reason: values.reason,
      supplierId: supplier?.id || "",
      supplierName: supplier?.name || "",
      referenceNumber: values.referenceNumber,
      notes: values.notes,
      purchaseCost: values.purchaseCost,
    });
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: `${values.quantity} unit(s) added to ${product.name}.`,
    };
  }

  saveSupplier(
    supplierId: string | null,
    values: Omit<EcommerceSupplier, "id" | "archived">
  ): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const name = values.name.trim();
    const email = values.email.trim().toLowerCase();
    const phone = values.phone.trim();

    if (!name) return { ok: false, tone: "warning", message: "Supplier name is required." };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, tone: "warning", message: "Enter a valid supplier email address." };
    }
    if (phone && !/^[+]?[\d\s().-]{7,40}$/.test(phone)) {
      return { ok: false, tone: "warning", message: "Enter a valid supplier phone number." };
    }

    const duplicate = draft.suppliers.some(
      (item) =>
        item.id !== supplierId &&
        !item.archived &&
        (item.name.toLowerCase() === name.toLowerCase() ||
          (email && item.email && item.email.toLowerCase() === email))
    );
    if (duplicate) {
      return {
        ok: false,
        tone: "warning",
        message: "A supplier with this name or email already exists.",
      };
    }

    const existing = supplierId ? draft.suppliers.find((s) => s.id === supplierId) : null;
    const savedSupplierId = existing?.id || nextEcommerceId(draft.suppliers, "SUP");
    if (existing) {
      Object.assign(existing, { ...values, name, email, phone });
    } else {
      draft.suppliers.push({
        id: savedSupplierId,
        ...values,
        name,
        email,
        phone,
        archived: false,
      });
    }
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: existing ? "Supplier updated." : "Supplier added.",
      supplierId: savedSupplierId,
    };
  }

  createOrder(
    values: {
      customerName: string;
      email: string;
      phone: string;
      address: string;
      productId: string;
      quantity: number;
      paymentStatus: string;
      shippingMethod: string;
      status: OrderStatus;
      customFields?: CustomFieldValues;
    },
    performedBy = "Current User"
  ): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const product = draft.products.find((p) => p.id === values.productId && !p.archived);
    if (!product) {
      return { ok: false, tone: "danger", message: "Select a valid product." };
    }
    const qty = Math.max(1, Math.floor(Number(values.quantity) || 1));
    const existingCustomer = draft.customers.find(
      (c) => !c.archived && c.email.toLowerCase() === values.email.trim().toLowerCase()
    );
    const id = nextEcommerceId(draft.orders, "ORD");
    const newOrder: EcommerceOrder = {
      id,
      customer: values.customerName.trim() || existingCustomer?.name || "Walk-in Customer",
      customerId: existingCustomer?.id,
      email: values.email.trim() || existingCustomer?.email || "",
      phone: values.phone.trim() || existingCustomer?.phone || "",
      date: new Date().toISOString().slice(0, 10),
      items: [
        {
          product: product.name,
          productId: product.id,
          quantity: qty,
          unitPrice: product.price,
        },
      ],
      total: (Number(product.price) || 0) * qty,
      paymentStatus: values.paymentStatus || "Payment due",
      paymentReference: id,
      status: values.status || "Pending",
      address: values.address.trim() || existingCustomer?.address || "",
      shippingMethod: values.shippingMethod || "Standard courier",
      shippingReference: "Awaiting dispatch",
      customFields: values.customFields || {},
    };
    draft.orders.unshift(newOrder);
    this.commit(draft);
    if (values.status === "Pending" || values.status === "Processing") {
      this.changeOrderStatus(id, values.status, performedBy);
    }
    return { ok: true, tone: "success", message: `Order ${id} created.` };
  }

  updateOrderCustomFields(orderId: string, customFields: CustomFieldValues): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const order = draft.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, tone: "danger", message: "Order not found." };
    order.customFields = { ...(order.customFields || {}), ...customFields };
    this.commit(draft);
    return { ok: true, tone: "success", message: `Order ${orderId} updated.` };
  }

  toggleSupplierStatus(supplierId: string): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const supplier = draft.suppliers.find((s) => s.id === supplierId);
    if (!supplier) return { ok: false, tone: "danger", message: "Supplier not found." };
    supplier.status = supplier.status === "Active" ? "Inactive" : "Active";
    this.commit(draft);
    return {
      ok: true,
      tone: "success",
      message: `${supplier.name} ${supplier.status === "Active" ? "activated" : "deactivated"}.`,
    };
  }

  deleteSupplier(supplierId: string, forceDeactivate = false): ActionResult {
    const draft = structuredClone(this.getSnapshot());
    const supplier = draft.suppliers.find((s) => s.id === supplierId);
    if (!supplier) return { ok: false, tone: "danger", message: "Supplier not found." };
    if (forceDeactivate) {
      supplier.status = "Inactive";
      this.commit(draft);
      return { ok: true, tone: "success", message: `${supplier.name} deactivated.` };
    }
    supplier.archived = true;
    this.commit(draft);
    return { ok: true, tone: "success", message: "Supplier deleted." };
  }

  clearRenamedFieldData(pageId: OfficePageId, fieldKeys: string[]): void {
    if (fieldKeys.length === 0) return;
    const draft = structuredClone(this.getSnapshot());
    const clearCustom = (cf?: CustomFieldValues) => {
      if (!cf) return;
      fieldKeys.forEach((k) => {
        delete cf[k];
      });
    };

    if (pageId === "customers") {
      draft.customers.forEach((c) => {
        clearCustom(c.customFields);
        if (fieldKeys.includes("name")) c.name = "";
        if (fieldKeys.includes("email")) c.email = "";
        if (fieldKeys.includes("phone")) c.phone = "";
        if (fieldKeys.includes("address")) c.address = "";
      });
    } else if (pageId === "products" || pageId === "inventory") {
      draft.products.forEach((p) => {
        clearCustom(p.customFields);
        if (fieldKeys.includes("name")) p.name = "";
        if (fieldKeys.includes("sku")) p.sku = "";
        if (fieldKeys.includes("category")) p.category = "";
        if (fieldKeys.includes("description")) p.description = "";
        if (fieldKeys.includes("price")) p.price = 0;
        if (fieldKeys.includes("minimum")) p.minimum = 0;
      });
    } else if (pageId === "suppliers") {
      draft.suppliers.forEach((s) => {
        clearCustom(s.customFields);
        if (fieldKeys.includes("name")) s.name = "";
        if (fieldKeys.includes("contactPerson")) s.contactPerson = "";
        if (fieldKeys.includes("email")) s.email = "";
        if (fieldKeys.includes("phone")) s.phone = "";
        if (fieldKeys.includes("address")) s.address = "";
        if (fieldKeys.includes("website")) s.website = "";
        if (fieldKeys.includes("notes")) s.notes = "";
      });
    } else if (pageId === "orders") {
      draft.orders.forEach((o) => {
        clearCustom(o.customFields);
        if (fieldKeys.includes("customer")) o.customer = "";
        if (fieldKeys.includes("shippingMethod")) o.shippingMethod = "";
      });
    }

    this.commit(draft);
  }
}

export const ecommerceController = new EcommerceController();

export function useEcommerceStore() {
  const state = useSyncExternalStore(
    ecommerceController.subscribe,
    ecommerceController.getSnapshot,
    ecommerceController.getServerSnapshot
  );
  return { state, controller: ecommerceController };
}
