"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_MODE } from "@/api";
import { DEMO_PERSONAS_ENABLED } from "@/components/shell/PersonaModal";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  Stack,
  Toolbar,
} from "@/components/ui";
import type { MemberWorkspaceDto } from "@/contracts";
import { routes } from "@/lib/routes";
import { SEED_IDS } from "@/lib/seed-ids";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import styles from "../Member.module.css";
import { useTerms } from "@/lib/terms";

/** Client-side demo switcher bar entries; kept out of production Member workspace contracts (#3). */
const DEMO_MEMBER_SWITCHERS = [
  { id: SEED_IDS.user.sakib, name: "Sakib" },
  { id: SEED_IDS.user.mina, name: "Mina Chowdhury" },
  { id: SEED_IDS.user.jack, name: "Jack Rahman" },
  { id: SEED_IDS.user.fahim, name: "Fahim Karim" },
  { id: SEED_IDS.user.nusrat, name: "Nusrat Jahan" },
] as const;

/** Hero identity card and demo switcher / navigation toolbar for a Member workspace. */
export function MemberHero({ workspace }: { workspace: MemberWorkspaceDto }) {
  const terms = useTerms();
  const router = useRouter();
  const { member, tenant, office, assignment } = workspace;

  if (!tenant || !office || !assignment) {
    return null;
  }

  const tenantSlug = tenant.slug as TenantSlug;
  const officeSlug = office.slug as OfficeSlug;
  const dept = assignment.department;
  const roleLabel = assignment.departmentRole || assignment.officeRole;

  return (
    <Stack gap="4">
      <Card className={styles.heroCard}>
        <CardContent>
          <div className={styles.heroRow}>
            <div className={styles.heroIdentity}>
              <Avatar name={member.name} size="lg" status="online" />
              <div className={styles.identityMeta}>
                <nav className={styles.breadcrumbs} aria-label="Workspace breadcrumb">
                  <Link href={routes.tenantLanding(tenantSlug)} className={styles.breadcrumbLink}>
                    {tenant.name}
                  </Link>
                  <span aria-hidden="true">/</span>
                  <Link
                    href={routes.office(tenantSlug, officeSlug)}
                    className={styles.breadcrumbLink}
                  >
                    {office.name}
                  </Link>
                  {dept ? (
                    <>
                      <span aria-hidden="true">/</span>
                      <Link
                        href={routes.department(dept.id, "overview")}
                        className={styles.breadcrumbLink}
                      >
                        {dept.name}
                      </Link>
                    </>
                  ) : null}
                </nav>
                <h1 className={styles.heroName}>{member.name}</h1>
                <div className={styles.identityTags}>
                  <Badge variant="info">{roleLabel}</Badge>
                  <Badge variant="mono">
                    {dept ? `${dept.code} Division` : "No department"}
                  </Badge>
                  <span className={styles.mutedText}>{member.email}</span>
                </div>
              </div>
            </div>

            <div className={styles.shiftCard}>
              <div className={styles.shiftInfo}>
                <span className={styles.shiftLabel}>Today&apos;s Assigned Shift</span>
                <strong className={styles.shiftValue}>{assignment.shift}</strong>
              </div>
              <div className={styles.shiftBadgeDivider}>
                <Badge variant="success" dot>
                  Checked In
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Toolbar
        variant="surface"
        ariaLabel={`${terms.Member} navigation and demo ${terms.member} switcher`}
        start={
          DEMO_PERSONAS_ENABLED && API_MODE === "mock" ? (
            <>
              <span className={styles.switchLabel}>Switch {terms.Member}:</span>
              {DEMO_MEMBER_SWITCHERS.map((candidate) => (
                <Button
                  key={candidate.id}
                  type="button"
                  size="sm"
                  variant={candidate.id === member.id ? "primary" : "secondary"}
                  className="switch-member-btn"
                  onClick={() => router.push(routes.member(candidate.id, "overview"))}
                >
                  {candidate.name}
                </Button>
              ))}
            </>
          ) : null
        }
        end={
          <>
            <Link href={routes.tenantLanding(tenantSlug)} className={styles.navLink}>
              &larr; {tenant.name} Landing
            </Link>
            {dept ? (
              <Link href={routes.department(dept.id, "overview")} className={styles.navLink}>
                &larr; Return to Department Hub
              </Link>
            ) : null}
          </>
        }
      />
    </Stack>
  );
}
