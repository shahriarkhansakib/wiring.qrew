"use client";

import React from "react";
import { Button, QrewIcon } from "@/components/ui";
import styles from "./TopbarUserMenu.module.css";

export interface TopbarUserInfo {
  name: string;
  email: string;
  role: string;
  avatar?: string;
  avatarBg?: string;
  photo?: string;
}

interface TopbarUserMenuProps {
  menuRef: React.RefObject<HTMLDivElement | null>;
  open: boolean;
  user: TopbarUserInfo;
  onToggle: () => void;
  /** Absent on a client address: the profile page belongs to the Qrew account. */
  onOpenProfile?: () => void;
  onLogout: () => void;
}

export function TopbarUserMenu({
  menuRef,
  open,
  user,
  onToggle,
  onOpenProfile,
  onLogout,
}: TopbarUserMenuProps) {
  return (
    <div className={styles.userProfileMenu} ref={menuRef}>
      <Button
        variant="ghost"
        size="sm"
        className={`${styles.userProfileTrigger}${open ? ` ${styles.active}` : ""}`}
        id="user-profile-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={onToggle}
      >
        <div
          className={`${styles.userAvatar}${user.photo ? ` ${styles.userAvatarPhoto}` : ""}`}
          id="topbar-user-avatar"
          style={{ "--local-user-avatar-bg": !user.photo ? user.avatarBg : undefined }}
        >
          {user.photo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={user.photo} alt={user.name} className={styles.userAvatarImg} />
          ) : (
            user.avatar || user.name.charAt(0).toUpperCase()
          )}
        </div>
        <div className={styles.userMeta}>
          <span className={styles.userName} id="topbar-user-name">
            {user.name}
          </span>
          <span className={styles.userRoleTag} id="topbar-user-role">
            {user.role}
          </span>
        </div>
        <QrewIcon name="chevronDown" />
      </Button>

      <div
        className={`${styles.dropdownMenu}${open ? ` ${styles.show}` : ""}`}
        id="user-dropdown-menu"
      >
        <div
          className={`${styles.dropdownHeader} ${styles.dropdownHeaderClickable}`}
          id="dropdown-header-btn"
          title={onOpenProfile ? "Click to edit profile" : undefined}
          onClick={onOpenProfile}
        >
          <div className={styles.dropdownUserTitle} id="dropdown-user-title">
            {user.name}
          </div>
          <div className={styles.dropdownUserEmail} id="dropdown-user-email">
            {user.email}
          </div>
          <div className={styles.dropdownUserRole} id="dropdown-user-role">
            {user.role}
          </div>
        </div>

        {onOpenProfile ? (
          <Button
            variant="ghost"
            size="sm"
            className={styles.dropdownItem}
            id="action-my-profile"
            onClick={onOpenProfile}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            My Profile
          </Button>
        ) : null}

        <Button
          variant="ghost"
          size="sm"
          className={`${styles.dropdownItem} ${styles.danger}`}
          id="action-logout"
          onClick={onLogout}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" x2="9" y1="12" y2="12" />
          </svg>
          Logout
        </Button>
      </div>
    </div>
  );
}
