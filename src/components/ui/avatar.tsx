import React from "react";

export interface AvatarProps {
  name: string;
  src?: string;
  size?: "sm" | "md" | "lg";
  status?: "online" | "busy" | "away";
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({
  name,
  src,
  size = "md",
  status,
  className = "",
}: AvatarProps) {
  return (
    <span
      className={`qrew-ui-avatar qrew-ui-avatar--${size} ${className}`.trim()}
      title={name}
      aria-label={name}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} className="qrew-ui-avatar-img" />
      ) : (
        getInitials(name)
      )}
      {status ? (
        <span
          className={`qrew-ui-avatar-status qrew-ui-avatar-status--${status}`}
          aria-label={`Status: ${status}`}
        />
      ) : null}
    </span>
  );
}
