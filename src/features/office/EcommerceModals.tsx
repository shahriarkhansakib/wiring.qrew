"use client";

import React, { useCallback, useState } from "react";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  ORDER_STATUSES,
  productAvailable,
  productImage,
  productRevenue,
  productStockStatus,
  productUnitsSold,
  reviewMetrics,
  type CustomFieldValues,
  type OrderStatus,
} from "./ecommerce-data";
import { CustomFieldsDetailsGrid, CustomFieldsFormInputs } from "./DynamicFields";
import {
  RatingStars,
  ReviewCard,
  StatusPill,
  StockHistoryTable,
} from "./EcommerceShared";
import { useEcommerceStore } from "./useEcommerceStore";
import { SEED_IDS } from "@/lib/seed-ids";

const PRODUCT_CATEGORIES = [
  "Food & Beverage",
  "Home & Lifestyle",
  "Office Supplies",
  "Other",
];
const CUSTOM_CATEGORY_VALUE = "__custom_category__";
const ADD_NEW_SUPPLIER_VALUE = "__add_new_supplier__";
const ADD_REASONS = [
  "New Purchase",
  "Customer Return (Restock)",
  "Opening Stock",
  "Stock Correction",
  "Transfer In",
  "Other",
];
const REDUCE_REASONS = [
  "Damaged",
  "Lost",
  "Expired",
  "Internal Use",
  "Manual Correction",
  "Supplier Return",
  "Other",
];

