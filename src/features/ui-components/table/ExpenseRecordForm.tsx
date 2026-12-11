"use client";

import React, { useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import type { ExpenseRecord } from "@/lib/types";
import { getTodayFormattedDate, normalizeExpenseAmount } from "./grouping";
import styles from "./TableModals.module.css";

interface ExpenseRecordFormProps {
  item: ExpenseRecord | null;
  defaultRecordId: string;
  submitLabel: string;
  onSave: (payload: Omit<ExpenseRecord, "id" | "archived">) => void;
  onCancel: () => void;
}

const CATEGORY_OPTIONS = [
  { value: "Office", label: "Office" },
  { value: "MMD", label: "MMD" },
  { value: "Levy Fund", label: "Levy Fund" },
];

/** Add/Edit expense record modal form built on Qrew UI primitives. */
export function ExpenseRecordForm({
  item,
  defaultRecordId,
  submitLabel,
  onSave,
  onCancel,
}: ExpenseRecordFormProps) {
  const [recordId, setRecordId] = useState(item ? item.recordId : defaultRecordId);
  const [spentBy, setSpentBy] = useState(item ? item.spentBy : "");
  const [category, setCategory] = useState(item ? item.category : "Office");
  const [amount, setAmount] = useState(item ? item.amount : "");
  const [date, setDate] = useState(item ? item.date : getTodayFormattedDate());
  const [file, setFile] = useState(item ? item.file : "");
  const [description, setDescription] = useState(item ? item.description : "");

  return (
    <form
      id="expense-record-form"
      className={styles.recordForm}
      onSubmit={(e) => {
        e.preventDefault();
        const normalized = normalizeExpenseAmount(
          amount,
          item ? item.amount : "$0.00",
          item ? item.numericAmount : 0,
        );
        onSave({
          recordId: recordId.trim() || defaultRecordId,
          spentBy: spentBy.trim() || item?.spentBy || "-",
          category,
          amount: normalized.amount,
          numericAmount: normalized.numericAmount,
          date: date.trim() || item?.date || getTodayFormattedDate(),
          file: file.trim() || item?.file || "-",
          description: description.trim() || "-",
        });
      }}
    >
      <div className={styles.formRow2Col}>
        <Input
          id="edit-record-id"
          label="File ID"
          placeholder="e.g. REC-011"
          value={recordId}
          onChange={(e) => setRecordId(e.target.value)}
          required
        />
        <Input
          id="edit-spent-by"
          label="Spent By"
          placeholder="e.g. Sakib"
          value={spentBy}
          onChange={(e) => setSpentBy(e.target.value)}
          required
        />
      </div>
      <div className={styles.formRow2Col}>
        <Select
          id="edit-category"
          label="Category"
          options={CATEGORY_OPTIONS}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          required
        />
        <Input
          id="edit-amount"
          label="Amount"
          placeholder="e.g. $250.00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </div>
      <div className={styles.formRow2Col}>
        <Input
          id="edit-date"
          label="Date"
          placeholder="e.g. Dec 05, 2026"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
        <Input
          id="edit-file"
          label="File / Project"
          placeholder="e.g. Schumi 2"
          value={file}
          onChange={(e) => setFile(e.target.value)}
          required
        />
      </div>
      <Input
        id="edit-desc"
        label="Description / Notes"
        placeholder="Optional description or notes"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className={styles.modalFooterFlush}>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" id="btn-save-expense">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
