import type { ExpenseRecord } from "@/lib/types";

export type ColKey = "recordId" | "spentBy" | "category" | "amount" | "date" | "archivedAt" | "file";
export type AllColKey = ColKey | "actions";
export type ViewMode = "list" | "tree" | "folder";
export type GroupByKey = "date" | "spentBy" | "category" | "file" | "amount";
export type DateDepth = "year" | "month" | "date";

export interface SortConfig {
  id: string;
  col: ColKey;
  dir: "asc" | "desc";
  label: string;
}

export interface DayGroupNode {
  key: string;
  label: string;
  dayNum: number;
  timestamp: number;
  recordCount: number;
  totalAmount: number;
  items: ExpenseRecord[];
}

export interface MonthGroupNode {
  key: string;
  label: string;
  monthIndex: number;
  recordCount: number;
  totalAmount: number;
  subDays?: DayGroupNode[];
  items?: ExpenseRecord[];
}

export interface HierarchyGroupNode {
  key: string;
  label: string;
  recordCount: number;
  totalAmount: number;
  subGroups?: MonthGroupNode[];
  items?: ExpenseRecord[];
}

export interface SortRowButton {
  id: string;
  col: ColKey;
  dir: "asc" | "desc";
  btnLabel: string;
  fullLabel: string;
}

export interface SortRowGroup {
  isDivider?: false;
  col: ColKey;
  label: string;
  buttons: [SortRowButton, SortRowButton];
}

export type SortMenuEntry = SortRowGroup | { isDivider: true; id: string };

export const DATE_DEPTH_OPTIONS: Array<{
  id: DateDepth;
  levelNum: number;
  label: string;
  desc: string;
  pathText: string;
}> = [
  { id: "year", levelNum: 1, label: "Year", desc: "Open Year to view all records directly", pathText: "Year -> Records" },
  { id: "month", levelNum: 2, label: "Month", desc: "Year -> Month, open Month records directly", pathText: "Year -> Month -> Records" },
  { id: "date", levelNum: 3, label: "Date", desc: "Year -> Month -> Date -> Date records", pathText: "Year -> Month -> Date -> Records" },
];

export const DEFAULT_SORT_CONFIG: SortConfig = {
  id: "recordId-asc",
  col: "recordId",
  dir: "asc",
  label: "File ID (Asc) (default)",
};

export const VIEW_MODE_OPTIONS: Array<{ id: ViewMode; label: string }> = [
  { id: "list", label: "List" },
  { id: "tree", label: "Tree" },
  { id: "folder", label: "Folder" },
];

export const GROUP_BY_OPTIONS: Array<{ id: GroupByKey; label: string }> = [
  { id: "date", label: "Date" },
  { id: "spentBy", label: "Spent By" },
  { id: "category", label: "Category" },
  { id: "file", label: "File" },
  { id: "amount", label: "Amount" },
];

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const SORT_ROW_GROUPS: SortRowGroup[] = [
  {
    col: "date",
    label: "Date",
    buttons: [
      { id: "date-desc", col: "date", dir: "desc", btnLabel: "Newest", fullLabel: "Date (Newest)" },
      { id: "date-asc", col: "date", dir: "asc", btnLabel: "Oldest", fullLabel: "Date (Oldest)" },
    ],
  },
  {
    col: "archivedAt",
    label: "Archived at",
    buttons: [
      { id: "archivedAt-desc", col: "archivedAt", dir: "desc", btnLabel: "Newest", fullLabel: "Archived at (Newest)" },
      { id: "archivedAt-asc", col: "archivedAt", dir: "asc", btnLabel: "Oldest", fullLabel: "Archived at (Oldest)" },
    ],
  },
  {
    col: "spentBy",
    label: "Spent By",
    buttons: [
      { id: "spentBy-asc", col: "spentBy", dir: "asc", btnLabel: "A-Z", fullLabel: "Spent By (A-Z)" },
      { id: "spentBy-desc", col: "spentBy", dir: "desc", btnLabel: "Z-A", fullLabel: "Spent By (Z-A)" },
    ],
  },
  {
    col: "category",
    label: "Category",
    buttons: [
      { id: "category-asc", col: "category", dir: "asc", btnLabel: "A-Z", fullLabel: "Category (A-Z)" },
      { id: "category-desc", col: "category", dir: "desc", btnLabel: "Z-A", fullLabel: "Category (Z-A)" },
    ],
  },
  {
    col: "amount",
    label: "Amount",
    buttons: [
      { id: "amount-asc", col: "amount", dir: "asc", btnLabel: "Lowest", fullLabel: "Amount (Lowest)" },
      { id: "amount-desc", col: "amount", dir: "desc", btnLabel: "Highest", fullLabel: "Amount (Highest)" },
    ],
  },
  {
    col: "file",
    label: "File / Project",
    buttons: [
      { id: "file-asc", col: "file", dir: "asc", btnLabel: "A-Z", fullLabel: "File / Project (A-Z)" },
      { id: "file-desc", col: "file", dir: "desc", btnLabel: "Z-A", fullLabel: "File / Project (Z-A)" },
    ],
  },
  {
    col: "recordId",
    label: "File ID",
    buttons: [
      { id: "recordId-asc", col: "recordId", dir: "asc", btnLabel: "Asc (default)", fullLabel: "File ID (Asc) (default)" },
      { id: "recordId-desc", col: "recordId", dir: "desc", btnLabel: "Desc", fullLabel: "File ID (Desc)" },
    ],
  },
];

export const SEARCH_MENU_COLS = new Set<ColKey>(["spentBy", "category", "file"]);

export const TABLE_COLUMNS: Array<{ id: AllColKey; label: string }> = [
  { id: "recordId", label: "File ID" },
  { id: "spentBy", label: "Spent By" },
  { id: "category", label: "Category" },
  { id: "amount", label: "Amount" },
  { id: "date", label: "Date" },
  { id: "archivedAt", label: "Archived at" },
  { id: "file", label: "File / Project" },
  { id: "actions", label: "Action" },
];

export const DEFAULT_WIDTHS: Record<AllColKey, number> = {
  recordId: 140,
  spentBy: 220,
  category: 170,
  amount: 135,
  date: 150,
  archivedAt: 190,
  file: 190,
  actions: 170,
};

export const MIN_COLUMN_WIDTHS: Record<AllColKey, number> = {
  recordId: 100,
  spentBy: 95,
  category: 95,
  amount: 90,
  date: 85,
  archivedAt: 120,
  file: 115,
  actions: 105,
};
