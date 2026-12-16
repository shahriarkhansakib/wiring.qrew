"use client";

import React, { useState } from "react";
import { Button, Input, Select } from "@/components/ui";
import type { RuleMatchType, ThemePreset, ThemeRule } from "@/theme";
import builderStyles from "./ThemeBuilder.module.css";
import studioStyles from "./ThemeCustomizer.module.css";
import { useTerms } from "@/lib/terms";

export function ThemeRulesTab({
  isSuperAdmin,
  anyRuleEnabled,
  useCustomRules,
  displayedRules,
  displayedPresets,
  matchedRuleId,
  workingPresetId,
  onToggleAllRules,
  onResetRules,
  onUpdateRulePreset,
  onToggleRule,
  onDeleteRule,
  onAddRule,
}: {
  isSuperAdmin: boolean;
  anyRuleEnabled: boolean;
  useCustomRules: boolean;
  displayedRules: ThemeRule[];
  displayedPresets: ThemePreset[];
  matchedRuleId: string | null;
  workingPresetId: string;
  onToggleAllRules: (enable: boolean) => void;
  onResetRules: () => void;
  onUpdateRulePreset: (rule: ThemeRule, presetId: string) => void;
  onToggleRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onAddRule: (rule: {
    label: string;
    matchType: RuleMatchType;
    pattern: string;
    presetId: string;
  }) => void;
}) {
  const terms = useTerms();
  const [newRuleLabel, setNewRuleLabel] = useState("");
  const [newRuleType, setNewRuleType] = useState<RuleMatchType>("workspace");
  const [newRulePattern, setNewRulePattern] = useState("");
  const [newRulePresetId, setNewRulePresetId] = useState("");

  const presetOptions = displayedPresets.map((p) => ({ value: p.id, label: p.name }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddRule({
      label: newRuleLabel,
      matchType: newRuleType,
      pattern: newRulePattern,
      presetId: newRulePresetId || workingPresetId,
    });
    setNewRuleLabel("");
    setNewRulePattern("");
  };

  return (
    <div className={studioStyles.section}>
      <div className={studioStyles.sectionHead}>
        <div>
          <h3 className={studioStyles.sectionTitle}>
            {isSuperAdmin ? "Package Workspace Rules" : "Personal Workspace Rules"}
          </h3>
          <p className={studioStyles.sectionDesc}>
            Priority: Exact path &gt; Workspace slug &gt; Route prefix &gt; Package default.
          </p>
        </div>
        <div className={studioStyles.rowActions}>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onToggleAllRules(isSuperAdmin ? !anyRuleEnabled : !useCustomRules)}
          >
            {isSuperAdmin
              ? anyRuleEnabled
                ? "Disable Workspace Rules"
                : "Enable Workspace Rules"
              : useCustomRules
                ? "Use Package Defaults"
                : "Enable Personal Rules"}
          </Button>
          <Button size="sm" variant="secondary" onClick={onResetRules}>
            Reset Defaults
          </Button>
        </div>
      </div>

      <div className={studioStyles.rulesList}>
        {displayedRules.map((rule) => {
          const isMatched = !isSuperAdmin && matchedRuleId === rule.id;
          return (
            <div
              key={rule.id}
              className={`${studioStyles.ruleRow}${isMatched ? ` ${studioStyles.ruleRowMatched}` : ""}`}
            >
              <div className={studioStyles.ruleInfo}>
                <div className={studioStyles.ruleTitle}>
                  <span>{rule.label}</span>
                  {isMatched ? <span className={studioStyles.presetBadge}>Active Here</span> : null}
                </div>
                <div className={studioStyles.rulePattern}>
                  {rule.matchType}: {rule.pattern}
                </div>
              </div>

              <Select
                aria-label={`Preset for ${rule.label}`}
                size="sm"
                value={rule.presetId}
                options={presetOptions}
                onChange={(e) => onUpdateRulePreset(rule, e.target.value)}
              />

              <div className={studioStyles.rowActions}>
                <Button
                  size="sm"
                  variant={rule.enabled ? "primary" : "secondary"}
                  onClick={() => onToggleRule(rule.id)}
                >
                  {rule.enabled ? "On" : "Off"}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  title="Delete rule"
                  onClick={() => onDeleteRule(rule.id)}
                >
                  ×
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <form className={builderStyles.panelCard} onSubmit={handleSubmit}>
        <div className={studioStyles.sectionTitle}>Add Custom Route or Workspace Rule</div>
        <div className={studioStyles.ruleAddGrid}>
          <Input
            id="tc-rule-label"
            label="Label"
            size="sm"
            placeholder={`e.g. ${terms.Tenant} Settings`}
            value={newRuleLabel}
            onChange={(e) => setNewRuleLabel(e.target.value)}
          />
          <Select
            id="tc-rule-type"
            label="Match Type"
            size="sm"
            value={newRuleType}
            options={[
              { value: "workspace", label: "workspace" },
              { value: "prefix", label: "prefix" },
              { value: "exact", label: "exact" },
            ]}
            onChange={(e) => setNewRuleType(e.target.value as RuleMatchType)}
          />
          <Input
            id="tc-rule-pattern"
            label="Pattern"
            size="sm"
            placeholder={newRuleType === "workspace" ? "office" : "/tenant/sst"}
            value={newRulePattern}
            onChange={(e) => setNewRulePattern(e.target.value)}
          />
          <Select
            id="tc-rule-preset"
            label="Preset"
            size="sm"
            value={newRulePresetId || workingPresetId}
            options={presetOptions}
            onChange={(e) => setNewRulePresetId(e.target.value)}
          />
          <Button type="submit" size="sm" variant="primary">
            Add Rule
          </Button>
        </div>
      </form>
    </div>
  );
}
