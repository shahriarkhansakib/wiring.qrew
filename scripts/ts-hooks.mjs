import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

let tsHooksRegistered = false;

/** Register Node 22 module hooks so extensionless relative TS imports resolve cleanly. */
export function registerTsHooks() {
  if (tsHooksRegistered) return;
  tsHooksRegistered = true;
  registerHooks({
    resolve(specifier, context, next) {
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        context.parentURL?.startsWith("file:")
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const base = path.resolve(parentDir, specifier);
        if (specifier.endsWith(".ts") && fs.existsSync(base)) {
          return { url: pathToFileURL(base).href, format: "module-typescript", shortCircuit: true };
        }
        if (!path.extname(specifier)) {
          if (fs.existsSync(`${base}.ts`)) {
            return {
              url: pathToFileURL(`${base}.ts`).href,
              format: "module-typescript",
              shortCircuit: true,
            };
          }
          const indexTs = path.join(base, "index.ts");
          if (fs.existsSync(indexTs)) {
            return {
              url: pathToFileURL(indexTs).href,
              format: "module-typescript",
              shortCircuit: true,
            };
          }
        }
      } else if (specifier.startsWith("file:") && specifier.endsWith(".ts")) {
        return { url: specifier, format: "module-typescript", shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
}
