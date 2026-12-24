#!/usr/bin/env node
/**
 * Render smoke test for the built Next.js app (`pnpm test:smoke`).
 * Starts `next start` against `.next`, opens every launch + shell route in light and dark mode
 * across 360, 768, 1366, 1440, and 1920px using system Chrome/Chromium via `playwright-core`,
 * runs pages in parallel, verifies layout/styling invariants, and saves screenshots.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import {
  SMOKE_MODES,
  SMOKE_ROUTES,
  SMOKE_VIEWPORTS,
  evaluateSmokeInspection,
  filterSmokeConsoleErrors,
  formatTimeoutFailure,
  isAllowedSmokeResponseError,
  routeSlug,
} from "./smoke-render-rules.mjs";

export { SMOKE_MODES, SMOKE_ROUTES, SMOKE_VIEWPORTS };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NEXT_BIN = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
const DEFAULT_SCREENSHOT_DIR = path.join(ROOT, "test-results", "smoke");
const DEFAULT_CONCURRENCY = Math.max(1, Number.parseInt(process.env.SMOKE_CONCURRENCY ?? "4", 10) || 4);

function findChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          path.join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/snap/bin/chromium",
          ];

  return candidates.find((candidate) => candidate && fs.existsSync(candidate)) ?? null;
}

async function launchSystemBrowser() {
  const baseOptions = {
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  };

  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return chromium.launch({ ...baseOptions, executablePath: process.env.CHROME_PATH });
  }

  try {
    return await chromium.launch({ ...baseOptions, channel: "chrome" });
  } catch (channelErr) {
    const executablePath = findChromeExecutable();
    if (executablePath) {
      return chromium.launch({ ...baseOptions, executablePath });
    }
    throw new Error(
      `No system Chrome/Chromium binary found (set CHROME_PATH if installed elsewhere): ${channelErr instanceof Error ? channelErr.message : String(channelErr)}`,
    );
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : null;
      server.close((closeErr) => {
        if (closeErr) reject(closeErr);
        else if (!port) reject(new Error("Could not allocate an ephemeral port"));
        else resolve(port);
      });
    });
  });
}

function probeUrl(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode !== undefined && res.statusCode < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(url, child, stderrLines, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `next start exited early with code ${child.exitCode}.\n${stderrLines.join("")}`,
      );
    }
    if (await probeUrl(url)) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url} after ${timeoutMs}ms.\n${stderrLines.join("")}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (child.exitCode === null) child.kill("SIGKILL");
      resolve();
    }, 5000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function waitForScreenReady(page, route, mode) {
  if (route.expectsShell) {
    await page.waitForSelector("#main-content", { state: "visible", timeout: 15000 });
  }
  await page.waitForFunction(
    (expectedMode) => document.documentElement.getAttribute("data-mode") === expectedMode,
    mode,
    { timeout: 10000 },
  );
  await page.waitForSelector("h1, h2", { state: "visible", timeout: 15000 });
  if (!route.allowSkeletons) {
    await page.waitForFunction(
      () => {
        const skeletons = document.querySelectorAll(".qrew-ui-skeleton");
        for (const el of skeletons) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return false;
        }
        const busy = document.querySelectorAll('[aria-busy="true"]');
        for (const el of busy) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return false;
        }
        return true;
      },
      null,
      { timeout: 15000 },
    );
  }
  await page.evaluate(() => document.fonts?.ready);
}

async function performOpenAction(page, route, mode) {
  if (route.openAction === "first-invoice") {
    const link = page.locator("tbody a[href*='/invoices/']").first();
    await link.waitFor({ state: "visible", timeout: 15000 });
    await Promise.all([
      page.waitForURL(/\/invoices\/[^/]+/, { timeout: 15000 }),
      link.click(),
    ]);
    await waitForScreenReady(page, route, mode);
    return;
  }
  if (route.openAction === "first-template") {
    const btn = page.locator("tbody tr").first().locator("button").first();
    await btn.waitFor({ state: "visible", timeout: 15000 });
    await btn.click();
    await waitForScreenReady(page, route, mode);
  }
}

async function inspectCurrentPage(page) {
  return page.evaluate(() => {
    const innerWidth = window.innerWidth;
    const isVisible = (el) => {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const undefinedClasses = [];
    for (const el of document.querySelectorAll("[class]")) {
      const raw = el.getAttribute("class") || "";
      if (raw.split(/\s+/).includes("undefined")) {
        undefinedClasses.push({
          tag: el.tagName.toLowerCase(),
          id: el.id || null,
          className: raw,
          text: "",
        });
      }
    }

    const inHorizontalScrollContainer = (el) => {
      let parent = el.parentElement;
      while (parent && parent !== document.documentElement) {
        const style = window.getComputedStyle(parent);
        const ox = style.overflowX;
        if ((ox === "auto" || ox === "scroll" || ox === "hidden") && parent.scrollWidth > parent.clientWidth + 1) {
          if (ox === "auto" || ox === "scroll") return true;
        }
        parent = parent.parentElement;
      }
      return false;
    };

    const inClosedDrawer = (el) => {
      let cur = el;
      while (cur && cur !== document.documentElement) {
        if (cur.getAttribute("aria-hidden") === "true" || cur.hasAttribute("inert")) return true;
        if (cur.id === "sidebar" && innerWidth < 1024) {
          const open = document.documentElement.getAttribute("data-sidebar-open") === "true";
          if (!open) return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const cutoffElements = [];
    const unstyledButtons = [];

    for (const el of document.querySelectorAll("body *")) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      const tag = el.tagName.toLowerCase();

      if (tag === "button") {
        const style = window.getComputedStyle(el);
        const borderStyle = `${style.borderTopStyle} ${style.borderRightStyle} ${style.borderBottomStyle} ${style.borderLeftStyle}`;
        if (borderStyle.includes("outset")) {
          unstyledButtons.push({
            tag,
            id: el.id || null,
            className: typeof el.className === "string" ? el.className : "",
            text: (el.textContent || "").trim().slice(0, 60),
          });
        }
      }

      if (
        rect.right > innerWidth + 1 &&
        rect.left < innerWidth &&
        !inHorizontalScrollContainer(el) &&
        !inClosedDrawer(el)
      ) {
        cutoffElements.push({
          tag,
          id: el.id || null,
          className: typeof el.className === "string" ? el.className : "",
          text: (el.textContent || "").trim().slice(0, 60),
          right: Math.round(rect.right),
        });
      }
    }

    const mainEl = document.getElementById("main-content");
    const sidebar = document.getElementById("sidebar");
    const sidebarRect = sidebar ? sidebar.getBoundingClientRect() : null;
    const sidebarStyle = sidebar ? window.getComputedStyle(sidebar) : null;
    const header = document.querySelector("header");
    const headerRect = header ? header.getBoundingClientRect() : null;

    return {
      hasMainContent: Boolean(mainEl && isVisible(mainEl)),
      headerHeight: headerRect?.height ?? 0,
      sidebar: sidebar
        ? {
            position: sidebarStyle?.position ?? null,
            width: sidebarRect?.width ?? 0,
          }
        : null,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      undefinedClasses,
      cutoffElements,
      unstyledButtons,
    };
  });
}

async function runPool(items, concurrency, worker) {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

async function checkRouteMatrix(browser, baseUrl, screenshotDir, concurrency) {
  const failures = [];
  const contexts = new Map();

  for (const mode of SMOKE_MODES) {
    for (const viewport of SMOKE_VIEWPORTS) {
      const ctx = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        colorScheme: mode,
        isMobile: viewport.isMobile,
        hasTouch: viewport.hasTouch,
      });
      contexts.set(`${mode}:${viewport.width}`, ctx);
    }
  }

  const tasks = [];
  for (const mode of SMOKE_MODES) {
    for (const viewport of SMOKE_VIEWPORTS) {
      for (const route of SMOKE_ROUTES) {
        tasks.push({ mode, viewport, route });
      }
    }
  }

  try {
    await runPool(tasks, concurrency, async ({ mode, viewport, route }) => {
      const context = contexts.get(`${mode}:${viewport.width}`);
      const page = await context.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      let allowedConflictCount = 0;

      page.on("response", (res) => {
        if (isAllowedSmokeResponseError(res.status(), res.url())) {
          allowedConflictCount += 1;
        }
      });
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => {
        pageErrors.push(err.message || String(err));
      });

      try {
        const response = await page.goto(`${baseUrl}${route.path}`, {
          waitUntil: "domcontentloaded",
          timeout: 30000,
        });
        const httpStatus = response ? response.status() : null;
        if (!httpStatus || httpStatus >= 400) {
          failures.push(
            ...evaluateSmokeInspection({ route, mode, viewport, httpStatus, inspection: null })
          );
          return;
        }

        await waitForScreenReady(page, route, mode);
        if (route.openAction) {
          await performOpenAction(page, route, mode);
        }

        const inspection = await inspectCurrentPage(page);
        const shotName = `${routeSlug(route)}__${mode}__${viewport.width}.png`;
        await page.screenshot({ path: path.join(screenshotDir, shotName) });

        failures.push(
          ...evaluateSmokeInspection({
            route,
            mode,
            viewport,
            httpStatus,
            inspection,
            consoleErrors: filterSmokeConsoleErrors(consoleErrors, allowedConflictCount),
            pageErrors,
          })
        );
      } catch (err) {
        failures.push(
          formatTimeoutFailure(route, mode, viewport, err instanceof Error ? err.message : String(err))
        );
      } finally {
        await page.close();
      }
    });
  } finally {
    await Promise.all([...contexts.values()].map((ctx) => ctx.close()));
  }

  return failures;
}

async function checkSidebarCollapse(browser, baseUrl, screenshotDir) {
  const failures = [];
  const label = "/platform/tenants [light, 1440px, collapsed]";
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
  });

  try {
    const page = await context.newPage();
    try {
      await page.goto(`${baseUrl}/platform/tenants`, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      await page.waitForSelector("#sidebar", { state: "visible", timeout: 15000 });
      await page.waitForSelector("#sidebar-toggle-btn", { state: "visible", timeout: 15000 });

      const expandedWidth = await page.evaluate(
        () => document.getElementById("sidebar")?.getBoundingClientRect().width ?? 0,
      );

      await page.click("#sidebar-toggle-btn");
      await page.waitForFunction(
        (prevWidth) => {
          const collapsed =
            document.documentElement.getAttribute("data-sidebar-collapsed") === "true";
          const width = document.getElementById("sidebar")?.getBoundingClientRect().width ?? 0;
          return collapsed && width > 0 && width < prevWidth;
        },
        expandedWidth,
        { timeout: 5000 },
      );

      await page.waitForTimeout(350);
      const collapsedWidth = await page.evaluate(
        () => document.getElementById("sidebar")?.getBoundingClientRect().width ?? 0,
      );
      await page.screenshot({
        path: path.join(screenshotDir, "platform-tenants__light__1440-collapsed.png"),
      });

      if (collapsedWidth <= 0 || collapsedWidth >= expandedWidth) {
        failures.push(
          `${label}: expected collapsed #sidebar width < expanded (${expandedWidth}) and > 0, got ${collapsedWidth}`,
        );
      }
    } catch (err) {
      failures.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      await page.close();
    }
  } finally {
    await context.close();
  }

  return failures;
}

export async function runSmokeRender({
  screenshotDir = process.env.SMOKE_SCREENSHOT_DIR || DEFAULT_SCREENSHOT_DIR,
  concurrency = DEFAULT_CONCURRENCY,
} = {}) {
  if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
    throw new Error("Missing .next production build. Run `pnpm build` before `pnpm test:smoke`.");
  }

  fs.mkdirSync(screenshotDir, { recursive: true });
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const stderrLines = [];
  const startedAt = Date.now();

  const server = spawn(process.execPath, [NEXT_BIN, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (chunk) => stderrLines.push(chunk.toString()));

  let browser;
  try {
    await waitForServer(`${baseUrl}/platform/tenants`, server, stderrLines);
    browser = await launchSystemBrowser();
    const failures = [
      ...(await checkRouteMatrix(browser, baseUrl, screenshotDir, concurrency)),
      ...(await checkSidebarCollapse(browser, baseUrl, screenshotDir)),
    ];
    const durationSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    return { failures, screenshotDir, durationSec };
  } finally {
    if (browser) await browser.close();
    await stopServer(server);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSmokeRender()
    .then(({ failures, screenshotDir, durationSec }) => {
      const total = SMOKE_ROUTES.length * SMOKE_MODES.length * SMOKE_VIEWPORTS.length + 1;
      if (failures.length > 0) {
        console.error(failures.map((f) => `✗ ${f}`).join("\n"));
        console.error(
          `\n${failures.length} failure(s) across ${total} checks in ${durationSec}s. Screenshots: ${path.relative(ROOT, screenshotDir)}`
        );
        process.exit(1);
      }
      console.log(
        `✓ Smoke render passed across ${total} checks (${SMOKE_ROUTES.length} routes × ${SMOKE_MODES.length} modes × ${SMOKE_VIEWPORTS.length} viewports + collapsed sidebar) in ${durationSec}s. Screenshots: ${path.relative(ROOT, screenshotDir)}`
      );
    })
    .catch((err) => {
      console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
}
