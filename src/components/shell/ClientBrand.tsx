"use client";

import React, { useState } from "react";
import type { TenantBrandDto } from "@/contracts";
import styles from "./ClientBrand.module.css";

/** A client's logo; with none (or one that fails to load), its display name as text. */
export function ClientBrand({ brand }: { brand: TenantBrandDto }) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);

  if (brand.logoUrl && brand.logoUrl !== failedLogo) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={brand.logoUrl}
        alt={brand.displayName}
        className={styles.logo}
        onError={() => setFailedLogo(brand.logoUrl)}
      />
    );
  }

  return (
    <span className={styles.lockup}>
      {brand.iconUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={brand.iconUrl} alt="" className={styles.icon} />
      ) : null}
      <span className={styles.name}>{brand.displayName}</span>
    </span>
  );
}
