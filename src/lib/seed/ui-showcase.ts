import type { DetailsModalEntry, ExpenseRecord } from "../types/shared";

export const INITIAL_EXPENSES: ExpenseRecord[] = [
  { id: "ebbf18b1-e98d-762c-87db-f05f6c70417a", recordId: "REC-001", spentBy: "Sakib", category: "Office", amount: "$342.00", numericAmount: 342.0, date: "Nov 21, 2026", file: "file1", description: "grh", archived: false },
  { id: "f662c37f-2281-77b7-b299-077298215a8e", recordId: "REC-002", spentBy: "Sakib", category: "MMD", amount: "$180.00", numericAmount: 180.0, date: "Nov 20, 2026", file: "Schumi 2", description: "marine survey", archived: false },
  { id: "31f08bfd-7b10-7b31-b1ff-5e6b7e537e2f", recordId: "REC-003", spentBy: "Fahim", category: "Office", amount: "$342.00", numericAmount: 342.0, date: "Nov 21, 2026", file: "file1", description: "-", archived: false },
  { id: "cf6afa62-3d77-723a-a12e-5f820254f7b0", recordId: "REC-004", spentBy: "Fahim", category: "Levy Fund", amount: "$750.00", numericAmount: 750.0, date: "Nov 18, 2026", file: "Schumi 2", description: "escrow deposit", archived: false },
  { id: "62afb0fd-aa18-7419-9098-18d544255775", recordId: "REC-005", spentBy: "Ratul", category: "MMD", amount: "$100.00", numericAmount: 100.0, date: "Nov 21, 2026", file: "Schumi 2", description: "-", archived: false },
  { id: "f3144d4e-469d-776d-b22b-bc9aba909117", recordId: "REC-006", spentBy: "Ratul", category: "Office", amount: "$215.00", numericAmount: 215.0, date: "Nov 17, 2026", file: "file1", description: "supplies", archived: false },
  { id: "35e7cdd5-eca4-72e2-8118-9d8300d28afd", recordId: "REC-007", spentBy: "Soral", category: "Levy Fund", amount: "$1000.00", numericAmount: 1000.0, date: "Nov 19, 2026", file: "Schumi 2", description: "-", archived: false },
  { id: "1f46162c-cd3c-7e8f-9615-866ce6bc3e61", recordId: "REC-008", spentBy: "Soral", category: "Office", amount: "$450.00", numericAmount: 450.0, date: "Nov 16, 2026", file: "file1", description: "license renewal", archived: false },
  { id: "b1269216-3715-7d19-a98c-8e788177c69f", recordId: "REC-009", spentBy: "Sakib", category: "-", amount: "$95.00", numericAmount: 95.0, date: "Nov 15, 2026", file: "-", description: "pending invoice", archived: false },
  { id: "ce0b2578-8b55-7a6e-9b8f-648dab525095", recordId: "REC-010", spentBy: "-", category: "Office", amount: "$60.00", numericAmount: 60.0, date: "Nov 14, 2026", file: "file1", description: "miscellaneous", archived: false },
];

export const DETAILS_MODAL_DATA: Record<string, DetailsModalEntry> = {
  Sakib: {
    title: "Sakib",
    status: "Active",
    entityType: "Member",
    createdAt: "Nov 21, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "file1", status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$342.00" },
      { fileName: "procurement_it_01", status: "Completed", arrivalDate: "Nov 18, 2026", expenses: "$450.00" },
      { fileName: "qrew_core_specs", status: "Active", arrivalDate: "Nov 15, 2026", expenses: "$120.00" },
    ],
  },
  Fahim: {
    title: "Fahim",
    status: "Active",
    entityType: "Member",
    createdAt: "Nov 21, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "file1", status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$342.00" },
      { fileName: "cloud_infra_v2", status: "Active", arrivalDate: "Nov 20, 2026", expenses: "$280.00" },
      { fileName: "db_cluster_staging", status: "Completed", arrivalDate: "Nov 16, 2026", expenses: "$510.00" },
    ],
  },
  Ratul: {
    title: "Ratul",
    status: "Active",
    entityType: "Member",
    createdAt: "Nov 21, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "Schumi 2", status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$100.00" },
      { fileName: "marine_survey_cert", status: "Active", arrivalDate: "Nov 19, 2026", expenses: "$350.00" },
      { fileName: "berth_inspection_b4", status: "Completed", arrivalDate: "Nov 17, 2026", expenses: "$220.00" },
    ],
  },
  Soral: {
    title: "Soral",
    status: "Active",
    entityType: "Member",
    createdAt: "Nov 19, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "Schumi 2", status: "Active", arrivalDate: "Nov 19, 2026", expenses: "$1000.00" },
      { fileName: "anchorage_levy_cpa", status: "Active", arrivalDate: "Nov 14, 2026", expenses: "$1,450.00" },
      { fileName: "treasury_tax_vessel", status: "Completed", arrivalDate: "Nov 10, 2026", expenses: "$890.00" },
    ],
  },
  Office: {
    title: "Office",
    status: "Active",
    entityType: "Category",
    createdAt: "Nov 01, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "file1", status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$342.00" },
      { fileName: "facility_rent_invoice", status: "Completed", arrivalDate: "Nov 15, 2026", expenses: "$1,200.00" },
      { fileName: "stationery_q4", status: "Active", arrivalDate: "Nov 10, 2026", expenses: "$180.00" },
    ],
  },
  MMD: {
    title: "MMD",
    status: "Active",
    entityType: "Category",
    createdAt: "Oct 25, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "Schumi 2", status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$100.00" },
      { fileName: "cpa_port_clearance", status: "Active", arrivalDate: "Nov 18, 2026", expenses: "$650.00" },
      { fileName: "mercantile_marine_fee", status: "Completed", arrivalDate: "Nov 12, 2026", expenses: "$400.00" },
    ],
  },
  "Levy Fund": {
    title: "Levy Fund",
    status: "Active",
    entityType: "Category",
    createdAt: "Oct 15, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "Schumi 2", status: "Active", arrivalDate: "Nov 19, 2026", expenses: "$1000.00" },
      { fileName: "port_anchorage_escrow", status: "Active", arrivalDate: "Nov 16, 2026", expenses: "$2,500.00" },
      { fileName: "cpa_surcharge_vessel", status: "Completed", arrivalDate: "Nov 08, 2026", expenses: "$1,150.00" },
    ],
  },
  file1: {
    title: "file1",
    status: "Active",
    entityType: "File",
    createdAt: "Nov 21, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "file1_manifest_doc", status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$342.00" },
      { fileName: "vendor_delivery_receipt", status: "Completed", arrivalDate: "Nov 20, 2026", expenses: "$342.00" },
      { fileName: "customs_assessment_slip", status: "Active", arrivalDate: "Nov 18, 2026", expenses: "$150.00" },
    ],
  },
  "Schumi 2": {
    title: "Schumi 2",
    status: "Active",
    entityType: "File",
    createdAt: "Nov 19, 2026",
    sectionTitle: "Client Files",
    subtable: [
      { fileName: "schumi2_bunkering_levy", status: "Active", arrivalDate: "Nov 19, 2026", expenses: "$1000.00" },
      { fileName: "schumi2_mmd_survey", status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$100.00" },
      { fileName: "harbor_pilot_voucher", status: "Completed", arrivalDate: "Nov 17, 2026", expenses: "$480.00" },
    ],
  },
};
