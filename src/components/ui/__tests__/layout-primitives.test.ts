import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BlankTitledPage,
  DescriptionList,
  EmptyState,
  Grid,
  PageHeader,
  Section,
  Stack,
  Toolbar,
} from "../index";
import {
  resolveDescriptionListVariant,
  resolveEmptyStateSize,
  resolveEmptyStateVariant,
  resolveGridAlign,
  resolveGridAutoMode,
  resolveGridColumns,
  resolveGridElement,
  resolveMinItemWidth,
  resolvePageHeaderHeadingTag,
  resolveSectionHeadingLevel,
  resolveSectionVariant,
  resolveSpaceToken,
  resolveStackAlign,
  resolveStackDirection,
  resolveStackElement,
  resolveStackJustify,
  resolveStackWrap,
  resolveToolbarVariant,
  spaceTokenToVar,
} from "../layout-helpers";

describe("Layout primitives", () => {
  describe("happy paths", () => {
    it("resolves default props and spacing tokens cleanly", () => {
      expect(resolveSpaceToken(undefined)).toBe("4");
      expect(spaceTokenToVar("6")).toBe("var(--space-6)");
      expect(resolveStackDirection(undefined)).toBe("vertical");
      expect(resolveStackAlign(undefined, "vertical")).toBe("stretch");
      expect(resolveStackAlign(undefined, "horizontal")).toBe("center");
      expect(resolveStackJustify(undefined)).toBe("start");
      expect(resolveStackWrap(undefined, "vertical")).toBe(false);
      expect(resolveStackWrap(undefined, "horizontal")).toBe(true);
      expect(resolveGridColumns(undefined)).toEqual({ base: 1 });
      expect(resolveGridColumns(2)).toEqual({ base: 1, sm: 2 });
      expect(resolveGridColumns(3)).toEqual({ base: 1, sm: 2, md: 3 });
      expect(resolveGridColumns(4)).toEqual({ base: 1, sm: 2, md: 4 });
      expect(resolveGridColumns({ base: 1, sm: 2, md: 3, lg: 4 })).toEqual({
        base: 1,
        sm: 2,
        md: 3,
        lg: 4,
      });
      expect(resolveGridAutoMode(undefined)).toBe("fit");
      expect(resolveToolbarVariant(undefined)).toBe("plain");
      expect(resolveSectionHeadingLevel(undefined)).toBe("h2");
      expect(resolveSectionVariant(undefined)).toBe("plain");
      expect(resolveEmptyStateVariant(undefined)).toBe("plain");
      expect(resolveEmptyStateSize(undefined)).toBe("md");
      expect(resolveDescriptionListVariant(undefined)).toBe("plain");
    });

    it("renders PageHeader and BlankTitledPage with semantic <header>, one <h1>, and Next links", () => {
      const html = renderToStaticMarkup(
        React.createElement(PageHeader, {
          title: "Regional Offices",
          description: "Manage regional branches.",
          badge: React.createElement("span", null, "Active"),
          breadcrumbs: [
            { label: "Platform", href: "/platform/tenants" },
            { label: "Regional Offices" },
          ],
          actions: React.createElement("button", { type: "button" }, "Create Office"),
        }),
      );

      expect(html).toContain("<header");
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain("Regional Offices");
      expect(html).toContain("Manage regional branches.");
      expect(html).toContain('<nav class="');
      expect(html).toContain('aria-label="Breadcrumb"');
      expect(html).toContain('href="/platform/tenants"');
      expect(html).toContain('aria-current="page"');
      expect(html).toContain("Create Office");

      const blankHtml = renderToStaticMarkup(
        React.createElement(BlankTitledPage, { title: "Overview" }),
      );
      expect(blankHtml).toContain("<header");
      expect(blankHtml.match(/<h1\b/g)).toHaveLength(1);
      expect(blankHtml).toContain("Overview");
    });

    it("renders PageHeader backLink via Next Link", () => {
      const html = renderToStaticMarkup(
        React.createElement(PageHeader, {
          title: "Profile",
          backLink: { label: "Back to Workspace", href: "/platform/tenants" },
        }),
      );

      expect(html).toContain('href="/platform/tenants"');
      expect(html).toContain("Back to Workspace");
    });

    it("renders Section with <section aria-labelledby> matching its heading id", () => {
      const html = renderToStaticMarkup(
        React.createElement(
          Section,
          {
            id: "audit-section",
            title: "Audit Log",
            description: "Immutable activity records.",
            variant: "surface",
            headingLevel: "h3",
          },
          React.createElement("p", null, "Body content"),
        ),
      );

      expect(html).toContain('<section id="audit-section"');
      expect(html).toContain('aria-labelledby="audit-section-heading"');
      expect(html).toContain('<h3 id="audit-section-heading"');
      expect(html).toContain("Audit Log");
      expect(html).toContain("Body content");
    });

    it("renders Toolbar with role=\"group\" and aria-label instead of role=\"region\"", () => {
      const html = renderToStaticMarkup(
        React.createElement(Toolbar, {
          ariaLabel: "Tenant filters",
          variant: "attached",
          start: React.createElement("span", null, "Search"),
          end: React.createElement("span", null, "3 items"),
        }),
      );

      expect(html).toContain('role="group"');
      expect(html).toContain('aria-label="Tenant filters"');
      expect(html).not.toContain('role="region"');
      expect(html).toContain("Search");
      expect(html).toContain("3 items");
    });

    it("renders Stack, Grid, DescriptionList, and EmptyState with semantic markup", () => {
      const stackHtml = renderToStaticMarkup(
        React.createElement(
          Stack,
          { as: "ul", direction: "horizontal", gap: "2" },
          React.createElement("li", null, "One"),
          React.createElement("li", null, "Two"),
        ),
      );
      expect(stackHtml).toMatch(/^<ul\b/);
      expect(stackHtml).toContain("--local-gap:var(--space-2)");

      const gridHtml = renderToStaticMarkup(
        React.createElement(
          Grid,
          { as: "ol", columns: 3, gap: "6" },
          React.createElement("li", null, "Card A"),
          React.createElement("li", null, "Card B"),
        ),
      );
      expect(gridHtml).toMatch(/^<ol\b/);
      expect(gridHtml).toContain("--local-gap:var(--space-6)");

      const dlHtml = renderToStaticMarkup(
        React.createElement(DescriptionList, {
          variant: "bordered",
          items: [
            { label: "Tenant ID", value: "tnt_01" },
            { label: "Status", value: "Active" },
          ],
        }),
      );
      expect(dlHtml).toMatch(/^<dl\b/);
      expect(dlHtml).toContain("<dt");
      expect(dlHtml).toContain("Tenant ID");
      expect(dlHtml).toContain("<dd");
      expect(dlHtml).toContain("tnt_01");

      const emptyHtml = renderToStaticMarkup(
        React.createElement(EmptyState, {
          icon: "offices",
          variant: "dashed",
          size: "sm",
          title: "No offices",
          description: "Create one to begin.",
          action: React.createElement("button", { type: "button" }, "Create"),
        }),
      );
      expect(emptyHtml).toContain("No offices");
      expect(emptyHtml).toContain("Create one to begin.");
      expect(emptyHtml).toContain("Create");
      expect(emptyHtml).toContain("<svg");
    });
  });

  describe("edge cases", () => {
    it("handles zero or one child cleanly in Stack, Grid, and DescriptionList", () => {
      const emptyStack = renderToStaticMarkup(React.createElement(Stack));
      expect(emptyStack).toMatch(/^<div\b/);

      const singleGrid = renderToStaticMarkup(
        React.createElement(Grid, { columns: 2 }, React.createElement("div", null, "Solo")),
      );
      expect(singleGrid).toContain("Solo");

      const emptyDl = renderToStaticMarkup(
        React.createElement(DescriptionList, { items: [] }),
      );
      expect(emptyDl).toMatch(/^<dl\b/);
      expect(emptyDl).not.toContain("<dt");
    });

    it("supports zero and half-step spacing tokens and long title truncation", () => {
      expect(spaceTokenToVar("0")).toBe("var(--space-0)");
      expect(spaceTokenToVar("0-5")).toBe("var(--space-0-5)");

      const longTitle = "A".repeat(160);
      const truncatedHtml = renderToStaticMarkup(
        React.createElement(PageHeader, {
          title: longTitle,
          truncateTitle: true,
        }),
      );
      expect(truncatedHtml).toContain(longTitle);
      expect(truncatedHtml).toContain("titleTruncate");
    });

    it("accepts positive px, rem, em, and ch lengths for minItemWidth and supports children in Toolbar", () => {
      expect(resolveMinItemWidth("220px")).toBe("220px");
      expect(resolveMinItemWidth(" 15.5rem ")).toBe("15.5rem");
      expect(resolveMinItemWidth("18em")).toBe("18em");
      expect(resolveMinItemWidth("30ch")).toBe("30ch");

      const gridHtml = renderToStaticMarkup(
        React.createElement(
          Grid,
          { minItemWidth: "220px", autoMode: "fill" },
          React.createElement("div", null, "Fluid"),
        ),
      );
      expect(gridHtml).toContain("--local-grid-min:220px");

      const toolbarChildrenHtml = renderToStaticMarkup(
        React.createElement(
          Toolbar,
          null,
          React.createElement("span", null, "Filter A"),
          React.createElement("span", null, "Filter B"),
        ),
      );
      expect(toolbarChildrenHtml).toContain("Filter A");
      expect(toolbarChildrenHtml).toContain("Filter B");
      expect(toolbarChildrenHtml).not.toContain('role="group"');
    });

    it("omits icon wrapper in EmptyState when icon is null", () => {
      const html = renderToStaticMarkup(
        React.createElement(EmptyState, {
          icon: null,
          title: "Nothing here",
        }),
      );
      expect(html).not.toContain("<svg");
      expect(html).toContain("Nothing here");
    });
  });

  describe("error cases", () => {
    it("falls back to safe defaults on invalid prop values", () => {
      expect(resolveSpaceToken("999")).toBe("4");
      expect(resolveSpaceToken(16)).toBe("4");
      expect(resolveStackDirection("diagonal")).toBe("vertical");
      expect(resolveStackAlign("top", "vertical")).toBe("stretch");
      expect(resolveStackAlign("top", "horizontal")).toBe("center");
      expect(resolveStackJustify("evenly")).toBe("start");
      expect(resolveStackElement("script")).toBe("div");
      expect(resolveGridElement("table")).toBe("div");
      expect(resolveGridAutoMode("stretch")).toBe("fit");
      expect(resolveGridAlign("baseline")).toBe("stretch");
      expect(resolveToolbarVariant("floating")).toBe("plain");
      expect(resolvePageHeaderHeadingTag("h4")).toBe("h1");
      expect(resolveSectionHeadingLevel("h1")).toBe("h2");
      expect(resolveSectionVariant("glass")).toBe("plain");
      expect(resolveEmptyStateVariant("dotted")).toBe("plain");
      expect(resolveEmptyStateSize("lg")).toBe("md");
      expect(resolveDescriptionListVariant("striped")).toBe("plain");
      expect(resolveGridColumns(0)).toEqual({ base: 1 });
      expect(resolveGridColumns(99)).toEqual({ base: 1 });
      expect(resolveGridColumns({ base: 9 as never, sm: -2 as never })).toEqual({
        base: 1,
        sm: 1,
      });
    });

    it("rejects invalid or unsafe minItemWidth strings and falls back to columns", () => {
      expect(resolveMinItemWidth("0px")).toBeNull();
      expect(resolveMinItemWidth("-120px")).toBeNull();
      expect(resolveMinItemWidth("100%")).toBeNull();
      expect(resolveMinItemWidth("calc(100% - 16px)")).toBeNull();
      expect(resolveMinItemWidth("220")).toBeNull();
      expect(resolveMinItemWidth("auto")).toBeNull();
      expect(resolveMinItemWidth("220px; color: red")).toBeNull();
      expect(resolveMinItemWidth(220)).toBeNull();

      const fallbackGridHtml = renderToStaticMarkup(
        React.createElement(
          Grid,
          { columns: 2, minItemWidth: "invalid-css()" },
          React.createElement("div", null, "Safe"),
        ),
      );
      expect(fallbackGridHtml).not.toContain("--local-grid-min");
      expect(fallbackGridHtml).toContain("Safe");
    });
  });
});
