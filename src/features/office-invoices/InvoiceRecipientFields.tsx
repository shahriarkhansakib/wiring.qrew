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

  return (
    <Stack gap="3">
      {clientsEnabled ? (
        <Tabs
          ariaLabel="Recipient kind"
          activeId={mode}
          onChange={(next) => {
            setMode(next === "typed" ? "typed" : "client");
            onChange({ clientId: null, recipientName: null });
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
