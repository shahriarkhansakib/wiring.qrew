import type { IconName } from "@/lib/types";
import { renderCoreIcon } from "./icon-paths-core";
import { renderDomainIcon } from "./icon-paths-domain";

export type { IconName };

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  "aria-hidden"?: boolean;
}

export function QrewIcon({ name, size, className, "aria-hidden": ariaHidden = true }: IconProps) {
  return (
    renderCoreIcon(name, size, className, ariaHidden) ??
    renderDomainIcon(name, size, className, ariaHidden)
  );
}
