"use client";

import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui";

interface QrewFlowTutorialModalProps {
  open: boolean;
  onClose: () => void;
}

export function QrewFlowTutorialModal({ open, onClose }: QrewFlowTutorialModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1250] grid place-items-center bg-slate-950/30 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workflow-help-title"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 text-slate-700 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <HelpCircle size={18} />
          </span>
          <div>
            <h2 id="workflow-help-title" className="text-[15px] font-bold text-slate-900">
              Workflow editor guide
            </h2>
            <p className="mt-1 text-[11px] text-slate-500">
              A quick guide to building and validating a workflow.
            </p>
          </div>
        </div>
        <ol className="mt-5 space-y-3 text-[11px] leading-5">
          <li>
            <strong>1. Add and manage states.</strong> Use <b>Add state</b> to place a state at
            the center of the canvas. Right-click a state to rename it, change its type, or delete
            it.
          </li>
          <li>
            <strong>2. Connect states.</strong> Drag from a source handle to a target handle, or
            click a source handle then a target handle. Hover a transition to delete it or insert a
            state between its endpoints.
          </li>
          <li>
            <strong>3. Manage transitions.</strong> Select a transition and press{" "}
            <kbd className="rounded border border-slate-200 px-1">Delete</kbd> or{" "}
            <kbd className="rounded border border-slate-200 px-1">Backspace</kbd> to remove it.
          </li>
          <li>
            <strong>4. Validate and publish.</strong> Choose <b>Validate</b> to find disconnected
            states or missing initial/final states. Resolve warnings before publishing.
          </li>
          <li>
            <strong>5. Undo and redo.</strong> Use the toolbar buttons,{" "}
            <kbd className="rounded border border-slate-200 px-1">Ctrl+Z</kbd>, or{" "}
            <kbd className="rounded border border-slate-200 px-1">Ctrl+Shift+Z</kbd>.
          </li>
        </ol>
        <div className="mt-6 flex justify-end">
          <Button
            variant="primary"
            size="sm"
            type="button"
            onClick={onClose}
            className="text-[10px] font-semibold"
          >
            Got it
          </Button>
        </div>
      </section>
    </div>
  );
}
