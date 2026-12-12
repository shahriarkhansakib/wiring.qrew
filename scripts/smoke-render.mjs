#!/usr/bin/env node
/**
 * Render smoke test for the built Next.js app (`pnpm test:smoke`).
 * Starts `next start` against `.next`, opens the main shell routes in light and dark mode
 * at 1440px and 375px using system Chrome/Chromium via `playwright-core`, verifies shell
 * styling & layout invariants, and saves screenshots for inspection / CI artifact upload.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NEXT_BIN = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
const DEFAULT_SCREENSHOT_DIR = path.join(ROOT, "test-results", "smoke");

export const SMOKE_ROUTES = [
  { path: "/platform/tenants", expectsSidebarOnDesktop: true },
  { path: "/office-config/sst/chittagong-store/overview", expectsSidebarOnDesktop: true },
  { path: "/docs/ui-components/design-system", expectsSidebarOnDesktop: true },
  { path: "/docs/api-contracts", expectsSidebarOnDesktop: true },
  { path: "/docs/database-schema", expectsSidebarOnDesktop: true },
  { path: "/profile", expectsSidebarOnDesktop: false },
];

export const SMOKE_MODES = ["light", "dark"];

export const SMOKE_VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 375, height: 812 },
];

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

function slugForRoute(routePath) {
  return routePath.replace(/^\/+/, "").replace(/[^a-zA-Z0-9_-]+/g, "-") || "root";
}

async function checkRouteMatrix(browser, baseUrl, screenshotDir) {
  const failures = [];

  for (const mode of SMOKE_MODES) {
    for (const viewport of SMOKE_VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        colorScheme: mode,
      });

      try {
        for (const route of SMOKE_ROUTES) {
          const label = `${route.path} [${mode}, ${viewport.width}px]`;
          const page = await context.newPage();
          const consoleErrors = [];
          const pageErrors = [];

          page.on("console", (msg) => {
            if (msg.type() === "error") {
              consoleErrors.push(msg.text());
            }
          });
          page.on("pageerror", (err) => {
            pageErrors.push(err.message || String(err));
          });

          try {
            const response = await page.goto(`${baseUrl}${route.path}`, {
              waitUntil: "domcontentloaded",
              timeout: 30000,
            });
            if (!response || response.status() >= 400) {
              failures.push(
                `${label}: HTTP status ${response ? response.status() : "no response"}`,
              );
              continue;
            }

            await page.waitForSelector("#main-content", { state: "visible", timeout: 15000 });
            await page.waitForFunction(
              (expectedMode) => document.documentElement.getAttribute("data-mode") === expectedMode,
              mode,
              { timeout: 10000 },
            );

            // Allow fonts/layout/MSW startup effects to settle briefly.
            await page.evaluate(() => document.fonts?.ready);
            await page.waitForTimeout(300);

            const inspection = await page.evaluate(
              ({ expectsSidebar }) => {
                const undefinedClasses = [];
                for (const el of document.querySelectorAll("[class]")) {
                  const raw = el.getAttribute("class") || "";
                  if (raw.split(/\s+/).includes("undefined")) {
                    undefinedClasses.push({
                      tag: el.tagName.toLowerCase(),
                      id: el.id || null,
                      className: raw,
                    });
                  }
                }

                const sidebar = document.getElementById("sidebar");
                const sidebarRect = sidebar ? sidebar.getBoundingClientRect() : null;
                const sidebarStyle = sidebar ? window.getComputedStyle(sidebar) : null;

                const header = document.querySelector("header");
                const headerRect = header ? header.getBoundingClientRect() : null;

                return {
                  dataMode: document.documentElement.getAttribute("data-mode"),
                  undefinedClasses,
                  sidebar: sidebar
                    ? {
                        position: sidebarStyle?.position ?? null,
                        width: sidebarRect?.width ?? 0,
                      }
                    : null,
                  expectsSidebar,
                  headerHeight: headerRect?.height ?? 0,
                  scrollWidth: document.documentElement.scrollWidth,
                  innerWidth: window.innerWidth,
                };
              },
              { expectsSidebar: viewport.width >= 1024 && route.expectsSidebarOnDesktop },
            );

            const shotName = `${slugForRoute(route.path)}__${mode}__${viewport.width}.png`;
            await page.screenshot({ path: path.join(screenshotDir, shotName) });

            if (inspection.undefinedClasses.length > 0) {
              const first = inspection.undefinedClasses[0];
              failures.push(
                `${label}: found ${inspection.undefinedClasses.length} element(s) with class "undefined" (first: <${first.tag}${first.id ? `#${first.id}` : ""} class="${first.className}">)`,
              );
            }

            if (inspection.expectsSidebar) {
              if (!inspection.sidebar) {
                failures.push(`${label}: #sidebar element not found`);
              } else {
                if (inspection.sidebar.position !== "fixed") {
                  failures.push(
                    `${label}: expected #sidebar position "fixed", got "${inspection.sidebar.position}"`,
                  );
                }
                if (inspection.sidebar.width <= 0) {
                  failures.push(
                    `${label}: expected #sidebar width > 0, got ${inspection.sidebar.width}`,
                  );
                }
              }
            }

            if (inspection.headerHeight <= 0) {
              failures.push(
                `${label}: expected topbar <header> height > 0, got ${inspection.headerHeight}`,
              );
            }

            if (viewport.width === 375 && inspection.scrollWidth > inspection.innerWidth) {
              failures.push(
                `${label}: horizontal overflow at 375px (scrollWidth=${inspection.scrollWidth} > innerWidth=${inspection.innerWidth})`,
              );
            }

            if (consoleErrors.length > 0) {
              failures.push(`${label}: console error(s): ${consoleErrors.join(" | ")}`);
            }
            if (pageErrors.length > 0) {
              failures.push(`${label}: uncaught page error(s): ${pageErrors.join(" | ")}`);
            }
          } finally {
            await page.close();
          }
        }
      } finally {
        await context.close();
      }
    }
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
          const collapsed = document.documentElement.getAttribute("data-sidebar-collapsed") === "true";
          const width = document.getElementById("sidebar")?.getBoundingClientRect().width ?? 0;
          return collapsed && width > 0 && width < prevWidth;
        },
        expandedWidth,
        { timeout: 5000 },
      );

      // Let the width transition settle before capturing the screenshot.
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
} = {}) {
  if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
    throw new Error("Missing .next production build. Run `pnpm build` before `pnpm test:smoke`.");
  }

  fs.mkdirSync(screenshotDir, { recursive: true });
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const stderrLines = [];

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
      ...(await checkRouteMatrix(browser, baseUrl, screenshotDir)),
      ...(await checkSidebarCollapse(browser, baseUrl, screenshotDir)),
    ];
    return { failures, screenshotDir };
  } finally {
    if (browser) await browser.close();
    await stopServer(server);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSmokeRender()
    .then(({ failures, screenshotDir }) => {
      const total = SMOKE_ROUTES.length * SMOKE_MODES.length * SMOKE_VIEWPORTS.length + 1;
      if (failures.length > 0) {
        console.error(failures.map((f) => `✗ ${f}`).join("\n"));
        console.error(`\nScreenshots saved to ${path.relative(ROOT, screenshotDir)}`);
        process.exit(1);
      }
      console.log(
        `✓ Smoke render passed across ${total} checks (${SMOKE_ROUTES.length} routes × 2 modes × 2 viewports + collapsed sidebar). Screenshots: ${path.relative(ROOT, screenshotDir)}`,
      );
    })
    .catch((err) => {
      console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    });
}
