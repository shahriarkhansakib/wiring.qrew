"use client";

import React, { useId } from "react";

export interface TooltipProps {
  content: string;
  placement?: "top" | "bottom";
  children: React.ReactElement<{ "aria-describedby"?: string }>;
  className?: string;
}

export function Tooltip({
  content,
  placement = "top",
  children,
  className = "",
}: TooltipProps) {
  const tooltipId = useId();
  const childWithAria = React.cloneElement(children, {
    "aria-describedby": tooltipId,
  });

  return (
    <span className={`qrew-ui-tooltip-wrap ${className}`.trim()}>
      {childWithAria}
      <span id={tooltipId} role="tooltip" className={`qrew-ui-tooltip qrew-ui-tooltip--${placement}`}>
        {content}
      </span>
    </span>
  );
}
