export {
  MAX_GRID_COLS,
  buildCellMatrix,
  cloneTemplate,
  ensureHeaderGrid,
  formatFieldLabel,
  getCleanFieldValue,
  nextTemplateItemId,
  sortAndNormalizeGrid,
  syncGridToHeaderFields,
} from "./header-grid/header-grid-core";
export {
  clearGridCell,
  deleteGridCol,
  deleteGridRow,
  getCellCapabilities,
  insertGridCol,
  insertGridRow,
  mergeGridCell,
  splitGridCell,
  swapCellPayloads,
  swapGridCellsById,
  switchGridCellDirection,
} from "./header-grid/header-grid-ops";
export {
  autoBalanceGrid,
  evaluateCenterCrossingCol,
  evaluateCenterCrossingRow,
  shiftInsertGridCell,
  type GridColBound,
  type GridRowBound,
} from "./header-grid/header-grid-drag";
export {
  applyOperationalFileToTemplate,
  insertPremadeDeliverableIntoSection,
} from "./header-grid/header-grid-presets";
