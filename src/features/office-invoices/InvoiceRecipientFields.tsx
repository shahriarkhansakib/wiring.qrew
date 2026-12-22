"use client";

import React, { useState } from "react";
import { useCommerceCustomers } from "@/api";
import { Alert, Input, Select, Stack, Tabs } from "@/components/ui";

export interface Recipient {
  clientId: string | null;
  recipientName: string | null;
}

interface InvoiceRecipientFieldsProps {
  readonly tenantId: string;
  readonly officeId: string;
  /** `false` hides the client picker (no `clients` module or no access). */
  readonly clientsEnabled: boolean;
  readonly value: Recipient;
  readonly onChange: (next: Recipient) => void;
  /** The current client's name, shown when it is not in the loaded page. */
  readonly clientName?: string | null;
  readonly clientError?: string;
  readonly nameError?: string;
  /** A new invoice forgets the other choice on switching; a saved draft keeps its recipient. */
  readonly clearOnSwitch?: boolean;
}

/** A client or a typed recipient, never both. */
export function InvoiceRecipientFields({
  tenantId,
  officeId,
  clientsEnabled,
  value,
  onChange,
  clientName,
  clientError,
  nameError,
  clearOnSwitch = false,
}: InvoiceRecipientFieldsProps) {
  const [mode, setMode] = useState<"client" | "typed">(value.recipientName ? "typed" : "client");
  const [search, setSearch] = useState("");
  const showClients = clientsEnabled && mode === "client";
  const clients = useCommerceCustomers(showClients ? tenantId : "", officeId, {
    pageSize: 100,
    status: "active",
    ...(search.trim() ? { search: search.trim() } : {}),
  });

  const options = (clients.data?.items ?? []).map((c) => ({
    value: c.id,
    label: c.phone ? `${c.name} · ${c.phone}` : c.name,
  }));
  if (value.clientId && !options.some((o) => o.value === value.clientId)) {
    options.unshift({ value: value.clientId, label: clientName ?? "Selected client" });
  }

  // Without client access the client cannot be changed, or silently replaced by typing a name.
  if (!clientsEnabled && value.clientId) {
    return <Input label="Recipient" value={clientName ?? ""} readOnly />;
  }

  return (
    <Stack gap="3">
      {clientsEnabled ? (
        <Tabs
          ariaLabel="Recipient kind"
          activeId={mode}
          onChange={(next) => {
            const picked = next === "typed" ? "typed" : "client";
            if (picked === mode) return;
            setMode(picked);
            if (clearOnSwitch) onChange({ clientId: null, recipientName: null });
          }}
          items={[
            { id: "client", label: "Client" },
            { id: "typed", label: "Typed recipient" },
          ]}
        />
      ) : null}
      {showClients ? (
        <>
          <Input
            label="Search clients"
            value={search}
            placeholder="Name, phone or email"
            onChange={(e) => setSearch(e.target.value)}
          />
          {clients.error ? (
            <Alert variant="danger" title="Could not load clients" description={clients.error.message} />
          ) : null}
          <Select
            label="Client"
            value={value.clientId ?? ""}
            error={clientError}
            options={[
              { value: "", label: clients.isLoading ? "Loading…" : "No recipient yet" },
              ...options,
            ]}
            onChange={(e) => onChange({ clientId: e.target.value || null, recipientName: null })}
          />
        </>
      ) : (
        <Input
          label="Recipient name"
          value={value.recipientName ?? ""}
          maxLength={200}
          error={nameError}
          onChange={(e) => onChange({ clientId: null, recipientName: e.target.value || null })}
        />
      )}
    </Stack>
  );
}
