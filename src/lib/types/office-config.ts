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

export interface TemplateHeaderField {
  key: string;
  label: string;
  value: string;
}

export interface HeaderGridCell {
  id: string;
  row: number;
  col: number;
  colspan: number;
  rowspan: number;
  key?: string;
  label?: string;
  value?: string;
  empty?: boolean;
}

export interface HeaderGrid {
  colsCount: number;
  rowsCount: number;
  cells: HeaderGridCell[];
}

export interface TemplateRow {
  id: string;
  token: string;
  name: string;
  equation: string;
  sl?: number;
  editable?: string;
}

export interface TemplateCharge {
  id: string;
  token: string;
  name: string;
  equation: string;
  editable?: string;
}

export interface TemplateSection {
  id: string;
  title: string;
  color?: string;
  rows: TemplateRow[];
  charges?: TemplateCharge[];
  subtotal: {
    token: string;
    label: string;
    equation: string;
  };
}

export interface InvoiceTemplate {
  id: string;
  officeId: string;
  tenantId: string;
  name: string;
  type?: string;
  description?: string;
  code: string;
  tag?: string;
  status: string;
  isDefault: boolean;
  currency: string;
  currencySymbol: string;
  clientName?: string;
  clientCode?: string;
  billingTerms?: string;
  sourceFileId?: string | null;
  sourceFileType?: string | null;
  createdAt: string;
  updatedAt: string;
  headerFields?: TemplateHeaderField[];
  headerGrid?: HeaderGrid;
  globalConstants: Record<string, number>;
  localConstants: Record<string, number>;
  sections: TemplateSection[];
  grandTotal: {
    token: string;
    label: string;
    equation: string;
  };
}
