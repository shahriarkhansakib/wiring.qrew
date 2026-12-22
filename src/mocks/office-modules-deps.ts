import { OFFICE_MODULE_DEPENDENCIES, type OfficeModuleKey } from "@/contracts";

export type ModuleStateMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 409;
      code: | "MODULE_DEPENDENCY_MISSING"
        | "MODULE_HAS_DEPENDENTS"
        | "MODULE_NOT_GRANTED_TO_TENANT"
        | "MODULE_NOT_GRANTED_TO_OFFICE";
      message: string;
      details: Array<{ field: string; message: string }>;
    };

export function validateModuleDependencySet(
  nextSet: ReadonlySet<OfficeModuleKey>,
  prevSet: ReadonlySet<OfficeModuleKey>,
  levelLabel: string
): ModuleStateMutationResult<void> {
  // Check newly added or retained modules for missing dependencies.
  for (const mod of nextSet) {
    const missing = OFFICE_MODULE_DEPENDENCIES[mod].filter((dep) => !nextSet.has(dep));
    if (missing.length > 0) {
      const removedDep = missing.find((dep) => prevSet.has(dep));
      if (removedDep) {
        const dependents = [...nextSet].filter((candidate) =>
          OFFICE_MODULE_DEPENDENCIES[candidate].includes(removedDep)
        );
        return {
          ok: false,
          status: 409,
          code: "MODULE_HAS_DEPENDENTS",
          message: `Cannot remove "${removedDep}" at ${levelLabel} while dependent modules are present: ${dependents.join(", ")}`,
          details: dependents.map((dep) => ({ field: "dependents", message: dep })),
        };
      }
      return {
        ok: false,
        status: 409,
        code: "MODULE_DEPENDENCY_MISSING",
        message: `Cannot enable "${mod}" at ${levelLabel} without required modules: ${missing.join(", ")}`,
        details: missing.map((dep) => ({ field: "missingDependencies", message: dep })),
      };
    }
  }
  return { ok: true, data: undefined };
}
