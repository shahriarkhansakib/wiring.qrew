"use client";

import React from "react";
import { Button, Input, Select } from "@/components/ui";
import { FILE_STAGE_COLOR_OPTIONS } from "@/lib/file-stage-colors";
import styles from "./FileWorkflowConfigSection.module.css";

interface FileStageAddFormProps {
  readonly name: string;
  readonly stageKey: string;
  readonly color: string;
  readonly fieldErrors: Readonly<Record<string, string>>;
  readonly isPending: boolean;
  readonly onChangeName: (value: string) => void;
  readonly onChangeKey: (value: string) => void;
  readonly onChangeColor: (value: string) => void;
  readonly onSubmit: (e: React.FormEvent) => void;
}

export function FileStageAddForm({
  name,
  stageKey,
  color,
  fieldErrors,
  isPending,
  onChangeName,
  onChangeKey,
  onChangeColor,
  onSubmit,
}: FileStageAddFormProps) {
  return (
    <form onSubmit={onSubmit} className={styles.addStageForm}>
      <Input
        label="Stage Name"
        value={name}
        onChange={(e) => onChangeName(e.target.value)}
        error={fieldErrors.name}
        placeholder="e.g. Customs Review"
        disabled={isPending}
      />
      <Input
        label="Stage Key"
        value={stageKey}
        onChange={(e) => onChangeKey(e.target.value)}
        error={fieldErrors.key}
        placeholder="customs_review"
        disabled={isPending}
      />
      <Select
        label="Color"
        value={color}
        onChange={(e) => onChangeColor(e.target.value)}
        options={FILE_STAGE_COLOR_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
        disabled={isPending}
      />
      <Button type="submit" variant="primary" loading={isPending}>
        Add Stage
      </Button>
    </form>
  );
}