function OrderDetailsModalBody({ orderId, officeId }: { orderId: string; officeId: string }) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { showToast } = useUiFeedback();
  const order = state.orders.find((o) => o.id === orderId);
  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const ordersPage = wsConfig.pages.orders;
  const customersPage = wsConfig.pages.customers;
  const [customDraft, setCustomDraft] = useState<CustomFieldValues>(() => ({
    ...(order?.customFields || {}),
  }));
  if (!order) return null;

  const orderStatuses = ordersPage.lists.orderStatuses?.length
    ? ordersPage.lists.orderStatuses
    : [...ORDER_STATUSES];
  const canUpdateStatus = ordersPage.actions.updateStatus !== false;
  const customOrderFields = ordersPage.fields.filter((f) => !f.isSystem && f.showInForm);
  const orderReviews = state.reviews.filter((r) => r.orderId === order.id);

  return (
    <>
      <div className="ec-detail-grid">
        <section className="ec-detail-section">
          <h4>{customersPage.singularName}</h4>
          <strong>{order.customer}</strong>
          <span>{order.email}</span>
          <span>{order.phone}</span>
        </section>
        <section className="ec-detail-section">
          <h4>Delivery address</h4>
          <span>{order.address}</span>
        </section>
        <section className="ec-detail-section">
          <h4>Shipping</h4>
          <span>{order.shippingMethod}</span>
          <span>Reference: {order.shippingReference}</span>
        </section>
        <section className="ec-detail-section">
          <h4>Payment</h4>
          <span>
            <StatusPill status={order.paymentStatus} />
          </span>
          <span>Reference: {order.paymentReference}</span>
        </section>
      </div>

      <CustomFieldsDetailsGrid fields={ordersPage.fields} values={order.customFields} />

      {customOrderFields.length > 0 ? (
        <section className="ec-detail-section ec-detail-items" style={{ marginTop: "12px" }}>
          <h4>Edit Custom {ordersPage.singularName} Fields</h4>
          <div className="ec-form-grid" style={{ marginTop: "8px" }}>
            <CustomFieldsFormInputs
              fields={ordersPage.fields}
              values={customDraft}
              idPrefix={`order-${order.id}`}
              onChange={(key, val) => setCustomDraft((prev) => ({ ...prev, [key]: val }))}
            />
          </div>
          <div style={{ marginTop: "10px" }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                const res = controller.updateOrderCustomFields(order.id, customDraft);
                showToast(res.message, res.tone);
              }}
            >
              Save {ordersPage.singularName} Fields
            </button>
          </div>
        </section>
      ) : null}

      <section className="ec-detail-section ec-detail-items">
        <h4>Items</h4>
        {order.items.map((item, idx) => (
          <div key={`${item.product}_${idx}`} className="ec-detail-item">
            <span>
              {item.product} <span className="ec-muted">× {item.quantity}</span>
            </span>
          </div>
        ))}
        <div className="ec-detail-total">
          <span>Total</span>
          <strong>{formatMoney(order.total, wsConfig.currencySymbol)}</strong>
        </div>
      </section>

      <section className="ec-detail-section ec-review-section">
        <div className="ec-review-section-heading">
          <div>
            <h3>{customersPage.singularName} Reviews</h3>
            <p>Feedback for items in this order</p>
          </div>
        </div>
        {orderReviews.length ? (
          <div className="ec-review-list">
            {orderReviews.map((review) => (
              <div key={review.id} className="ec-review-entry">
                <ReviewCard review={review} />
                <div className="ec-review-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    aria-label={`${review.status === "Published" ? "Hide" : "Publish"} review by ${review.customer}`}
                    onClick={() => controller.toggleReviewStatus(review.id)}
                  >
                    {review.status === "Published" ? "Hide review" : "Publish review"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="ec-review-empty">
            <strong>No reviews yet</strong>
            <span>Feedback for this order will appear here.</span>
          </div>
        )}
      </section>

      <label className="ec-status-control ec-modal-status">
        <span>{ordersPage.singularName} status</span>
        <select
          className="ec-status-select"
          value={order.status}
          disabled={!canUpdateStatus}
          aria-label={`Update status for ${order.id}`}
          onChange={(event) => {
            const res = controller.changeOrderStatus(
              order.id,
              event.target.value as OrderStatus,
              store.data.currentUser?.name
            );
            showToast(res.message, res.tone);
          }}
        >
          {orderStatuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
        <StatusPill status={order.status} />
      </label>
    </>
  );
}

function ProductDetailsModalBody({
  productId,
  officeId,
  onInspectTransaction,
}: {
  productId: string;
  officeId: string;
  onInspectTransaction: (transactionId: string) => void;
}) {
  const { state } = useEcommerceStore();
  const { store } = useQrewStore();
  const [tab, setTab] = useState<"details" | "reviews" | "analytics">("details");

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const productsPage = wsConfig.pages.products;
  const product = state.products.find((p) => p.id === productId);
  if (!product) return null;

  const metrics = reviewMetrics(product.id, state.reviews);
  const imageSrc = productImage(product.image);
  const productReviews = state.reviews.filter((r) => r.productId === product.id);
  const maxRatingCount = Math.max(...metrics.distribution.map((item) => item.count), 1);
  const completedOrderItems = state.orders
    .filter((order) => order.status === "Shipped" || order.status === "Delivered")
    .flatMap((order) =>
      order.items
        .filter((item) => item.productId === product.id)
        .map((item) => ({ order, item }))
    );
  const productHistory = state.stockHistory
    .filter((entry) => entry.productId === product.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <>
      <div className="ec-product-tabs" role="tablist" aria-label="Product details">
        {(["details", "reviews", "analytics"] as const).map((key) => (
          <button
            key={key}
            type="button"
            className={`ec-product-tab${tab === key ? " active" : ""}`}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            {key === "details" ? "Details" : key === "reviews" ? "Reviews" : "Analytics"}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "details" ? (
          <div className="ec-product-detail">
            <div className="ec-product-detail-header">
              {imageSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="ec-product-image" src={imageSrc} alt={product.name} />
              ) : (
                <div className="ec-product-image ec-product-image-placeholder" aria-hidden="true">
                  <QrewIcon name="camera" />
                </div>
              )}
              <div>
                <h3>{product.name}</h3>
                <span className="ec-product-sku">SKU {product.sku}</span>
                <div className="ec-product-meta">
                  <strong>{formatMoney(product.price, wsConfig.currencySymbol)}</strong>
                  <span>{product.stock} in stock</span>
                </div>
              </div>
            </div>
            <div className="ec-detail-grid">
              <section className="ec-detail-section">
                <h4>Description</h4>
                <span>{product.description}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Category</h4>
                <span>{product.category}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Available stock</h4>
                <strong>
                  {product.stock} · {productStockStatus(product)}
                </strong>
              </section>
              <section className="ec-detail-section">
                <h4>Product ID</h4>
                <span>{product.id}</span>
              </section>
            </div>
            <CustomFieldsDetailsGrid fields={productsPage.fields} values={product.customFields} />
          </div>
        ) : null}

        {tab === "reviews" ? (
          <>
            <div className="ec-detail-grid">
              <section className="ec-detail-section">
                <h4>Average rating</h4>
                <div className="ec-product-detail-rating">
                  {metrics.count ? (
                    <>
                      <RatingStars rating={metrics.average} />
                      <strong>{metrics.average.toFixed(1)} / 5</strong>
                    </>
                  ) : (
                    <span>No published ratings</span>
                  )}
                </div>
                <span>
                  {metrics.total} total {metrics.total === 1 ? "review" : "reviews"}
                </span>
              </section>
              <section className="ec-detail-section">
                <h4>Rating distribution</h4>
                {metrics.distribution.map((item) => (
                  <div key={item.rating} className="ec-rating-distribution-row">
                    <span>
                      {item.rating} {item.rating === 1 ? "star" : "stars"}
                    </span>
                    <div className="ec-rating-distribution-track">
                      <span style={{ width: `${(item.count / maxRatingCount) * 100}%` }} />
                    </div>
                    <span>{item.count}</span>
                  </div>
                ))}
              </section>
            </div>
            <section className="ec-product-reviews">
              <div className="ec-review-section-heading">
                <div>
                  <h3>Customer feedback</h3>
                  <p>Published and hidden reviews for this product.</p>
                </div>
              </div>
              {productReviews.length ? (
                <div className="ec-review-list">
                  {productReviews.map((review) => (
                    <ReviewCard key={review.id} review={review} />
                  ))}
                </div>
              ) : (
                <div className="ec-review-empty">
                  <strong>No reviews yet</strong>
                  <span>Customer feedback for this product will appear here.</span>
                </div>
              )}
            </section>
          </>
        ) : null}

        {tab === "analytics" ? (
          <>
            <div className="ec-detail-grid">
              <section className="ec-detail-section">
                <h4>Total units sold</h4>
                <strong>{productUnitsSold(product.id, state.orders)}</strong>
              </section>
              <section className="ec-detail-section">
                <h4>Current stock</h4>
                <strong>
                  {product.stock} · {productStockStatus(product)}
                </strong>
              </section>
              <section className="ec-detail-section">
                <h4>Sales performance</h4>
                <strong>{formatMoney(productRevenue(product.id, state.orders), wsConfig.currencySymbol)}</strong>
                <span>Revenue from shipped and delivered orders</span>
              </section>
            </div>
            <section className="ec-product-reviews">
              <div className="ec-review-section-heading">
                <div>
                  <h3>Sales performance</h3>
                  <p>Completed order line items for this product.</p>
                </div>
              </div>
              {completedOrderItems.length ? (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Date</th>
                        <th>Units</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {completedOrderItems.map(({ order, item }, idx) => (
                        <tr key={`${order.id}_${idx}`}>
                          <td>{order.id}</td>
                          <td>{formatDate(order.date)}</td>
                          <td>{item.quantity}</td>
                          <td>{formatMoney((item.unitPrice || 0) * item.quantity, wsConfig.currencySymbol)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="ec-review-empty">
                  <strong>No completed sales yet</strong>
                  <span>Sales performance will appear after an order is shipped.</span>
                </div>
              )}
            </section>
            <section className="ec-product-reviews">
              <div className="ec-review-section-heading">
                <div>
                  <h3>Stock movement history</h3>
                </div>
              </div>
              <StockHistoryTable
                entries={productHistory}
                products={state.products}
                onInspectEntry={onInspectTransaction}
              />
            </section>
          </>
        ) : null}
      </div>
    </>
  );
}

function CustomerFormModalContent({
  customerId,
  officeId,
}: {
  customerId?: string;
  officeId: string;
}) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { closeModal, showToast } = useUiFeedback();
  const customer = customerId ? state.customers.find((c) => c.id === customerId) : undefined;
  const isEditing = Boolean(customer);

  const customersPage = store.getOfficeWorkspaceConfig(officeId).pages.customers;
  const fieldByKey = (key: string) => customersPage.fields.find((f) => f.key === key);
  const nameField = fieldByKey("name");
  const emailField = fieldByKey("email");
  const phoneField = fieldByKey("phone");
  const addressField = fieldByKey("address");

  const [name, setName] = useState(customer?.name || "");
  const [email, setEmail] = useState(customer?.email || "");
  const [phone, setPhone] = useState(customer?.phone || "");
  const [address, setAddress] = useState(customer?.address || "");
  const [customFields, setCustomFields] = useState<CustomFieldValues>(
    () => ({ ...(customer?.customFields || {}) })
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    if (
      (nameField?.showInForm !== false && nameField?.required && !name.trim()) ||
      (phoneField?.showInForm !== false && phoneField?.required && !phone.trim()) ||
      (addressField?.showInForm !== false && addressField?.required && !address.trim())
    ) {
      showToast(`Complete all required ${customersPage.singularName.toLowerCase()} fields.`, "warning");
      return;
    }
    const res = controller.saveCustomer(customerId || null, {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      address: address.trim(),
      customFields,
    });
    showToast(res.message, res.tone);
    if (res.ok) closeModal();
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="ec-customer-form" className="ec-form-grid" onSubmit={handleSubmit}>
          {nameField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-customer-name">
                {nameField?.label || `${customersPage.singularName} name`}
              </label>
              <input
                className="form-input"
                id="ec-customer-name"
                required={nameField?.required ?? true}
                placeholder={nameField?.placeholder || ""}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          ) : null}
          {emailField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-customer-email">
                {emailField?.label || "Email"}
              </label>
              <input
                className="form-input"
                id="ec-customer-email"
                type="email"
                required={emailField?.required ?? true}
                placeholder={emailField?.placeholder || ""}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          ) : null}
          {phoneField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-customer-phone">
                {phoneField?.label || "Phone"}
              </label>
              <input
                className="form-input"
                id="ec-customer-phone"
                type="tel"
                required={phoneField?.required ?? true}
                placeholder={phoneField?.placeholder || ""}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          ) : null}
          {addressField?.showInForm !== false ? (
            <div className="form-group ec-form-full">
              <label className="form-label" htmlFor="ec-customer-address">
                {addressField?.label || "Address"}
              </label>
              <textarea
                className="form-textarea"
                id="ec-customer-address"
                required={addressField?.required ?? true}
                placeholder={addressField?.placeholder || ""}
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          ) : null}
          <CustomFieldsFormInputs
            fields={customersPage.fields}
            values={customFields}
            idPrefix="customer"
            onChange={(key, val) => setCustomFields((prev) => ({ ...prev, [key]: val }))}
          />
        </form>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={closeModal}>
          Cancel
        </button>
        <button type="submit" form="ec-customer-form" className="btn btn-primary">
          {isEditing ? `Save ${customersPage.singularName}` : `Add ${customersPage.singularName}`}
        </button>
      </div>
    </>
  );
}

function ProductFormModalContent({
  productId,
  officeId,
}: {
  productId?: string;
  officeId: string;
}) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { closeModal, showToast } = useUiFeedback();
  const product = productId ? state.products.find((p) => p.id === productId) : undefined;
  const isEditing = Boolean(product);

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const productsPage = wsConfig.pages.products;
  const categories = productsPage.lists.categories?.length
    ? productsPage.lists.categories
    : PRODUCT_CATEGORIES;
  const fieldByKey = (key: string) => productsPage.fields.find((f) => f.key === key);
  const nameField = fieldByKey("name");
  const catField = fieldByKey("category");
  const skuField = fieldByKey("sku");
  const priceField = fieldByKey("price");
  const minField = fieldByKey("minimum");
  const descField = fieldByKey("description");

  const initialCategory = product ? product.category : categories[0] || PRODUCT_CATEGORIES[0];
  const initialIsCustom = Boolean(product && !categories.includes(initialCategory));

  const [name, setName] = useState(product?.name || "");
  const [categorySelect, setCategorySelect] = useState(
    initialIsCustom ? CUSTOM_CATEGORY_VALUE : initialCategory
  );
  const [customCategory, setCustomCategory] = useState(initialIsCustom ? initialCategory : "");
  const [sku, setSku] = useState(product?.sku || "");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [initialStock, setInitialStock] = useState("0");
  const [minimum, setMinimum] = useState(product ? String(product.minimum) : "5");
  const [description, setDescription] = useState(product?.description || "");
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [customFields, setCustomFields] = useState<CustomFieldValues>(
    () => ({ ...(product?.customFields || {}) })
  );

  const previewSrc = uploadedImage || (product?.image ? productImage(product.image) : "");
  const isCustom = categorySelect === CUSTOM_CATEGORY_VALUE;

  const processImageFile = (file: File | undefined, input?: HTMLInputElement) => {
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      showToast("Choose a JPG, PNG, or WebP image.", "warning");
      if (input) input.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast("Choose an image smaller than 2 MB.", "warning");
      if (input) input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedImage(String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    processImageFile(event.target.files?.[0], event.target);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const resolvedCategory = isCustom ? customCategory.trim() : categorySelect;
    if (
      (nameField?.showInForm !== false && nameField?.required && !name.trim()) ||
      (skuField?.showInForm !== false && skuField?.required && !sku.trim()) ||
      (catField?.showInForm !== false && catField?.required && !resolvedCategory) ||
      (descField?.showInForm !== false && descField?.required && !description.trim())
    ) {
      showToast(`Complete all required ${productsPage.singularName.toLowerCase()} fields.`, "warning");
      return;
    }
    const res = controller.saveProduct(
      productId || null,
      {
        name: name.trim(),
        sku: sku.trim(),
        price: Number(price || 0),
        category: resolvedCategory || categories[0] || "Other",
        image: uploadedImage || product?.image || null,
        description: description.trim(),
        minimum: Number(minimum || 0),
        initialStock: isEditing ? undefined : Number(initialStock),
        customFields,
      },
      store.data.currentUser?.name
    );
    showToast(res.message, res.tone);
    if (res.ok) closeModal();
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="ec-product-form" className="ec-product-form" onSubmit={handleSubmit}>
          <section className="ec-product-form-section" aria-labelledby="ec-product-basic-title">
            <h4 id="ec-product-basic-title" className="ec-product-section-title">
              Basic details
            </h4>
            <div className="ec-product-core-grid">
              <div className="form-group ec-product-image-field">
                <div
                  className={`ec-product-image-picker${isDragging ? " is-dragging" : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (!isDragging) setIsDragging(true);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setIsDragging(false);
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setIsDragging(false);
                    processImageFile(event.dataTransfer.files?.[0]);
                  }}
                >
                  <label
                    className="ec-product-image-frame"
                    htmlFor="ec-product-image"
                    title="Choose image"
                    aria-label="Choose product image"
                  >
                    {previewSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        id="ec-product-image-preview"
                        className="ec-product-image-preview"
                        src={previewSrc}
                        alt="Product image preview"
                      />
                    ) : (
                      <div
                        id="ec-product-image-placeholder"
                        className="ec-product-image-preview ec-product-image-placeholder"
                        aria-hidden="true"
                      >
                        <QrewIcon name="camera" size={36} />
                      </div>
                    )}
                    <span className="ec-product-image-badge" aria-hidden="true">
                      <QrewIcon name="plus" size={16} />
                    </span>
                  </label>
                  <input
                    className="ec-product-image-input"
                    id="ec-product-image"
                    type="file"
                    accept="image/*"
                    aria-label="Product image"
                    onChange={handleImageChange}
                  />
                </div>
              </div>
              <div className="ec-product-core-fields">
                {nameField?.showInForm !== false ? (
                  <div className="form-group">
                    <label className="form-label" htmlFor="ec-product-name">
                      {nameField?.label || `${productsPage.singularName} name`}
                    </label>
                    <input
                      className="form-input"
                      id="ec-product-name"
                      required={nameField?.required ?? true}
                      placeholder={nameField?.placeholder || ""}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                ) : null}
                {catField?.showInForm !== false ? (
                  <div className="form-group">
                    <label className="form-label" htmlFor="ec-product-category">
                      {catField?.label || "Category"}
                    </label>
                    <select
                      className="form-select"
                      id="ec-product-category"
                      required={catField?.required ?? true}
                      value={categorySelect}
                      onChange={(e) => setCategorySelect(e.target.value)}
                    >
                      {categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                      <option value={CUSTOM_CATEGORY_VALUE}>Write a custom category…</option>
                    </select>
                  </div>
                ) : null}
                {isCustom && catField?.showInForm !== false ? (
                  <div className="form-group" id="ec-custom-category-group">
                    <label className="form-label" htmlFor="ec-product-custom-category">
                      Custom category
                    </label>
                    <input
                      className="form-input"
                      id="ec-product-custom-category"
                      type="text"
                      maxLength={60}
                      placeholder="Enter a category"
                      required
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <section
            className="ec-product-form-section"
            aria-labelledby="ec-product-inventory-title"
          >
            <h4 id="ec-product-inventory-title" className="ec-product-section-title">
              Inventory &amp; pricing
            </h4>
            <div className="ec-product-inventory-grid">
              {skuField?.showInForm !== false ? (
                <div className="form-group">
                  <label className="form-label" htmlFor="ec-product-sku">
                    {skuField?.label || "SKU"}
                  </label>
                  <input
                    className="form-input"
                    id="ec-product-sku"
                    required={skuField?.required ?? true}
                    placeholder={skuField?.placeholder || ""}
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                  />
                </div>
              ) : null}
              {priceField?.showInForm !== false ? (
                <div className="form-group">
                  <label className="form-label" htmlFor="ec-product-price">
                    {priceField?.label || "Price"}
                  </label>
                  <div className="ec-currency-input">
                    <span className="ec-currency-prefix" aria-hidden="true">
                      {wsConfig.currencyCode}
                    </span>
                    <input
                      className="form-input ec-numeric-input"
                      id="ec-product-price"
                      type="number"
                      min="0"
                      step="1"
                      required={priceField?.required ?? true}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                    />
                  </div>
                </div>
              ) : null}
              {!isEditing ? (
                <div className="form-group">
                  <label className="form-label" htmlFor="ec-product-initial-stock">
                    Initial stock
                  </label>
                  <input
                    className="form-input ec-numeric-input"
                    id="ec-product-initial-stock"
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                  />
                </div>
              ) : null}
              {minField?.showInForm !== false ? (
                <div className="form-group">
                  <label className="form-label" htmlFor="ec-product-minimum">
                    {minField?.label || "Low stock threshold"}
                  </label>
                  <input
                    className="form-input ec-numeric-input"
                    id="ec-product-minimum"
                    type="number"
                    min="0"
                    step="1"
                    required={minField?.required ?? true}
                    value={minimum}
                    onChange={(e) => setMinimum(e.target.value)}
                  />
                </div>
              ) : null}
            </div>
            {isEditing ? (
              <p className="ec-form-hint">Manage available stock from Inventory.</p>
            ) : null}
          </section>

          {descField?.showInForm !== false ? (
            <div className="form-group ec-product-description">
              <label className="form-label" htmlFor="ec-product-description">
                {descField?.label || "Description"}
              </label>
              <textarea
                className="form-textarea"
                id="ec-product-description"
                rows={3}
                required={descField?.required ?? true}
                placeholder={descField?.placeholder || ""}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          ) : null}

          <div className="ec-form-grid">
            <CustomFieldsFormInputs
              fields={productsPage.fields}
              values={customFields}
              idPrefix="product"
              onChange={(key, val) => setCustomFields((prev) => ({ ...prev, [key]: val }))}
            />
          </div>
        </form>
      </div>
      <div className="modal-footer">
        <button
          type="button"
          className="btn btn-secondary ec-product-cancel"
          onClick={closeModal}
        >
          Cancel
        </button>
        <button type="submit" form="ec-product-form" className="btn btn-primary">
          {isEditing ? `Save ${productsPage.singularName}` : `Add ${productsPage.singularName}`}
        </button>
      </div>
    </>
  );
}

function StockFormModalContent({
  initialProductId,
  action,
  officeId,
}: {
  initialProductId: string;
  action: "add" | "reduce";
  officeId: string;
}) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { closeModal, confirmDialog, showToast } = useUiFeedback();
  const isAdd = action !== "reduce";
  const actionLabel = isAdd ? "Add stock" : "Reduce stock";

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const invPage = wsConfig.pages.inventory;
  const activeProducts = state.products.filter((p) => !p.archived);
  const activeSuppliers = state.suppliers.filter((s) => !s.archived && s.status !== "Inactive");
  const reasons = isAdd
    ? invPage.lists.addReasons?.length
      ? invPage.lists.addReasons
      : ADD_REASONS
    : invPage.lists.reduceReasons?.length
      ? invPage.lists.reduceReasons
      : REDUCE_REASONS;

  const [productId, setProductId] = useState(initialProductId);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [purchaseCost, setPurchaseCost] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");

  const product = state.products.find((p) => p.id === productId) || activeProducts[0];
  const parsedQty = Number(quantity);
  const validQty = Number.isInteger(parsedQty) && parsedQty > 0;
  const remaining = product
    ? isAdd
      ? product.stock + parsedQty
      : product.stock - parsedQty
    : 0;

  const handleAddSupplier = () => {
    const name = newSupplierName.trim();
    const result = controller.saveSupplier(null, {
      name,
      contactPerson: "",
      email: "",
      phone: "",
      address: "",
      website: "",
      status: "Active",
      notes: "",
    });
    showToast(result.message, result.tone);
    if (!result.ok || !result.supplierId) return;
    setSupplierId(result.supplierId);
    setAddingSupplier(false);
    setNewSupplierName("");
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity() || !product) return;

    const payload = {
      quantity: parsedQty,
      reason,
      supplierId,
      purchaseCost: purchaseCost ? Number(purchaseCost) : undefined,
      referenceNumber,
      notes,
    };

    if (!isAdd) {
      const avail = productAvailable(product);
      if (parsedQty > avail) {
        showToast(`Cannot reduce more than the ${avail} available units.`, "danger");
        return;
      }
      confirmDialog({
        title: "Confirm stock reduction",
        message: `Reduce ${parsedQty} unit(s) of ${product.name}? Current stock: ${product.stock}; remaining stock: ${product.stock - parsedQty}.`,
        confirmText: "Reduce stock",
        confirmClass: "btn-danger",
        showDoNotAskAgain: false,
        onConfirm: () => {
          const res = controller.adjustStock(
            product.id,
            "reduce",
            payload,
            store.data.currentUser?.name
          );
          showToast(res.message, res.tone);
        },
      });
      return;
    }

    const res = controller.adjustStock(product.id, "add", payload, store.data.currentUser?.name);
    showToast(res.message, res.tone);
    if (res.ok) closeModal();
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="ec-stock-form" className="ec-form-grid" onSubmit={handleSubmit}>
          <div className="ec-stock-current ec-form-full">
            <span>Current on-hand</span>
            <strong>
              {product
                ? `${product.stock} on-hand · ${productAvailable(product)} available`
                : "0"}
            </strong>
          </div>
          <div className="form-group ec-form-full">
            <label className="form-label" htmlFor="ec-stock-product">
              Product *
            </label>
            <select
              className="form-select"
              id="ec-stock-product"
              required
              value={product?.id || ""}
              onChange={(e) => setProductId(e.target.value)}
            >
              {activeProducts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.sku}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-stock-quantity">
              {isAdd ? "Quantity to add" : "Quantity to reduce"} *
            </label>
            <input
              className="form-input"
              id="ec-stock-quantity"
              type="number"
              min="1"
              step="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-stock-reason">
              Reason *
            </label>
            <select
              className="form-select"
              id="ec-stock-reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              <option value="" hidden></option>
              {reasons.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          {isAdd ? (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="ec-stock-supplier">
                  Supplier <span className="ec-muted">(required for New Purchase)</span>
                </label>
                <select
                  className="form-select"
                  id="ec-stock-supplier"
                  value={addingSupplier ? ADD_NEW_SUPPLIER_VALUE : supplierId}
                  onChange={(e) => {
                    if (e.target.value === ADD_NEW_SUPPLIER_VALUE) {
                      setSupplierId("");
                      setAddingSupplier(true);
                      setNewSupplierName("");
                      return;
                    }
                    setAddingSupplier(false);
                    setNewSupplierName("");
                    setSupplierId(e.target.value);
                  }}
                >
                  <option value="">No supplier</option>
                  {activeSuppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                  <option value={ADD_NEW_SUPPLIER_VALUE}>Add new supplier</option>
                </select>
              </div>
              {addingSupplier ? (
                <div className="form-group ec-form-full">
                  <label className="form-label" htmlFor="ec-stock-new-supplier">
                    New supplier name *
                  </label>
                  <input
                    className="form-input"
                    id="ec-stock-new-supplier"
                    required
                    maxLength={120}
                    value={newSupplierName}
                    onChange={(e) => setNewSupplierName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSupplier();
                      }
                    }}
                  />
                  <button type="button" className="btn btn-secondary" onClick={handleAddSupplier}>
                    Add supplier
                  </button>
                </div>
              ) : null}
              <div className="form-group">
                <label className="form-label" htmlFor="ec-stock-cost">
                  Purchase cost per unit ({wsConfig.currencyCode})
                </label>
                <input
                  className="form-input"
                  id="ec-stock-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={purchaseCost}
                  onChange={(e) => setPurchaseCost(e.target.value)}
                />
              </div>
            </>
          ) : null}
          <div className="form-group">
            <label className="form-label" htmlFor="ec-stock-reference">
              Reference number
            </label>
            <input
              className="form-input"
              id="ec-stock-reference"
              maxLength={80}
              placeholder="PO or correction reference"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
            />
          </div>
          <div className="form-group ec-form-full">
            <label className="form-label" htmlFor="ec-stock-notes">
              Notes
            </label>
            <textarea
              className="form-textarea"
              id="ec-stock-notes"
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <p className="ec-form-hint ec-form-full">
            {validQty && product
              ? isAdd
                ? `Expected on-hand after receipt: ${remaining}`
                : `Expected on-hand after reduction: ${remaining} · Available: ${Math.max(
                    0,
                    remaining - product.committed - product.unavailable
                  )}`
              : "Expected remaining stock will appear after a quantity is entered."}
          </p>
        </form>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={closeModal}>
          Cancel
        </button>
        <button type="submit" form="ec-stock-form" className="btn btn-primary">
          {actionLabel}
        </button>
      </div>
    </>
  );
}

function SupplierFormModalContent({
  supplierId,
  officeId,
}: {
  supplierId?: string;
  officeId: string;
}) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { closeModal, showToast } = useUiFeedback();
  const supplier = supplierId ? state.suppliers.find((s) => s.id === supplierId) : undefined;
  const isEditing = Boolean(supplier);

  const suppliersPage = store.getOfficeWorkspaceConfig(officeId).pages.suppliers;
  const statusOptions = suppliersPage.lists.statuses?.length
    ? suppliersPage.lists.statuses
    : ["Active", "Inactive"];
  const fieldByKey = (key: string) => suppliersPage.fields.find((f) => f.key === key);
  const nameField = fieldByKey("name");
  const contactField = fieldByKey("contactPerson");
  const emailField = fieldByKey("email");
  const phoneField = fieldByKey("phone");
  const addressField = fieldByKey("address");
  const websiteField = fieldByKey("website");
  const statusField = fieldByKey("status");
  const notesField = fieldByKey("notes");

  const [name, setName] = useState(supplier?.name || "");
  const [contactPerson, setContactPerson] = useState(supplier?.contactPerson || "");
  const [email, setEmail] = useState(supplier?.email || "");
  const [phone, setPhone] = useState(supplier?.phone || "");
  const [address, setAddress] = useState(supplier?.address || "");
  const [website, setWebsite] = useState(supplier?.website || "");
  const [status, setStatus] = useState<string>(supplier?.status || statusOptions[0] || "Active");
  const [notes, setNotes] = useState(supplier?.notes || "");
  const [customFields, setCustomFields] = useState<CustomFieldValues>(
    () => ({ ...(supplier?.customFields || {}) })
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const res = controller.saveSupplier(supplierId || null, {
      name,
      contactPerson,
      email,
      phone,
      address,
      website,
      status,
      notes,
      customFields,
    });
    showToast(res.message, res.tone);
    if (res.ok) closeModal();
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="ec-supplier-form" className="ec-form-grid" onSubmit={handleSubmit}>
          {nameField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-supplier-name">
                {nameField?.label || `${suppliersPage.singularName} name`}
                {nameField?.required ? " *" : ""}
              </label>
              <input
                className="form-input"
                id="ec-supplier-name"
                required={nameField?.required ?? true}
                placeholder={nameField?.placeholder || ""}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          ) : null}
          {contactField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-supplier-contact">
                {contactField?.label || "Contact person"}
                {contactField?.required ? " *" : ""}
              </label>
              <input
                className="form-input"
                id="ec-supplier-contact"
                required={contactField?.required ?? false}
                placeholder={contactField?.placeholder || ""}
                maxLength={120}
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
              />
            </div>
          ) : null}
          {emailField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-supplier-email">
                {emailField?.label || "Email"}
                {emailField?.required ? " *" : ""}
              </label>
              <input
                className="form-input"
                id="ec-supplier-email"
                type="email"
                required={emailField?.required ?? false}
                placeholder={emailField?.placeholder || ""}
                maxLength={180}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          ) : null}
          {phoneField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-supplier-phone">
                {phoneField?.label || "Phone"}
                {phoneField?.required ? " *" : ""}
              </label>
              <input
                className="form-input"
                id="ec-supplier-phone"
                type="tel"
                required={phoneField?.required ?? false}
                placeholder={phoneField?.placeholder || ""}
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          ) : null}
          {addressField?.showInForm !== false ? (
            <div className="form-group ec-form-full">
              <label className="form-label" htmlFor="ec-supplier-address">
                {addressField?.label || "Address"}
                {addressField?.required ? " *" : ""}
              </label>
              <textarea
                className="form-textarea"
                id="ec-supplier-address"
                required={addressField?.required ?? false}
                placeholder={addressField?.placeholder || ""}
                rows={3}
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          ) : null}
          {websiteField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-supplier-website">
                {websiteField?.label || "Company website"}
                {websiteField?.required ? " *" : ""}
              </label>
              <input
                className="form-input"
                id="ec-supplier-website"
                type="url"
                required={websiteField?.required ?? false}
                placeholder={websiteField?.placeholder || ""}
                maxLength={300}
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
          ) : null}
          {statusField?.showInForm !== false ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ec-supplier-status">
                {statusField?.label || "Status"}
              </label>
              <select
                className="form-select"
                id="ec-supplier-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {statusOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {notesField?.showInForm !== false ? (
            <div className="form-group ec-form-full">
              <label className="form-label" htmlFor="ec-supplier-notes">
                {notesField?.label || "Notes"}
                {notesField?.required ? " *" : ""}
              </label>
              <textarea
                className="form-textarea"
                id="ec-supplier-notes"
                required={notesField?.required ?? false}
                placeholder={notesField?.placeholder || ""}
                rows={3}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          ) : null}
          <CustomFieldsFormInputs
            fields={suppliersPage.fields}
            values={customFields}
            idPrefix="supplier"
            onChange={(key, val) => setCustomFields((prev) => ({ ...prev, [key]: val }))}
          />
        </form>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={closeModal}>
          Cancel
        </button>
        <button type="submit" form="ec-supplier-form" className="btn btn-primary">
          {isEditing ? `Save ${suppliersPage.singularName}` : `Add ${suppliersPage.singularName}`}
        </button>
      </div>
    </>
  );
}

function CreateOrderModalContent({ officeId }: { officeId: string }) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { closeModal, showToast } = useUiFeedback();

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const ordersPage = wsConfig.pages.orders;
  const customersPage = wsConfig.pages.customers;
  const activeProducts = state.products.filter((p) => !p.archived);
  const activeCustomers = state.customers.filter((c) => !c.archived);

  const orderStatuses = ordersPage.lists.orderStatuses?.length
    ? ordersPage.lists.orderStatuses
    : [...ORDER_STATUSES];
  const paymentStatuses = ordersPage.lists.paymentStatuses?.length
    ? ordersPage.lists.paymentStatuses
    : ["Paid", "Cash on delivery", "Payment due"];
  const shippingMethods = ordersPage.lists.shippingMethods?.length
    ? ordersPage.lists.shippingMethods
    : ["Standard courier", "Express courier"];

  const [customerName, setCustomerName] = useState(activeCustomers[0]?.name || "");
  const [email, setEmail] = useState(activeCustomers[0]?.email || "");
  const [phone, setPhone] = useState(activeCustomers[0]?.phone || "");
  const [address, setAddress] = useState(activeCustomers[0]?.address || "");
  const [productId, setProductId] = useState(activeProducts[0]?.id || "");
  const [quantity, setQuantity] = useState("1");
  const [paymentStatus, setPaymentStatus] = useState(paymentStatuses[0] || "Payment due");
  const [shippingMethod, setShippingMethod] = useState(shippingMethods[0] || "Standard courier");
  const [status, setStatus] = useState<string>(orderStatuses[0] || "Pending");
  const [customFields, setCustomFields] = useState<CustomFieldValues>({});

  const handleSelectCustomer = (custId: string) => {
    const match = activeCustomers.find((c) => c.id === custId);
    if (!match) return;
    setCustomerName(match.name);
    setEmail(match.email);
    setPhone(match.phone);
    setAddress(match.address);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    const res = controller.createOrder(
      {
        customerName,
        email,
        phone,
        address,
        productId,
        quantity: Number(quantity) || 1,
        paymentStatus,
        shippingMethod,
        status,
        customFields,
      },
      store.data.currentUser?.name
    );
    showToast(res.message, res.tone);
    if (res.ok) closeModal();
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="ec-create-order-form" className="ec-form-grid" onSubmit={handleSubmit}>
          {activeCustomers.length > 0 ? (
            <div className="form-group ec-form-full">
              <label className="form-label" htmlFor="ec-order-existing-customer">
                Prefill from {customersPage.singularName}
              </label>
              <select
                id="ec-order-existing-customer"
                className="form-select"
                defaultValue={activeCustomers[0]?.id || ""}
                onChange={(e) => handleSelectCustomer(e.target.value)}
              >
                {activeCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.email})
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-cust-name">
              {customersPage.singularName} Name *
            </label>
            <input
              id="ec-order-cust-name"
              className="form-input"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-email">
              Email
            </label>
            <input
              id="ec-order-email"
              className="form-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-phone">
              Phone
            </label>
            <input
              id="ec-order-phone"
              className="form-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-product">
              Product *
            </label>
            <select
              id="ec-order-product"
              className="form-select"
              required
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatMoney(p.price, wsConfig.currencySymbol)})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-qty">
              Quantity *
            </label>
            <input
              id="ec-order-qty"
              className="form-input"
              type="number"
              min={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-payment">
              Payment Status
            </label>
            <select
              id="ec-order-payment"
              className="form-select"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
            >
              {paymentStatuses.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-shipping">
              Shipping Method
            </label>
            <select
              id="ec-order-shipping"
              className="form-select"
              value={shippingMethod}
              onChange={(e) => setShippingMethod(e.target.value)}
            >
              {shippingMethods.map((sm) => (
                <option key={sm} value={sm}>
                  {sm}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-order-status">
              Initial Status
            </label>
            <select
              id="ec-order-status"
              className="form-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {orderStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group ec-form-full">
            <label className="form-label" htmlFor="ec-order-address">
              Delivery Address *
            </label>
            <textarea
              id="ec-order-address"
              className="form-textarea"
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <CustomFieldsFormInputs
            fields={ordersPage.fields}
            values={customFields}
            idPrefix="new-order"
            onChange={(key, val) => setCustomFields((prev) => ({ ...prev, [key]: val }))}
          />
        </form>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={closeModal}>
          Cancel
        </button>
        <button type="submit" form="ec-create-order-form" className="btn btn-primary">
          Create {ordersPage.singularName}
        </button>
      </div>
    </>
  );
}

export function useEcommerceModals(officeId: string = SEED_IDS.office.chittagong) {
  const { state } = useEcommerceStore();
  const { store } = useQrewStore();
  const { openModal, closeModal } = useUiFeedback();

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const ordersPage = wsConfig.pages.orders;
  const productsPage = wsConfig.pages.products;
  const customersPage = wsConfig.pages.customers;
  const suppliersPage = wsConfig.pages.suppliers;

  const openOrderDetails = useCallback(
    (orderId: string) => {
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return;
      openModal({
        title: `${ordersPage.singularName} ${order.id}`,
        size: "lg",
        body: <OrderDetailsModalBody orderId={order.id} officeId={officeId} />,
        footer: (
          <button type="button" className="btn btn-secondary" onClick={closeModal}>
            Close
          </button>
        ),
      });
    },
    [state.orders, openModal, closeModal, officeId, ordersPage.singularName]
  );

  const openCreateOrder = useCallback(() => {
    openModal({
      title: `Create ${ordersPage.singularName}`,
      size: "lg",
      content: <CreateOrderModalContent officeId={officeId} />,
    });
  }, [openModal, officeId, ordersPage.singularName]);

  const openStockTransaction = useCallback(
    (transactionId: string) => {
      const entry = state.stockHistory.find((item) => item.id === transactionId);
      if (!entry) return;
      openModal({
        title: `Stock transaction ${entry.id}`,
        size: "lg",
        body: (
          <>
            <div className="ec-detail-grid">
              <section className="ec-detail-section">
                <h4>{productsPage.singularName}</h4>
                <strong>{entry.productName || "Archived product"}</strong>
                <span>{entry.sku || "—"}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Transaction type</h4>
                <strong>{entry.transactionType || entry.type}</strong>
                <span>{entry.reason || "—"}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Quantity</h4>
                <strong>
                  {entry.previousStock} → {entry.updatedStock}
                </strong>
                <span>
                  Changed by {entry.change > 0 ? "+" : ""}
                  {entry.change}
                </span>
              </section>
              <section className="ec-detail-section">
                <h4>{suppliersPage.singularName}</h4>
                <strong>{entry.supplierName || "—"}</strong>
                <span>Reference: {entry.referenceNumber || "—"}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Performed by</h4>
                <strong>{entry.performedBy || "Current User"}</strong>
                <span>{formatDateTime(entry.date)}</span>
              </section>
              {entry.purchaseCost !== undefined ? (
                <section className="ec-detail-section">
                  <h4>Purchase cost</h4>
                  <strong>{formatMoney(entry.purchaseCost, wsConfig.currencySymbol)}</strong>
                  <span>Per unit</span>
                </section>
              ) : null}
            </div>
            <section className="ec-detail-section ec-detail-items">
              <h4>Notes</h4>
              <span>{entry.notes || "No notes"}</span>
            </section>
          </>
        ),
        footer: (
          <button type="button" className="btn btn-secondary" onClick={closeModal}>
            Close
          </button>
        ),
      });
    },
    [
      state.stockHistory,
      openModal,
      closeModal,
      productsPage.singularName,
      suppliersPage.singularName,
      wsConfig.currencySymbol,
    ]
  );

  const openProductDetails = useCallback(
    (productId: string) => {
      const product = state.products.find((p) => p.id === productId);
      if (!product) return;
      openModal({
        title: `${product.name} details`,
        size: "lg",
        body: (
          <ProductDetailsModalBody
            productId={product.id}
            officeId={officeId}
            onInspectTransaction={openStockTransaction}
          />
        ),
        footer: (
          <button type="button" className="btn btn-secondary" onClick={closeModal}>
            Close
          </button>
        ),
      });
    },
    [state.products, openModal, closeModal, openStockTransaction, officeId]
  );

  const openProductForm = useCallback(
    (productId?: string) => {
      const isEditing = Boolean(productId && state.products.some((p) => p.id === productId));
      openModal({
        title: isEditing ? `Edit ${productsPage.singularName}` : `Add ${productsPage.singularName}`,
        containerClassName: "ec-product-modal",
        content: <ProductFormModalContent productId={productId} officeId={officeId} />,
      });
    },
    [state.products, openModal, officeId, productsPage.singularName]
  );

  const openCustomerForm = useCallback(
    (customerId?: string) => {
      const isEditing = Boolean(customerId && state.customers.some((c) => c.id === customerId));
      openModal({
        title: isEditing
          ? `Edit ${customersPage.singularName}`
          : `Add ${customersPage.singularName}`,
        content: <CustomerFormModalContent customerId={customerId} officeId={officeId} />,
      });
    },
    [state.customers, openModal, officeId, customersPage.singularName]
  );

  const openCustomerDetails = useCallback(
    (customerId: string) => {
      const customer = state.customers.find((c) => c.id === customerId);
      if (!customer) return;
      const relatedOrders = state.orders.filter((o) => o.customerId === customer.id);
      const canEdit = customersPage.actions.edit !== false;
      openModal({
        title: `${customer.name} details`,
        body: (
          <>
            <div className="ec-detail-grid">
              <section className="ec-detail-section">
                <h4>Email</h4>
                <span>{customer.email}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Phone</h4>
                <span>{customer.phone}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Address</h4>
                <span>{customer.address}</span>
              </section>
              <section className="ec-detail-section">
                <h4>{customersPage.singularName} ID</h4>
                <span>{customer.id}</span>
              </section>
            </div>
            <CustomFieldsDetailsGrid fields={customersPage.fields} values={customer.customFields} />
            <section className="ec-product-reviews ec-detail-items">
              <div className="ec-review-section-heading">
                <div>
                  <h3>{ordersPage.singularName} history</h3>
                  <p>
                    {relatedOrders.length} {relatedOrders.length === 1 ? "order" : "orders"}{" "}
                    associated with this {customersPage.singularName.toLowerCase()}.
                  </p>
                </div>
              </div>
              {relatedOrders.length ? (
                <div className="ec-review-list">
                  {relatedOrders.map((order) => (
                    <div key={order.id} className="ec-review-card ec-customer-order">
                      <strong>{order.id}</strong>
                      <span>{formatDate(order.date)}</span>
                      <span>{formatMoney(order.total, wsConfig.currencySymbol)}</span>
                      <StatusPill status={order.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ec-review-empty">
                  <strong>No {ordersPage.pluralName.toLowerCase()} yet</strong>
                  <span>Future {ordersPage.pluralName.toLowerCase()} will appear here.</span>
                </div>
              )}
            </section>
          </>
        ),
        footer: (
          <>
            <button type="button" className="btn btn-secondary" onClick={closeModal}>
              Close
            </button>
            {canEdit ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openCustomerForm(customer.id)}
              >
                Edit {customersPage.singularName}
              </button>
            ) : null}
          </>
        ),
      });
    },
    [
      state.customers,
      state.orders,
      openModal,
      closeModal,
      openCustomerForm,
      customersPage,
      ordersPage,
      wsConfig.currencySymbol,
    ]
  );

  const openStockForm = useCallback(
    (productId: string, action: "add" | "reduce") => {
      const product = state.products.find((p) => p.id === productId);
      if (!product) return;
      openModal({
        title: `${action === "add" ? "Add stock" : "Reduce stock"} · ${product.name}`,
        size: "lg",
        content: (
          <StockFormModalContent initialProductId={product.id} action={action} officeId={officeId} />
        ),
      });
    },
    [state.products, openModal, officeId]
  );

  const openStockHistory = useCallback(
    (productId: string) => {
      const product = state.products.find((p) => p.id === productId);
      if (!product) return;
      const entries = state.stockHistory
        .filter((entry) => entry.productId === productId)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      openModal({
        title: `${product.name} stock history`,
        size: "lg",
        body: (
          <StockHistoryTable
            entries={entries}
            products={state.products}
            onInspectEntry={openStockTransaction}
          />
        ),
        footer: (
          <button type="button" className="btn btn-secondary" onClick={closeModal}>
            Close
          </button>
        ),
      });
    },
    [state.products, state.stockHistory, openModal, closeModal, openStockTransaction]
  );

  const openSupplierForm = useCallback(
    (supplierId?: string) => {
      const isEditing = Boolean(supplierId && state.suppliers.some((s) => s.id === supplierId));
      openModal({
        title: isEditing
          ? `Edit ${suppliersPage.singularName}`
          : `Add ${suppliersPage.singularName}`,
        size: "lg",
        content: <SupplierFormModalContent supplierId={supplierId} officeId={officeId} />,
      });
    },
    [state.suppliers, openModal, officeId, suppliersPage.singularName]
  );

  const openSupplierDetails = useCallback(
    (supplierId: string) => {
      const supplier = state.suppliers.find((s) => s.id === supplierId);
      if (!supplier) return;
      const receipts = state.stockHistory
        .filter((entry) => entry.supplierId === supplierId)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const suppliedProductIds = [...new Set(receipts.map((entry) => entry.productId).filter(Boolean))];
      const suppliedProducts = suppliedProductIds
        .map((id) => state.products.find((p) => p.id === id))
        .filter(Boolean);
      const totalPurchases = receipts.reduce(
        (sum, entry) => sum + (entry.purchaseCost || 0) * Math.max(0, entry.change),
        0
      );
      const canEdit = suppliersPage.actions.edit !== false;

      openModal({
        title: `${supplier.name} details`,
        size: "lg",
        body: (
          <>
            <div className="ec-detail-grid">
              <section className="ec-detail-section">
                <h4>{suppliersPage.singularName} information</h4>
                <strong>{supplier.name}</strong>
                <span>
                  <StatusPill status={supplier.status} />
                </span>
                <span>{supplier.address || "No address"}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Contact information</h4>
                <strong>{supplier.contactPerson || "No contact person"}</strong>
                <span>{supplier.email || "No email"}</span>
                <span>{supplier.phone || "No phone"}</span>
              </section>
              <section className="ec-detail-section">
                <h4>Purchase summary</h4>
                <strong>{formatMoney(totalPurchases, wsConfig.currencySymbol)}</strong>
                <span>
                  {receipts.length} stock receipt{receipts.length === 1 ? "" : "s"}
                </span>
              </section>
              <section className="ec-detail-section">
                <h4>Supplied {productsPage.pluralName.toLowerCase()}</h4>
                <strong>{suppliedProducts.length}</strong>
                <span>
                  {suppliedProducts.map((p) => p?.name).filter(Boolean).join(", ") ||
                    "No received stock yet"}
                </span>
              </section>
            </div>
            <section className="ec-detail-section ec-detail-items">
              <h4>Notes</h4>
              <span>{supplier.notes || "No notes"}</span>
            </section>
            <CustomFieldsDetailsGrid fields={suppliersPage.fields} values={supplier.customFields} />
            <section className="ec-detail-section ec-detail-items">
              <h4>Recent stock receipts</h4>
              {receipts.length ? (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>{productsPage.singularName}</th>
                        <th>Quantity</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receipts.slice(0, 10).map((entry, idx) => (
                        <tr key={`${entry.id || idx}`}>
                          <td>{entry.referenceNumber || entry.id}</td>
                          <td>{entry.productName || "Archived product"}</td>
                          <td>{entry.change}</td>
                          <td>{formatDateTime(entry.date)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <span>No stock receipts recorded yet.</span>
              )}
            </section>
          </>
        ),
        footer: (
          <>
            <button type="button" className="btn btn-secondary" onClick={closeModal}>
              Close
            </button>
            {canEdit ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openSupplierForm(supplier.id)}
              >
                Edit {suppliersPage.singularName}
              </button>
            ) : null}
          </>
        ),
      });
    },
    [
      state.suppliers,
      state.stockHistory,
      state.products,
      openModal,
      closeModal,
      openSupplierForm,
      suppliersPage,
      productsPage,
      wsConfig.currencySymbol,
    ]
  );

  return {
    openOrderDetails,
    openCreateOrder,
    openProductDetails,
    openProductForm,
    openCustomerDetails,
    openCustomerForm,
    openStockForm,
    openStockHistory,
    openStockTransaction,
    openSupplierDetails,
    openSupplierForm,
  };
}
