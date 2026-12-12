"use client";

import React, { useState } from "react";
import {
  API_MODE,
  isApiError,
  useBetterAuthUpdateUser,
  useResetProfile,
  useUpdateProfile,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Input,
  QrewIcon,
  Separator,
  Stack,
  Textarea,
} from "@/components/ui";
import type { ProfileContextQuery, ProfileDto } from "@/contracts";
import { extractProfileApiErrors, validateProfileFields } from "../profile-helpers";
import styles from "../ProfileView.module.css";
import { AvatarPickerPopover } from "./AvatarPickerPopover";

export function ProfileTabForm({
  profile,
  apiContext,
}: {
  profile: ProfileDto;
  apiContext: ProfileContextQuery;
}) {
  const { showToast } = useUiFeedback();
  const isHttpMode = API_MODE === "http";
  const updateMutation = useUpdateProfile(apiContext);
  const betterAuthUpdateMutation = useBetterAuthUpdateUser();
  const resetMutation = useResetProfile(apiContext);

  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [address, setAddress] = useState(profile.address);
  const [bio, setBio] = useState(profile.bio);
  const [avatarBg, setAvatarBg] = useState(profile.avatarBg || "var(--accent-default)");
  const [avatarPhoto, setAvatarPhoto] = useState(profile.photo ?? "");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isHttpMode) {
      const cleanName = name.trim();
      if (!cleanName) {
        setFieldErrors({ name: "Full name is required." });
        setFormError(null);
        return;
      }
      setFieldErrors({});
      setFormError(null);
      try {
        await betterAuthUpdateMutation.mutateAsync({ name: cleanName });
        showToast("Profile updated successfully!", "success");
      } catch (err) {
        const parsed = extractProfileApiErrors(err, "Could not update profile.");
        setFieldErrors(parsed.fieldErrors);
        setFormError(parsed.formError);
      }
      return;
    }

    const clientErrors = validateProfileFields({ name, email });
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    try {
      await updateMutation.mutateAsync({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        bio: bio.trim(),
        avatarBg,
        photo: avatarPhoto ? avatarPhoto : null,
      });
      showToast("Profile updated successfully!", "success");
    } catch (err) {
      if (isApiError(err) && err.isNotFound) {
        showToast("That profile record is no longer available.", "info");
        return;
      }
      const parsed = extractProfileApiErrors(err, "Could not update profile.");
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    setFormError(null);
    try {
      const restored = await resetMutation.mutateAsync();
      setName(restored.name);
      setEmail(restored.email);
      setPhone(restored.phone);
      setAddress(restored.address);
      setBio(restored.bio);
      setAvatarBg(restored.avatarBg);
      setAvatarPhoto(restored.photo ?? "");
      setFieldErrors({});
      setDeleteDialogOpen(false);
      showToast("Account profile deleted successfully.", "info");
    } catch (err) {
      setDeleteDialogOpen(false);
      const parsed = extractProfileApiErrors(err, "Could not delete account profile.");
      setFormError(parsed.formError);
    }
  };

  const busy =
    updateMutation.isPending ||
    betterAuthUpdateMutation.isPending ||
    resetMutation.isPending;

  return (
    <>
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>Profile Settings</h2>
      </div>

      <div className={styles.cardBody}>
        {!isHttpMode ? (
          <div className={styles.avatarPreviewWrap}>
            <AvatarPickerPopover
              name={name || profile.name}
              fallbackAvatar={profile.avatar}
              avatarBg={avatarBg}
              avatarPhoto={avatarPhoto}
              onChangeBg={setAvatarBg}
              onChangePhoto={(nextPhoto) => {
                setAvatarPhoto(nextPhoto);
                setFieldErrors((prev) => ({ ...prev, photo: "" }));
                setFormError(null);
              }}
            />

            <div>
              <h3 className={styles.identityHeading}>{profile.name}</h3>
              <div className={styles.identitySubRow}>
                <Badge variant="accent">{profile.role}</Badge>
                <span className={styles.identityEmail}>{profile.email}</span>
              </div>
            </div>
          </div>
        ) : null}

        <form id="profile-details-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <Stack gap="4">
            {formError ? (
              <Alert variant="danger" title="Could not save profile" description={formError} />
            ) : null}

            <div className={styles.formGrid}>
              <Input
                label="Full Name"
                id="profile-name-input"
                value={name}
                error={fieldErrors.name}
                disabled={busy}
                required
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, name: "" }));
                  setFormError(null);
                }}
              />
              <Input
                label="Email Address"
                type="email"
                id="profile-email-input"
                value={email}
                error={fieldErrors.email}
                disabled={busy || isHttpMode}
                readOnly={isHttpMode}
                required
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: "" }));
                  setFormError(null);
                }}
              />
            </div>

            {!isHttpMode ? (
              <>
                <div className={styles.formGrid}>
                  <Input
                    label="Phone Number"
                    type="tel"
                    id="profile-phone-input"
                    value={phone}
                    error={fieldErrors.phone}
                    disabled={busy}
                    placeholder="+880 1xxx-xxxxxx"
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, phone: "" }));
                    }}
                  />
                  <Input
                    label="Address"
                    id="profile-address-input"
                    value={address}
                    error={fieldErrors.address}
                    disabled={busy}
                    placeholder="e.g. Gulshan-2, Dhaka"
                    onChange={(e) => {
                      setAddress(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, address: "" }));
                    }}
                  />
                </div>

                <Textarea
                  label="Bio / Profile Description"
                  id="profile-bio-input"
                  rows={3}
                  placeholder="Brief summary of responsibilities..."
                  value={bio}
                  error={fieldErrors.bio}
                  disabled={busy}
                  onChange={(e) => {
                    setBio(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, bio: "" }));
                  }}
                />

                <Separator />

                <div className={styles.formGrid}>
                  <Input label="Active Panel Authority" value={profile.role} disabled />
                  <Input
                    label="Account Operational Status"
                    className={styles.statusReadonly}
                    value={profile.operationalStatus}
                    disabled
                  />
                </div>
              </>
            ) : null}

            <div className={styles.formFooter}>
              {!isHttpMode ? (
                <Button
                  variant="danger-soft"
                  id="btn-delete-profile"
                  title="Delete Account Profile"
                  disabled={busy}
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <QrewIcon name="trash" />
                  <span>Delete Account</span>
                </Button>
              ) : null}
              <Button
                type="submit"
                variant="primary"
                id="btn-save-profile"
                loading={updateMutation.isPending || betterAuthUpdateMutation.isPending}
                disabled={resetMutation.isPending}
              >
                <QrewIcon name="check" />
                <span>Save Changes</span>
              </Button>
            </div>
          </Stack>
        </form>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={() => void handleConfirmDeleteAccount()}
        title="Delete Account"
        description={
          <>
            Are you sure you want to delete the account profile for{" "}
            <strong>{profile.name || "this user"}</strong>? This action will remove custom profile
            information and restore defaults.
          </>
        }
        confirmLabel="Delete Account"
        variant="danger"
        icon="trash"
        loading={resetMutation.isPending}
      />
    </>
  );
}
