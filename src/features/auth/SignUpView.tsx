"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { Alert, Button, Card, CardContent, QrewIcon, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import { useTerms, withArticle } from "@/lib/terms";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";

/**
 * Self-service customer sign-up is not offered (sales-led onboarding).
 * Directs visitors to sign in or contact the Qrew onboarding team.
 */
export function SignUpView() {
  const { setShellFlags } = useShellLayout();
  const t = useTerms();

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  return (
    <div className={styles.page}>
      <AuthNavbar mode="sign-up" />

      <main className={styles.main}>
        <Card className={styles.authCard}>
          <CardContent className={styles.authCardBody}>
            <Stack gap="5">
              <Stack gap="1-5">
                <span className={styles.eyebrow}>SALES-LED ONBOARDING</span>
                <h1 className={styles.title}>Qrew accounts are provisioned by invitation</h1>
                <p className={styles.subtitle}>
                  Self-service registration is not enabled. {t.Tenant} owner accounts are
                  provisioned during onboarding, and staff {t.members} join via {withArticle(t.tenant)} invitation
                  link.
                </p>
              </Stack>

              <Alert
                variant="info"
                title="Already have credentials or an invite?"
                description="Sign in with your Qrew email and password, or open the invitation link sent by your workspace administrator."
              />

              <Link href={routes.signIn()} className={styles.authLink}>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className={styles.submitBtn}
                  rightIcon={<QrewIcon name="arrowRight" size={15} />}
                >
                  Go to Sign In
                </Button>
              </Link>
            </Stack>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
