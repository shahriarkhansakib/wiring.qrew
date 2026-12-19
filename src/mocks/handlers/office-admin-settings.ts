import { HttpResponse, http } from "msw";
import {
  UpdateOfficeDeliverySettingsRequestSchema,
  UpdateOfficePaymentSettingsRequestSchema,
  type OfficeDeliverySettingsDto,
  type OfficePaymentSettingsDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { validationErrorResponse } from "../http";
import { nowIso, parseJsonBody, resolveOffice } from "../office-state";

const DELIVERY_PATH = "*/api/v1/offices/:officeId/delivery-settings";
const PAYMENT_PATH = "*/api/v1/offices/:officeId/payment-settings";

interface StoredDeliveryState {
  webOrders: OfficeDeliverySettingsDto["webOrders"];
  staffOrders: OfficeDeliverySettingsDto["staffOrders"];
  updatedAt: string;
}

interface StoredPaymentState {
  cashOnDeliveryEnabled: boolean;
  cashOnDeliveryInstructions: string;
  onlinePaymentsEnabled: boolean;
  updatedAt: string;
}

const deliveryByOffice = new Map<string, StoredDeliveryState>();
const paymentByOffice = new Map<string, StoredPaymentState>();

function getOrInitDelivery(officeId: string): StoredDeliveryState {
  const existing = deliveryByOffice.get(officeId);
  if (existing) return existing;
  const initial: StoredDeliveryState = {
    webOrders: {
      enabled: true,
      feeType: "flat",
      flatFeeMinor: 6000,
      freeAboveMinor: null,
    },
    staffOrders: {
      enabled: false,
      feeType: "disabled",
      flatFeeMinor: 0,
      freeAboveMinor: null,
    },
    updatedAt: nowIso(),
  };
  deliveryByOffice.set(officeId, initial);
  return initial;
}

function getOrInitPayment(officeId: string): StoredPaymentState {
  const existing = paymentByOffice.get(officeId);
  if (existing) return existing;
  const initial: StoredPaymentState = {
    cashOnDeliveryEnabled: true,
    cashOnDeliveryInstructions: "Collect cash from the customer upon delivery.",
    onlinePaymentsEnabled: false,
    updatedAt: nowIso(),
  };
  paymentByOffice.set(officeId, initial);
  return initial;
}

export const officeAdminSettingsHandlers = [
  http.get(DELIVERY_PATH, ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const stored = getOrInitDelivery(resolved.state.officeId);
    const dto: OfficeDeliverySettingsDto = {
      officeId: resolved.state.officeId,
      currency: resolved.state.currency,
      webOrders: stored.webOrders,
      staffOrders: stored.staffOrders,
      updatedAt: stored.updatedAt,
    };
    return HttpResponse.json(dto);
  }),

  http.patch(DELIVERY_PATH, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeDeliverySettingsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const updatedAt = nowIso();
    const next: StoredDeliveryState = {
      webOrders: parsedBody.data.webOrders,
      staffOrders: parsedBody.data.staffOrders,
      updatedAt,
    };
    deliveryByOffice.set(resolved.state.officeId, next);
    notifyMockDbChanged();

    const dto: OfficeDeliverySettingsDto = {
      officeId: resolved.state.officeId,
      currency: resolved.state.currency,
      webOrders: next.webOrders,
      staffOrders: next.staffOrders,
      updatedAt: next.updatedAt,
    };
    return HttpResponse.json(dto);
  }),

  http.get(PAYMENT_PATH, ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const stored = getOrInitPayment(resolved.state.officeId);
    const dto: OfficePaymentSettingsDto = {
      officeId: resolved.state.officeId,
      cashOnDeliveryEnabled: stored.cashOnDeliveryEnabled,
      cashOnDeliveryInstructions: stored.cashOnDeliveryInstructions,
      onlinePaymentsEnabled: stored.onlinePaymentsEnabled,
      updatedAt: stored.updatedAt,
    };
    return HttpResponse.json(dto);
  }),

  http.patch(PAYMENT_PATH, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficePaymentSettingsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const current = getOrInitPayment(resolved.state.officeId);
    const updatedAt = nowIso();
    const next: StoredPaymentState = {
      cashOnDeliveryEnabled: parsedBody.data.cashOnDeliveryEnabled,
      cashOnDeliveryInstructions:
        parsedBody.data.cashOnDeliveryInstructions ?? current.cashOnDeliveryInstructions,
      onlinePaymentsEnabled: false,
      updatedAt,
    };
    paymentByOffice.set(resolved.state.officeId, next);
    notifyMockDbChanged();

    const dto: OfficePaymentSettingsDto = {
      officeId: resolved.state.officeId,
      cashOnDeliveryEnabled: next.cashOnDeliveryEnabled,
      cashOnDeliveryInstructions: next.cashOnDeliveryInstructions,
      onlinePaymentsEnabled: next.onlinePaymentsEnabled,
      updatedAt: next.updatedAt,
    };
    return HttpResponse.json(dto);
  }),
];
