"use client";

import React, { useCallback } from "react";
import { useRouter } from "next/navigation";
import { API_MODE, type ApiMode } from "@/api/config";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Badge, Button, type BadgeVariant } from "@/components/ui";
import { routes, SEED_SLUGS } from "@/lib/routes";
import { SEED_IDS } from "@/lib/seed-ids";
import { terms } from "@/lib/terms";
import styles from "./PersonaModal.module.css";

export function isDemoPersonasEnabled(mode: ApiMode = API_MODE): boolean {
  return mode !== "http" && process.env.NEXT_PUBLIC_ENABLE_DEMO_PERSONAS !== "false";
}

export const DEMO_PERSONAS_ENABLED = isDemoPersonasEnabled();

export type PersonaAvatarVariant = "platform" | "tenant" | "office" | "member";

export interface DemoPersona {
  userId: string;
  name: string;
  initial: string;
  roleLabel: string;
  badgeVariant: BadgeVariant;
  avatarVariant: PersonaAvatarVariant;
  description: string;
  buttonLabel: string;
  href: string;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    userId: SEED_IDS.user.sakib,
    name: "Sakib",
    initial: "S",
    roleLabel: "Platform Owner",
    badgeVariant: "accent",
    avatarVariant: "platform",
    description: `Global infrastructure, ${terms.tenants} CRUD, platform audit visibility.`,
    buttonLabel: "Enter as Platform Owner",
    href: routes.platform("overview"),
  },
  {
    userId: SEED_IDS.user.rafiq,
    name: "Rafiqul Islam",
    initial: "R",
    roleLabel: `${terms.Tenant} Admin`,
    badgeVariant: "warning",
    avatarVariant: "tenant",
    description: `SST ${terms.tenant}, ${terms.offices} CRUD, ${terms.member} pool.`,
    buttonLabel: `Enter as ${terms.Tenant} Admin`,
    href: routes.tenant(SEED_SLUGS.tenant.sst, "overview"),
  },
  {
    userId: SEED_IDS.user.jack,
    name: "Jack Rahman",
    initial: "J",
    roleLabel: `${terms.Office} Supervisor`,
    badgeVariant: "info",
    avatarVariant: "office",
    description: `Chittagong ${terms.office}, departments, and on-site staff deployment.`,
    buttonLabel: `Enter as ${terms.Office} Admin`,
    href: routes.office(SEED_SLUGS.tenant.sst, SEED_SLUGS.office.chittagong),
  },
  {
    userId: SEED_IDS.user.nusrat,
    name: "Nusrat Jahan",
    initial: "N",
    roleLabel: `${terms.Office} Staff`,
    badgeVariant: "neutral",
    avatarVariant: "member",
    description: `Chittagong Port ${terms.member}, daily operational duties & personal tasks.`,
    buttonLabel: `Enter as ${terms.Member}`,
    href: routes.member(SEED_IDS.user.nusrat, "overview"),
  },
];

const AVATAR_VARIANT_CLASS: Record<PersonaAvatarVariant, string> = {
  platform: styles.personaModalAvatarPlatform,
  tenant: styles.personaModalAvatarTenant,
  office: styles.personaModalAvatarOffice,
  member: styles.personaModalAvatarMember,
};

export function useOpenPersonaModal() {
  const router = useRouter();
  const { mutate } = useQrewStore();
  const { openModal, closeModal } = useUiFeedback();

  return useCallback(() => {
    if (!DEMO_PERSONAS_ENABLED) return;

    openModal({
      title: "1-Click Persona Login",
      size: "lg",
      body: (
        <>
          <p className={styles.personaModalIntro}>
            Select any persona to jump directly into their contextual workspace experience.
          </p>
          <div className={styles.personaModalGrid}>
            {DEMO_PERSONAS.map((p) => (
              <div key={p.userId} className={styles.personaModalCard}>
                <div className={styles.personaModalCardHead}>
                  <div
                    className={`${styles.personaModalAvatar} ${AVATAR_VARIANT_CLASS[p.avatarVariant]}`}
                    aria-hidden="true"
                  >
                    {p.initial}
                  </div>
                  <div className={styles.personaModalIdentity}>
                    <div className={styles.personaModalName}>{p.name}</div>
                    <Badge variant={p.badgeVariant}>{p.roleLabel}</Badge>
                  </div>
                </div>
                <p className={styles.personaModalDesc}>{p.description}</p>
                <Button
                  variant="primary"
                  size="sm"
                  className={styles.personaModalCta}
                  onClick={() => {
                    mutate((s) => s.setCurrentUser(p.userId));
                    closeModal();
                    router.push(p.href);
                  }}
                >
                  {p.buttonLabel}
                </Button>
              </div>
            ))}
          </div>
        </>
      ),
      footer: (
        <Button variant="secondary" size="sm" onClick={closeModal}>
          Close
        </Button>
      ),
    });
  }, [openModal, closeModal, mutate, router]);
}
