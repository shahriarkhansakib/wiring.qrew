import type { OfficeWorkspaceConfig } from "../office-sections-config";

export interface OfficeConfig {
  code: string;
  tier: string;
  floorArea: string;
  maxOccupancy: number;
  operatingHours: string;
  primaryContact: string;
  emergencyContact: string;
  shifts: string[];
  checkInGrace: string;
  accessControlMode: string;
  workspaceConfig?: OfficeWorkspaceConfig;
}

export interface OperationalDeliverable {
  name: string;
  token: string;
  equation: string;
}

export interface OperationalFile {
  id: string;
  type: "project" | "product" | string;
  fileCode: string;
  title: string;
  officeId: string;
  tenantId: string;
  clientName: string;
  clientCode: string;
  billingTerms: string;
  status: string;
  vesselName?: string;
  portCall?: string;
  terminal?: string;
  voyageNo?: string;
  grt?: number;
  nrt?: number;
  arrivalDate?: string;
  berthingDate?: string;
  departureDate?: string;
  scheduledDates?: string;
  sku?: string;
  baseUnitPrice?: number;
  stockOnHand?: string;
  defaultDeliverables: OperationalDeliverable[];
}

export interface PremadeDeliverable {
  token: string;
  name: string;
  equation: string;
  category: string;
}
