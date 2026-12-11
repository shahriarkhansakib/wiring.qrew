"use client";

import React, { useEffect, useRef, useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Button,
  Checkbox,
  Input,
  QrewIcon,
  Select,
  Switch,
  Textarea,
  type ButtonVariant,
} from "@/components/ui";
import { SectionHeading } from "./SectionHeading";
import styles from "./overview.module.css";

const BUTTON_VARIANTS: Array<{ variant: ButtonVariant; label: string }> = [
  { variant: "primary", label: "primary" },
  { variant: "secondary", label: "secondary" },
  { variant: "outline", label: "outline" },
  { variant: "ghost", label: "ghost" },
  { variant: "danger", label: "danger" },
  { variant: "danger-soft", label: "danger-soft" },
];

interface ButtonsAndFormsShowcaseProps {
  auditEnabled: boolean;
  onAuditChange: (next: boolean) => void;
}

export function ButtonsAndFormsShowcase({
  auditEnabled,
  onAuditChange,
}: ButtonsAndFormsShowcaseProps) {
  const { showToast } = useUiFeedback();
  const [isLoadingBtn, setIsLoadingBtn] = useState(false);
  const loadingTimerRef = useRef<number | null>(null);

  const [emailValue, setEmailValue] = useState("ops@acme-logistics.io");
  const [searchValue, setSearchValue] = useState("");
  const [roleValue, setRoleValue] = useState("tenant-admin");
  const [notesValue, setNotesValue] = useState("Restricted to APAC regional offices.");
  const [mfaRequired, setMfaRequired] = useState(true);

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
      }
    };
  }, []);

  const triggerLoadingButton = () => {
    if (loadingTimerRef.current !== null) {
      window.clearTimeout(loadingTimerRef.current);
    }
    setIsLoadingBtn(true);
    loadingTimerRef.current = window.setTimeout(() => {
      setIsLoadingBtn(false);
      showToast("Operation completed", "success", 2200);
    }, 1200);
  };

  return (
    <>
      {/* Buttons */}
      <section id="buttons" className={styles.section} aria-labelledby="buttons-heading">
        <SectionHeading
          id="buttons-heading"
          title="Button"
          info="Six semantic variants across rest, disabled, small, icon-only, and async loading states."
        />

        <div className={styles.railStack}>
          {BUTTON_VARIANTS.map(({ variant, label }) => (
            <div key={variant} className={styles.railRow}>
              <span className={styles.railLabel}>{label}</span>
              <div className={styles.inlineRow}>
                <Button variant={variant}>Default</Button>
                <Button variant={variant} disabled>
                  Disabled
                </Button>
                <Button variant={variant} loading>
                  Loading
                </Button>
              </div>
            </div>
          ))}

          <div className={styles.railRow}>
            <span className={styles.railLabel}>sizes &amp; async</span>
            <div className={styles.inlineRow}>
              <Button size="sm" variant="secondary">
                Small
              </Button>
              <Button size="md" variant="secondary">
                Medium
              </Button>
              <Button size="lg" variant="secondary">
                Large
              </Button>
              <Button variant="secondary" iconOnly aria-label="Inspect table" title="Inspect table">
                <QrewIcon name="table" size={15} />
              </Button>
              <Button variant="primary" loading={isLoadingBtn} onClick={triggerLoadingButton}>
                {isLoadingBtn ? "Saving…" : "Run Async"}
              </Button>
              <Button variant="primary" leftIcon={<QrewIcon name="plus" size={14} />}>
                New Tenant
              </Button>
              <Button variant="outline" rightIcon={<QrewIcon name="arrowRight" size={14} />}>
                Continue
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Form Controls */}
      <section id="inputs" className={styles.section} aria-labelledby="forms-heading">
        <SectionHeading
          id="forms-heading"
          title="Input, Select & Controls"
          info="Accessible label pairing, hint and validation error messaging, disabled fields, checkboxes, and switches."
        />

        <div className={styles.formGrid}>
          <Input
            label="Workspace Owner Email"
            required
            value={emailValue}
            onChange={(e) => setEmailValue(e.target.value)}
            hint="Receives tenant provisioning alerts."
          />
          <Input
            label="Filter Records"
            placeholder="Search by tenant or slug..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            leftIcon={<QrewIcon name="search" size={14} />}
          />
          <Input
            label="Domain Slug"
            defaultValue="invalid slug!"
            error="Use lowercase letters, numbers, and hyphens only."
          />
          <Input
            label="Provisioned Tenant ID"
            value="tnt_01J9M4A2K9"
            disabled
            hint="Immutable identifier."
          />
          <Select
            label="Default Role Assignment"
            value={roleValue}
            onChange={(e) => setRoleValue(e.target.value)}
            options={[
              { value: "tenant-admin", label: "Tenant Admin" },
              { value: "office-manager", label: "Office Manager" },
              { value: "member", label: "Member (Standard)" },
            ]}
          />
          <Textarea
            label="Policy Note"
            value={notesValue}
            onChange={(e) => setNotesValue(e.target.value)}
            rows={2}
          />
        </div>

        <div className={styles.togglesRow}>
          <Checkbox
            label="Enforce Hardware MFA"
            description="Require WebAuthn or TOTP for all admin routes."
            checked={mfaRequired}
            onChange={(e) => setMfaRequired(e.target.checked)}
          />
          <Switch
            label="Real-time Audit Stream"
            description="Record permission mutations into PostgreSQL audit log."
            checked={auditEnabled}
            onCheckedChange={onAuditChange}
          />
          <Checkbox
            label="Locked Policy"
            description="Disabled checked state."
            checked
            disabled
            onChange={() => {}}
          />
          <Switch
            label="Read-only Flag"
            description="Disabled switch state."
            checked={false}
            onCheckedChange={() => {}}
            disabled
          />
        </div>
      </section>
    </>
  );
}
