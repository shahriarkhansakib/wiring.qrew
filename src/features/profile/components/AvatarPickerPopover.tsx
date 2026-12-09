"use client";

import React, { useEffect, useRef, useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, Input, QrewIcon, Separator } from "@/components/ui";
import { AVATAR_SWATCHES, isSwatchSelected } from "../profile-helpers";
import styles from "../ProfileView.module.css";

export function AvatarPickerPopover({
  name,
  fallbackAvatar,
  avatarBg,
  avatarPhoto,
  onChangeBg,
  onChangePhoto,
}: {
  name: string;
  fallbackAvatar: string;
  avatarBg: string;
  avatarPhoto: string;
  onChangeBg: (color: string) => void;
  onChangePhoto: (photoDataUrl: string) => void;
}) {
  const { showToast } = useUiFeedback();
  const [popoverOpen, setPopoverOpen] = useState(false);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const uploadContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file (PNG, JPEG, WebP).", "danger");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === "string") {
        onChangePhoto(event.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      ref={wrapperRef}
      className={`${styles.avatarHoverWrapper}${popoverOpen ? ` ${styles.avatarHoverWrapperOpen}` : ""}`}
      id="avatar-hover-wrapper"
    >
      <Button
        variant="ghost"
        className={styles.avatarLargeTrigger}
        id="profile-avatar-preview"
        style={{ "--local-avatar-bg": avatarBg }}
        title="Click or hover to change avatar"
        aria-label="Change avatar options"
        aria-expanded={popoverOpen}
        onClick={(e) => {
          e.stopPropagation();
          setPopoverOpen((prev) => !prev);
        }}
      >
        {avatarPhoto ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={avatarPhoto}
            alt={name}
            className={styles.avatarLargeImg}
            id="profile-avatar-img"
          />
        ) : (
          <span id="profile-avatar-initial">
            {fallbackAvatar || name.charAt(0).toUpperCase()}
          </span>
        )}

        <div className={styles.avatarHoverOverlay} aria-hidden="true">
          <QrewIcon name="camera" size={18} />
          <span className={styles.avatarHoverText}>Change</span>
        </div>
      </Button>

      <div className={styles.avatarPopover} id="avatar-options-popover">
        <div className={styles.avatarPopoverHeader}>
          <span className={styles.avatarPopoverTitle}>Avatar Options</span>
        </div>

        <div className={styles.avatarPopoverSection}>
          <div className={styles.avatarPopoverLabel}>Picture</div>
          <div className={styles.avatarPopoverActions} ref={uploadContainerRef}>
            <Button
              variant="secondary"
              size="sm"
              id="btn-upload-photo"
              onClick={(e) => {
                e.stopPropagation();
                uploadContainerRef.current
                  ?.querySelector<HTMLInputElement>('input[type="file"]')
                  ?.click();
              }}
            >
              <QrewIcon name="camera" size={13} />
              <span>Upload Picture</span>
            </Button>
            {avatarPhoto ? (
              <Button
                variant="danger-soft"
                size="sm"
                id="btn-remove-photo"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangePhoto("");
                  const fileEl = uploadContainerRef.current?.querySelector<HTMLInputElement>(
                    'input[type="file"]',
                  );
                  if (fileEl) fileEl.value = "";
                }}
              >
                <QrewIcon name="trash" size={13} />
                <span>Remove</span>
              </Button>
            ) : null}
            <Input
              type="file"
              id="avatar-file-input"
              aria-label="Upload avatar image"
              accept="image/png, image/jpeg, image/webp"
              containerClassName={styles.hiddenInput}
              onChange={handlePhotoChange}
            />
          </div>
        </div>

        <Separator className={styles.avatarPopoverDivider} />

        <div className={styles.avatarPopoverSection}>
          <div className={styles.avatarPopoverLabel}>Avatar Color</div>
          <div className={styles.swatchList}>
            {AVATAR_SWATCHES.map((sw) => {
              const isActive = isSwatchSelected(avatarBg, sw);
              return (
                <Button
                  key={sw.id}
                  variant="ghost"
                  size="sm"
                  className={`${styles.swatchBtn}${isActive ? ` ${styles.swatchBtnActive}` : ""}`}
                  style={{ "--local-swatch-bg": sw.color }}
                  title={sw.title}
                  aria-label={sw.title}
                  aria-pressed={isActive}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeBg(sw.color);
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
