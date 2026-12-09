"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignUp } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Card, CardContent, Input, QrewIcon, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import { extractAuthApiErrors, validateSignUpField } from "./auth-helpers";
import styles from "./Auth.module.css";
import { AuthNavbar } from "./AuthNavbar";

export function SignUpView() {
  const router = useRouter();
  const { setShellFlags } = useShellLayout();
  const { showToast } = useUiFeedback();

  const signUpMutation = useSignUp();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [blurErrors, setBlurErrors] = useState<Record<string, string | undefined>>({});

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  const apiErrors = extractAuthApiErrors(signUpMutation.error);
  const nameError = apiErrors.fieldErrors.name ?? blurErrors.name;
  const emailError = apiErrors.fieldErrors.email ?? blurErrors.email;
  const passwordError = apiErrors.fieldErrors.password ?? blurErrors.password;

  const submitSignUp = async () => {
    setBlurErrors({});
    try {
      const session = await signUpMutation.mutateAsync({
        name: fullName.trim(),
        email: email.trim(),
        password,
      });
      showToast(`Welcome, ${session.user.name}! Your Qrew Account is ready.`, "success");
      router.push(session.defaultRedirectPath);
    } catch {
      // Mutation error is surfaced inline via Alert / Input error props.
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitSignUp();
  };

  return (
    <div className="landing-page auth-page">
      <AuthNavbar mode="sign-up" />

      <main className="auth-main">
        <Card className={styles.authCard}>
          <CardContent className={styles.authCardBody}>
            <Stack gap="5">
              <Stack gap="1-5">
                <span className={styles.eyebrow}>NEW UNIVERSAL IDENTITY</span>
                <h1 className={styles.title}>Create your Qrew Account</h1>
                <p className={styles.subtitle}>
                  Start in Qrew Account Hub to provision isolated tenant sub-platforms at{" "}
                  <code className={styles.inlineCode}>/t/&lt;slug&gt;</code>.
                </p>
              </Stack>

              {apiErrors.formError ? (
                <Alert
                  variant={apiErrors.isForbidden ? "warning" : "danger"}
                  title={apiErrors.isForbidden ? "Registration restricted" : "Could not create account"}
                  description={apiErrors.formError}
                  action={
                    apiErrors.canRetry ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void submitSignUp()}
                        loading={signUpMutation.isPending}
                      >
                        Retry
                      </Button>
                    ) : undefined
                  }
                />
              ) : null}

              <form onSubmit={handleSubmit} noValidate>
                <Stack gap="4">
                  <Input
                    id="signup-name"
                    name="fullname"
                    type="text"
                    label="Full name"
                    error={nameError}
                    autoComplete="name"
                    required
                    enterKeyHint="next"
                    size="lg"
                    placeholder="Rafiqul Islam"
                    value={fullName}
                    disabled={signUpMutation.isPending}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setBlurErrors((prev) => ({ ...prev, name: undefined }));
                      if (signUpMutation.error) signUpMutation.reset();
                    }}
                    onBlur={() =>
                      setBlurErrors((prev) => ({
                        ...prev,
                        name: validateSignUpField("name", fullName),
                      }))
                    }
                  />

                  <Input
                    id="signup-email"
                    name="email"
                    type="email"
                    label="Work email"
                    hint="Format: name@company.com"
                    error={emailError}
                    autoComplete="username"
                    spellCheck={false}
                    required
                    enterKeyHint="next"
                    size="lg"
                    placeholder="you@company.com"
                    value={email}
                    disabled={signUpMutation.isPending}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setBlurErrors((prev) => ({ ...prev, email: undefined }));
                      if (signUpMutation.error) signUpMutation.reset();
                    }}
                    onBlur={() =>
                      setBlurErrors((prev) => ({
                        ...prev,
                        email: validateSignUpField("email", email),
                      }))
                    }
                  />

                  <Input
                    id="signup-password"
                    name="new-password"
                    type={showPassword ? "text" : "password"}
                    label="Password"
                    hint="At least 8 characters"
                    error={passwordError}
                    autoComplete="new-password"
                    required
                    enterKeyHint="done"
                    size="lg"
                    placeholder="Create a strong password"
                    value={password}
                    disabled={signUpMutation.isPending}
                    rightSlot={
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        title={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((prev) => !prev)}
                      >
                        <QrewIcon name={showPassword ? "eyeOff" : "eye"} size={14} />
                      </Button>
                    }
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setBlurErrors((prev) => ({ ...prev, password: undefined }));
                      if (signUpMutation.error) signUpMutation.reset();
                    }}
                    onBlur={() =>
                      setBlurErrors((prev) => ({
                        ...prev,
                        password: validateSignUpField("password", password),
                      }))
                    }
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className={styles.submitBtn}
                    loading={signUpMutation.isPending}
                    rightIcon={<QrewIcon name="arrowRight" size={15} />}
                  >
                    Create Qrew Account
                  </Button>
                </Stack>
              </form>

              <p className={styles.footerSwitch}>
                Already have a Qrew Account?{" "}
                <Link href={routes.signIn()} className={styles.authLink}>
                  Sign in
                </Link>
              </p>
            </Stack>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
