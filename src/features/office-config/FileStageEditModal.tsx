"use client";

import React from "react";
import { Alert, Button, Input, Modal, Select, Stack } from "@/components/ui";
import type { FileStageDto } from "@/contracts";
import { FILE_STAGE_COLOR_OPTIONS } from "@/lib/file-stage-colors";

interface FileStageEditModalProps {
  readonly stage: FileStageDto | null;
  readonly name: string;
  readonly color: string;
  readonly error: string | null;
  readonly isPending: boolean;
  readonly onChangeName: (value: string) => void;
  readonly onChangeColor: (value: string) => void;
  readonly onClose: () => void;
  readonly onSubmit: (e: React.FormEvent) => void;
}

export function FileStageEditModal({
  stage,
  name,
  color,
  error,
  isPending,
  onChangeName,
  onChangeColor,
  onClose,
  onSubmit,
}: FileStageEditModalProps) {
  return (
    <Modal open={Boolean(stage)} onClose={onClose} title={`Edit Stage · ${stage?.name ?? ""}`} size="sm">
      <form onSubmit={onSubmit}>
        <Stack direction="vertical" gap="4">
          {error ? <Alert variant="danger" title={error} /> : null}
          <Input
            label="Stage Name"
            required
            value={name}
            onChange={(e) => onChangeName(e.target.value)}
            disabled={isPending}
          />
          <Select
            label="Color"
            value={color}
            onChange={(e) => onChangeColor(e.target.value)}
            options={FILE_STAGE_COLOR_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
            disabled={isPending}
          />
          <Stack direction="horizontal" gap="2" justify="end">
            <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isPending}>
              Save
            </Button>
          </Stack>
        </Stack>
      </form>
    </Modal>
  );
}
