import React from "react";

export interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  variant?: "text" | "rect" | "circle";
  className?: string;
}

export function Skeleton({
  width,
  height,
  variant = "text",
  className = "",
}: SkeletonProps) {
  const style: React.CSSProperties = {
    width: width ?? (variant === "circle" ? 36 : "100%"),
    height: height ?? (variant === "circle" ? 36 : variant === "rect" ? 64 : 13),
  };

  return (
    <span
      aria-hidden="true"
      className={`qrew-ui-skeleton qrew-ui-skeleton--${variant} ${className}`.trim()}
      style={style}
    />
  );
}
