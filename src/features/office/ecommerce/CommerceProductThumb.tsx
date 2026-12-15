import React from "react";
import { QrewIcon } from "@/components/ui";
import styles from "./ecommerce.module.css";

/** The first product image as a small square, or a placeholder when there is none. */
export function CommerceProductThumb({ url }: { readonly url: string | null }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img className={styles.thumb} src={url} alt="" loading="lazy" decoding="async" />
    );
  }
  return (
    <span className={styles.thumbPlaceholder} aria-hidden="true">
      <QrewIcon name="camera" size={16} />
    </span>
  );
}
