// Tests for scripts/check-schema-sql.mjs and scripts/generate-schema-jsonb-manifest.mjs. Uses Vitest globals.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_SQL_REL,
  EXPECTED_TABLES,
  loadContractsModule,
  parseJsonbComment,
  parseSqlSchema,
  validateSqlSchema,
} from "./check-schema-sql.mjs";
import {
  buildJsonbManifest,
  DEFAULT_MANIFEST_REL,
  runJsonbManifestCli,
} from "./generate-schema-jsonb-manifest.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SQL_PATH = path.join(REPO_ROOT, DEFAULT_SQL_REL);

function readSchemaSql() {
  return fs.readFileSync(SQL_PATH, "utf8");
}

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "schema-sql-test-"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("qrew1 SQL schema & JSONB manifest", () => {
  describe("happy paths", () => {
    it("validates docs/schema/qrew1.sql with all 18 E-commerce v1 tables and zero invariant errors", async () => {
      const sql = readSchemaSql();
      const contracts = await loadContractsModule(REPO_ROOT);
      const parsed = parseSqlSchema(sql);

      expect(parsed.tableOrder).toEqual(EXPECTED_TABLES);
      expect(parsed.tableOrder).toHaveLength(18);

      const errors = validateSqlSchema(sql, { rootDir: REPO_ROOT, contracts });
      expect(errors).toEqual([]);
    });

    it("serializes every JSONB column's Zod schema via z.toJSONSchema() and matches committed jsonb-manifest.json", async () => {
      const manifest = await buildJsonbManifest({ rootDir: REPO_ROOT });
      expect(manifest.columnCount).toBe(9);
      expect(Object.keys(manifest.columns)).toEqual([
        "audit_logs.metadata",
        "office_customers.fields",
        "office_orders.fields",
        "office_page_configs.pages",
        "office_products.fields",
        "office_staff.fields",
        "office_suppliers.fields",
        "subscription_plans.entitlements",
        "subscription_plans.quotas",
      ]);

      for (const entry of Object.values(manifest.columns)) {
        expect(entry.jsonSchema).toBeDefined();
        expect(entry.jsonSchema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
      }

      const logs = [];
      const errors = [];
      const code = await runJsonbManifestCli({
        rootDir: REPO_ROOT,
        outputRel: DEFAULT_MANIFEST_REL,
        check: true,
        log: (msg) => logs.push(msg),
        errorLog: (msg) => errors.push(msg),
      });

      expect(code).toBe(0);
      expect(errors).toEqual([]);
      expect(logs[0]).toContain("up to date");
    });
  });

  describe("edge cases", () => {
    it("enforces partial unique indexes on soft-archived identifiers while keeping global uniqueness on plans and memberships", () => {
      const parsed = parseSqlSchema(readSchemaSql());

      const skuIndex = parsed.indexes.find((i) => i.name === "uq_office_products_sku_active");
      expect(skuIndex).toBeDefined();
      expect(skuIndex.unique).toBe(true);
      expect(skuIndex.whereClause).toMatch(/archived_at\s+IS\s+NULL/i);

      const customerEmailIdx = parsed.indexes.find((i) => i.name === "uq_office_customers_email_active");
      expect(customerEmailIdx).toBeDefined();
      expect(customerEmailIdx.whereClause).toMatch(/archived_at\s+IS\s+NULL\s+AND\s+email\s*<>\s*''/i);

      const planKeyIdx = parsed.indexes.find((i) => i.name === "uq_subscription_plans_key_ci");
      expect(planKeyIdx).toBeDefined();
      expect(planKeyIdx.unique).toBe(true);
      expect(planKeyIdx.whereClause).toBeNull();
    });

    it("allows signed stock deltas with CHECK (delta_qty <> 0) and balance invariant on office_stock_movements", () => {
      const parsed = parseSqlSchema(readSchemaSql());
      const movements = parsed.tables.get("office_stock_movements");

      expect(movements).toBeDefined();
      expect(movements.columns.get("delta_qty")?.type).toBe("INTEGER");
      expect(movements.checks.some((c) => /delta_qty\s*<>\s*0/i.test(c))).toBe(true);
      expect(movements.checks.some((c) => /updated_stock\s*=\s*previous_stock\s*\+\s*delta_qty/i.test(c))).toBe(true);
    });

    it("parses optional field and collection qualifiers in structured JSONB comments", () => {
      const withField = parseJsonbComment(
        "jsonb: kind=static-versioned; schema=OfficeConfiguredPagesDtoSchema; field=pages; contract=src/contracts/proposed/office-config.ts; index=opaque | Published pages",
      );
      expect(withField).toEqual({
        kind: "static-versioned",
        schema: "OfficeConfiguredPagesDtoSchema",
        field: "pages",
        collection: null,
        contract: "src/contracts/proposed/office-config.ts",
        index: "opaque",
        description: "Published pages",
      });

      const withCollection = parseJsonbComment(
        "jsonb: kind=static-versioned; schema=PlanEntitlementSchema; collection=array; contract=src/contracts/proposed/subscription-plans.ts; index=opaque | Feature list",
      );
      expect(withCollection?.collection).toBe("array");
    });
  });

  describe("error cases", () => {
    it("fails when a money column uses FLOAT, NUMERIC, or DECIMAL instead of BIGINT", async () => {
      const contracts = await loadContractsModule(REPO_ROOT);
      const badSql = readSchemaSql().replace(
        "  price_minor BIGINT NOT NULL",
        "  price_minor NUMERIC(12, 2) NOT NULL",
      );
      const errors = validateSqlSchema(badSql, { rootDir: REPO_ROOT, contracts });
      expect(errors.some((e) => e.includes("office_products.price_minor") && e.includes("BIGINT"))).toBe(true);

      const floatSql = readSchemaSql().replace(
        "  total_minor BIGINT NOT NULL",
        "  total_minor FLOAT NOT NULL",
      );
      const floatErrors = validateSqlSchema(floatSql, { rootDir: REPO_ROOT, contracts });
      expect(floatErrors.some((e) => e.includes("office_orders.total_minor") && e.includes("BIGINT"))).toBe(true);
    });

    it("fails when a JSONB column is missing its structured schema/index comment or GIN index", async () => {
      const contracts = await loadContractsModule(REPO_ROOT);
      const missingCommentSql = readSchemaSql().replace(
        /COMMENT ON COLUMN office_products\.fields IS[\s\S]*?;/i,
        "",
      );
      const errors = validateSqlSchema(missingCommentSql, { rootDir: REPO_ROOT, contracts });
      expect(errors.some((e) => e.includes("office_products.fields") && e.includes("COMMENT ON COLUMN"))).toBe(true);

      const missingGinSql = readSchemaSql().replace(
        /CREATE INDEX idx_office_products_fields_gin[\s\S]*?;/i,
        "",
      );
      const ginErrors = validateSqlSchema(missingGinSql, { rootDir: REPO_ROOT, contracts });
      expect(ginErrors.some((e) => e.includes("office_products.fields") && e.includes("GIN"))).toBe(true);
    });

    it("fails when a JSONB comment references an unknown Zod schema or missing contract file", async () => {
      const contracts = await loadContractsModule(REPO_ROOT);
      const badSchemaSql = readSchemaSql().replace(
        "schema=PlanQuotasSchema",
        "schema=DoesNotExistSchema",
      );
      const errors = validateSqlSchema(badSchemaSql, { rootDir: REPO_ROOT, contracts });
      expect(errors.some((e) => e.includes("DoesNotExistSchema"))).toBe(true);
    });

    it("fails when an office_* table omits the composite (tenant_id, office_id) FK or media size limit", async () => {
      const contracts = await loadContractsModule(REPO_ROOT);
      const missingFkSql = readSchemaSql().replace(
        /CONSTRAINT fk_office_orders_office FOREIGN KEY[^,]+,/i,
        "",
      );
      const fkErrors = validateSqlSchema(missingFkSql, { rootDir: REPO_ROOT, contracts });
      expect(fkErrors.some((e) => e.includes("office_orders") && e.includes("composite FOREIGN KEY"))).toBe(true);

      const badMediaSql = readSchemaSql().replace("2097152", "10485760");
      const mediaErrors = validateSqlSchema(badMediaSql, { rootDir: REPO_ROOT, contracts });
      expect(mediaErrors.some((e) => e.includes("office_product_media") && e.includes("2097152"))).toBe(true);
    });

    it("returns non-zero from manifest --check when docs/schema/jsonb-manifest.json is stale or missing", async () => {
      const logs = [];
      const errors = [];
      const missingRel = path.relative(REPO_ROOT, path.join(tempDir, "missing.json"));
      const codeMissing = await runJsonbManifestCli({
        rootDir: REPO_ROOT,
        outputRel: missingRel,
        check: true,
        log: (m) => logs.push(m),
        errorLog: (m) => errors.push(m),
      });
      expect(codeMissing).toBe(1);
      expect(errors.some((e) => e.includes("missing"))).toBe(true);

      const stalePath = path.join(tempDir, "stale.json");
      fs.writeFileSync(stalePath, '{"stale":true}\n', "utf8");
      const staleErrors = [];
      const codeStale = await runJsonbManifestCli({
        rootDir: REPO_ROOT,
        outputRel: path.relative(REPO_ROOT, stalePath),
        check: true,
        log: (m) => logs.push(m),
        errorLog: (m) => staleErrors.push(m),
      });
      expect(codeStale).toBe(1);
      expect(staleErrors.some((e) => e.includes("out of date"))).toBe(true);
    });
  });
});
