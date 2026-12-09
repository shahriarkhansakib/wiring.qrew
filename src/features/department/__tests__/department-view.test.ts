import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { generateStaticParams } from "@/app/(workspace)/department/[deptId]/[view]/page";
import { parseRouteFromPathname, routes } from "@/lib/routes";
import { SEED_IDS } from "@/lib/seed-ids";
import { DepartmentView } from "../DepartmentView";

describe("DepartmentView placeholder", () => {
  describe("happy paths", () => {
    it("renders the placeholder for a seeded department id", () => {
      const html = renderToStaticMarkup(
        React.createElement(DepartmentView, {
          deptId: SEED_IDS.department.chittagongOps,
          view: "overview",
        })
      );
      expect(html).toContain("Department Workspace");
      expect(html).toContain("Departments are optional and not set up for this office");
    });

    it("keeps department route generation and path parsing working", () => {
      const staticParams = generateStaticParams();
      expect(staticParams.length).toBeGreaterThan(0);
      expect(staticParams.some((p) => p.deptId === SEED_IDS.department.chittagongOps && p.view === "overview")).toBe(
        true
      );
      expect(routes.department(SEED_IDS.department.chittagongOps, "overview")).toBe(
        `/department/${SEED_IDS.department.chittagongOps}/overview`
      );
    });
  });

  describe("edge cases", () => {
    it("renders the same placeholder for any view segment", () => {
      const overviewHtml = renderToStaticMarkup(
        React.createElement(DepartmentView, {
          deptId: SEED_IDS.department.chittagongOps,
          view: "overview",
        })
      );
      const membersHtml = renderToStaticMarkup(
        React.createElement(DepartmentView, {
          deptId: SEED_IDS.department.chittagongOps,
          view: "members",
        })
      );
      const customHtml = renderToStaticMarkup(
        React.createElement(DepartmentView, {
          deptId: SEED_IDS.department.chittagongOps,
          view: "custom-tab",
        })
      );

      expect(membersHtml).toBe(overviewHtml);
      expect(customHtml).toBe(overviewHtml);
      expect(parseRouteFromPathname(`/department/${SEED_IDS.department.chittagongOps}/custom-tab`)).toMatchObject({
        workspace: "department",
        deptId: SEED_IDS.department.chittagongOps,
        view: "custom-tab",
      });
    });
  });

  describe("error cases", () => {
    it("renders the placeholder cleanly for an unknown department id without crashing", () => {
      const html = renderToStaticMarkup(
        React.createElement(DepartmentView, {
          deptId: "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b",
          view: "overview",
        })
      );
      expect(html).toContain("Departments are optional and not set up for this office");
    });
  });
});
