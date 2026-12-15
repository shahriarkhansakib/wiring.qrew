"use client";

import React, { useState } from "react";
import { useCreateMemberTask } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Modal, Select, Stack } from "@/components/ui";
import {
  MEMBER_TASK_FORM_CATEGORIES,
  MEMBER_TASK_LIMITS,
  MEMBER_TASK_PRIORITIES,
  type MemberTaskCategory,
  type MemberTaskPriority,
} from "@/contracts";
import { extractMemberTaskFormErrors, type MemberTaskFormFieldErrors } from "./lib/member-helpers";
import styles from "./Member.module.css";
import { useTerms } from "@/lib/terms";

const FORM_ID = "create-my-task-form";

const CATEGORY_OPTIONS = MEMBER_TASK_FORM_CATEGORIES.map((value) => ({ value, label: value }));
const PRIORITY_OPTIONS = MEMBER_TASK_PRIORITIES.map((value) => ({ value, label: value }));

interface CreateMemberTaskModalProps {
  open: boolean;
  userId: string;
  deptId: string;
  onClose: () => void;
  onMissingContext: () => void;
}

/** API-backed modal dialog to add a daily checklist duty for the Member workspace. */
export function CreateMemberTaskModal({
  open,
  userId,
  deptId,
  onClose,
  onMissingContext,
}: CreateMemberTaskModalProps) {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const createMutation = useCreateMemberTask(userId);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<MemberTaskCategory>("Operations");
  const [priority, setPriority] = useState<MemberTaskPriority>("Normal");
  const [dueTime, setDueTime] = useState("Today, 04:30 PM");
  const [localFieldErrors, setLocalFieldErrors] = useState<MemberTaskFormFieldErrors>({});

  const serverErrors = extractMemberTaskFormErrors(createMutation.error);
  const fieldErrors: MemberTaskFormFieldErrors = {
    title: localFieldErrors.title ?? serverErrors.fieldErrors.title,
    category: localFieldErrors.category ?? serverErrors.fieldErrors.category,
    priority: localFieldErrors.priority ?? serverErrors.fieldErrors.priority,
    dueTime: localFieldErrors.dueTime ?? serverErrors.fieldErrors.dueTime,
  };

  const resetErrors = () => {
    if (Object.keys(localFieldErrors).length > 0) setLocalFieldErrors({});
    if (createMutation.error) createMutation.reset();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDueTime = dueTime.trim();

    const nextLocal: MemberTaskFormFieldErrors = {};
    if (!cleanTitle) {
      nextLocal.title = "Duty description is required.";
    } else if (cleanTitle.length > MEMBER_TASK_LIMITS.titleMax) {
      nextLocal.title = `Duty description must be ${MEMBER_TASK_LIMITS.titleMax} characters or fewer`;
    }
    if (!cleanDueTime) {
      nextLocal.dueTime = "Due time is required.";
    } else if (cleanDueTime.length > MEMBER_TASK_LIMITS.dueTimeMax) {
      nextLocal.dueTime = `Due time must be ${MEMBER_TASK_LIMITS.dueTimeMax} characters or fewer`;
    }

    if (Object.keys(nextLocal).length > 0) {
      setLocalFieldErrors(nextLocal);
      return;
    }

    setLocalFieldErrors({});
    try {
      await createMutation.mutateAsync({
        deptId,
        title: cleanTitle,
        category,
        priority,
        dueTime: cleanDueTime,
      });
      showToast("Duty added to your checklist.", "success");
      onClose();
    } catch (err) {
      const parsed = extractMemberTaskFormErrors(err);
      if (parsed.isNotFound) {
        showToast(parsed.formError ?? `${terms.Member} or department no longer exists.`, "danger");
        onMissingContext();
        onClose();
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Duty to My Daily Checklist"
      closeDisabled={createMutation.isPending}
      footer={
        <div className={styles.footerActions}>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={createMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={FORM_ID}
            variant="primary"
            loading={createMutation.isPending}
          >
            Add Duty
          </Button>
        </div>
      }
    >
      <form id={FORM_ID} onSubmit={handleSubmit} noValidate>
        <Stack gap="3">
          {serverErrors.formError ? (
            <Alert
              variant="danger"
              title="Could not add duty"
              description={serverErrors.formError}
            />
          ) : null}

          <Input
            id="my-task-title"
            label="Duty Description"
            placeholder="e.g. Conduct daily dock equipment audit"
            value={title}
            error={fieldErrors.title}
            disabled={createMutation.isPending}
            onChange={(e) => {
              setTitle(e.target.value);
              resetErrors();
            }}
            required
          />

          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Select
              id="my-task-category"
              label="Category"
              value={category}
              error={fieldErrors.category}
              disabled={createMutation.isPending}
              options={CATEGORY_OPTIONS}
              onChange={(e) => {
                setCategory(e.target.value as MemberTaskCategory);
                resetErrors();
              }}
            />

            <Select
              id="my-task-priority"
              label="Priority"
              value={priority}
              error={fieldErrors.priority}
              disabled={createMutation.isPending}
              options={PRIORITY_OPTIONS}
              onChange={(e) => {
                setPriority(e.target.value as MemberTaskPriority);
                resetErrors();
              }}
            />
          </Grid>

          <Input
            id="my-task-due"
            label="Due Time"
            value={dueTime}
            error={fieldErrors.dueTime}
            disabled={createMutation.isPending}
            onChange={(e) => {
              setDueTime(e.target.value);
              resetErrors();
            }}
            required
          />
        </Stack>
      </form>
    </Modal>
  );
}
