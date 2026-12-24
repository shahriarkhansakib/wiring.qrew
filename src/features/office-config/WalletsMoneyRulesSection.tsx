"use client";

import React from "react";
import { Section, Stack, Switch } from "@/components/ui";
import { useTerms } from "@/lib/terms";
import type { MoneyRulesDraft } from "./money-rules";

interface WalletsMoneyRulesSectionProps {
  readonly value: MoneyRulesDraft;
  readonly disabled: boolean;
  readonly onChange: (next: MoneyRulesDraft) => void;
}

/** The money switches of one office. Only the platform page shows them. */
export function WalletsMoneyRulesSection({
  value,
  disabled,
  onChange,
}: WalletsMoneyRulesSectionProps) {
  const { Office } = useTerms();
  return (
    <Section title="Money rules" description="All off by default. Only the Qrew team can change these.">
      <Stack gap="4">
        <Switch
          label="Own money only"
          description={`People see only their own wallet and expenses. This also covers people who hold the "see everyone" permission, except the ${Office} Owner.`}
          checked={value.ownMoneyOnly}
          disabled={disabled}
          onCheckedChange={(ownMoneyOnly) => onChange({ ...value, ownMoneyOnly })}
        />
        <Switch
          label="Flag self-approval"
          description="Requisitions show when the requester approved or paid out their own request."
          checked={value.flagSelfApproval}
          disabled={disabled}
          onCheckedChange={(flagSelfApproval) => onChange({ ...value, flagSelfApproval })}
        />
        <Switch
          label="Flag approval above the request"
          description="Requisitions show when more money was approved than was asked for."
          checked={value.flagApprovalAboveRequest}
          disabled={disabled}
          onCheckedChange={(flagApprovalAboveRequest) =>
            onChange({ ...value, flagApprovalAboveRequest })
          }
        />
      </Stack>
    </Section>
  );
}
