import {
  DEFAULT_INVOICE_NUMBERING,
  type InvoiceDocument,
  type InvoiceKind,
  type InvoiceTemplateDto,
  type InvoiceTemplateListItemDto,
  type InvoiceTemplateVersionDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { validateDocument } from "@/lib/formula";
import { engineDocumentFor } from "@/lib/invoice-file-values";
import { INVOICE_TEMPLATES_SEED } from "@/lib/seed/invoice-templates";
import { newUuidV7 } from "./office-state";

export type MockInvoiceTemplate = Omit<InvoiceTemplateDto, "problems">;

export interface InvoiceTemplateMockState {
  /** Oldest first, archived ones included. */
  templates: MockInvoiceTemplate[];
  versions: InvoiceTemplateVersionDto[];
}

const STATES = new WeakMap<DataStore, Map<string, InvoiceTemplateMockState>>();

function seedState(officeId: string): InvoiceTemplateMockState {
  const state: InvoiceTemplateMockState = { templates: [], versions: [] };
  for (const seed of INVOICE_TEMPLATES_SEED) {
    if (seed.officeId.toLowerCase() !== officeId.toLowerCase()) continue;
    const document = structuredClone(seed.document) as InvoiceDocument;
    state.templates.push({
      id: seed.id,
      kind: "general",
      name: seed.name,
      code: seed.code,
      description: seed.description,
      status: "active",
      isDefault: seed.isDefault,
      latestVersionNo: 1,
      lockVersion: 0,
      createdAt: seed.createdAt,
      updatedAt: seed.createdAt,
      document,
      numbering: structuredClone(DEFAULT_INVOICE_NUMBERING),
      defaultPaymentTerms: null,
      defaultDueDays: null,
    });
    state.versions.push({
      id: newUuidV7(),
      templateId: seed.id,
      versionNo: 1,
      note: null,
      publishedBy: null,
      publishedAt: seed.createdAt,
      document: structuredClone(document),
    });
  }
  return state;
}

export function getInvoiceTemplateState(db: DataStore, officeId: string): InvoiceTemplateMockState {
  let byOffice = STATES.get(db);
  if (!byOffice) {
    byOffice = new Map();
    STATES.set(db, byOffice);
  }
  let state = byOffice.get(officeId);
  if (!state) {
    state = seedState(officeId);
    byOffice.set(officeId, state);
  }
  return state;
}

export function templateProblems(kind: InvoiceKind, document: InvoiceDocument) {
  return validateDocument(engineDocumentFor(document), { kind }).map(({ code, message, location }) => ({
    code,
    message,
    location,
  }));
}

export function toTemplateDto(template: MockInvoiceTemplate): InvoiceTemplateDto {
  return {
    ...structuredClone(template),
    problems: templateProblems(template.kind, template.document),
  };
}

export function toTemplateListItem(template: MockInvoiceTemplate): InvoiceTemplateListItemDto {
  return {
    id: template.id,
    kind: template.kind,
    name: template.name,
    code: template.code,
    description: template.description,
    status: template.status,
    isDefault: template.isDefault,
    latestVersionNo: template.latestVersionNo,
    lockVersion: template.lockVersion,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
  };
}
