"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useArchiveExpenseCategory,
  useCreateExpenseCategory,
  useExpenseCategories,
  useUpdateExpenseCategory,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  DataTable,
  Input,
  Modal,
  Stack,
  type DataTableColumn,
} from "@/components/ui";
import type { ExpenseCategoryDto } from "@/contracts";
import { useTerms } from "@/lib/terms";

function extractCategoryErrors(err: unknown): {
  fieldErrors: Record<string, string>;
  formError: string | null;
} {
  if (!err) return { fieldErrors: {}, formError: null };
  if (isApiError(err)) {
    const fieldErrors: Record<string, string> = {};
    for (const detail of err.details ?? []) {
      if (detail.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    }
    const formError =
      Object.keys(fieldErrors).length === 0 || err.status !== 422 ? err.message : null;
    return { fieldErrors, formError };
  }
  return {
    fieldErrors: {},
    formError: err instanceof Error ? err.message : "Something went wrong",
  };
}

export function ExpenseCategoriesSection({
  tenantId,
  officeId,
}: {
  tenantId: string;
  officeId: string;
}) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const scope = useMemo(() => ({ type: "office" as const, tenantId, officeId }), [tenantId, officeId]);

  const canRead = useCan("office.expense_category.read", scope).allowed;
  const canManage = useCan("office.expense_category.manage", scope).allowed;

  const categoriesQuery = useExpenseCategories(tenantId, officeId, { enabled: canRead });
  const createMutation = useCreateExpenseCategory(tenantId, officeId);
  const updateMutation = useUpdateExpenseCategory(tenantId, officeId);
  const archiveMutation = useArchiveExpenseCategory(tenantId, officeId);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editTarget, setEditTarget] = useState<ExpenseCategoryDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ExpenseCategoryDto | null>(null);

  const [name, setName] = useState("");
  const [token, setToken] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  if (!canRead) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Expense Categories</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert
            variant="danger"
            title="Access restricted"
            description={`You do not have permission to view expense categories for this ${t.office}.`}
          />
        </CardContent>
      </Card>
    );
  }

  const openCreate = () => {
    setEditTarget(null);
    setName("");
    setToken("");
    setActionError(null);
    setModalMode("create");
  };

  const openEdit = (cat: ExpenseCategoryDto) => {
    setEditTarget(cat);
    setName(cat.name);
    setToken(cat.token);
    setActionError(null);
    setModalMode("edit");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const trimmedName = name.trim();
    const normalizedToken = token.trim().toUpperCase();

    try {
      if (modalMode === "create") {
        await createMutation.mutateAsync({ name: trimmedName, token: normalizedToken });
        showToast(`Created category ${trimmedName}`, "success");
      } else if (modalMode === "edit" && editTarget) {
        await updateMutation.mutateAsync({
          categoryId: editTarget.id,
          body: { name: trimmedName, token: normalizedToken },
        });
        showToast(`Updated category ${trimmedName}`, "success");
      }
      setModalMode(null);
      setEditTarget(null);
    } catch {
      // surfaced via mutation error
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setActionError(null);
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      showToast(`Archived category ${archiveTarget.name}`, "success");
      setArchiveTarget(null);
    } catch (err) {
      setActionError(extractCategoryErrors(err).formError ?? "Unable to archive category.");
      setArchiveTarget(null);
    }
  };

  const activeError = extractCategoryErrors(
    modalMode === "create" ? createMutation.error : updateMutation.error
  );

  const columns: DataTableColumn<ExpenseCategoryDto>[] = [
    {
      key: "name",
      header: "Category",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.name,
      sortValue: (row) => row.name,
      render: (row, ctx) => ctx.highlight(row.name),
    },
    {
      key: "token",
      header: "Formula Token",
      sortable: true,
      filterable: true,
      filterValue: (row) => `EXP_${row.token}`,
      sortValue: (row) => row.token,
      render: (row, ctx) => <Badge variant="mono">{ctx.highlight(`EXP_${row.token}`)}</Badge>,
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.status,
      sortValue: (row) => row.status,
      render: (row) => (
        <Badge variant={row.status === "active" ? "success" : "neutral"}>{row.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) =>
        canManage ? (
          <Stack direction="horizontal" gap="2" justify="end">
            <Button size="sm" variant="secondary" onClick={() => openEdit(row)}>
              Edit
            </Button>
            {row.status === "active" ? (
              <Button size="sm" variant="danger-soft" onClick={() => setArchiveTarget(row)}>
                Archive
              </Button>
            ) : null}
          </Stack>
        ) : null,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <Stack direction="horizontal" justify="between" align="start" gap="3">
          <Stack gap="1">
            <CardTitle>Expense Categories</CardTitle>
            <CardDescription>
              Categories group expenses and expose EXP_&lt;TOKEN&gt; variables to invoice formulas.
            </CardDescription>
          </Stack>
          {canManage ? (
            <Button size="sm" variant="primary" onClick={openCreate}>
              Add Category
            </Button>
          ) : null}
        </Stack>
      </CardHeader>
      <CardContent>
        <Stack gap="4">
          {actionError ? (
            <Alert variant="danger" title="Action failed" description={actionError} />
          ) : null}
          {categoriesQuery.isError ? (
            <Alert
              variant="danger"
              title="Failed to load expense categories"
              description={
                isApiError(categoriesQuery.error)
                  ? categoriesQuery.error.message
                  : "Unable to load expense categories."
              }
              action={
                <Button size="sm" variant="secondary" onClick={() => void categoriesQuery.refetch()}>
                  Retry
                </Button>
              }
            />
          ) : (
            <DataTable
              ariaLabel="Expense categories"
              enableToolbar
              searchPlaceholder="Search categories..."
              columns={columns}
              rows={categoriesQuery.data?.items ?? []}
              rowKey={(row) => row.id}
              isLoading={categoriesQuery.isPending}
              emptyTitle="No expense categories"
              emptyDescription="Add a category to enable recording expenses and EXP_<TOKEN> invoice formulas."
            />
          )}
        </Stack>
      </CardContent>

      {canManage ? (
        <>
          <Modal
            open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={modalMode === "edit" ? `Edit ${editTarget?.name ?? "Category"}` : "Add Expense Category"}
        footer={
          <Stack direction="horizontal" gap="2" justify="end">
            <Button variant="secondary" onClick={() => setModalMode(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="expense-category-form"
              variant="primary"
              loading={createMutation.isPending || updateMutation.isPending}
            >
              {modalMode === "edit" ? "Save Changes" : "Create Category"}
            </Button>
          </Stack>
        }
      >
        <form id="expense-category-form" onSubmit={(e) => void handleSubmit(e)}>
          <Stack gap="3">
            {activeError.formError ? (
              <Alert variant="danger" title="Save failed" description={activeError.formError} />
            ) : null}
            <Input
              label="Category Name"
              required
              value={name}
              error={activeError.fieldErrors.name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Fuel"
            />
            <Input
              label="Formula Token"
              required
              value={token}
              hint="Used in invoice formulas as EXP_<TOKEN> (A-Z, 0-9, _, starting with a letter)."
              error={activeError.fieldErrors.token}
              onChange={(e) => setToken(e.target.value.toUpperCase())}
              placeholder="FUEL"
            />
          </Stack>
        </form>
      </Modal>

          <ConfirmDialog
            open={Boolean(archiveTarget)}
            onClose={() => setArchiveTarget(null)}
            onConfirm={() => void handleArchive()}
            title={`Archive ${archiveTarget?.name ?? ""}`}
            description="Archived categories cannot be used for new expenses, while existing expenses remain visible."
            confirmLabel="Archive"
            variant="danger"
            loading={archiveMutation.isPending}
          />
        </>
      ) : null}
    </Card>
  );
}
