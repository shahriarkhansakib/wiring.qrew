// Screens import from here: hooks, ApiError and query keys. Endpoint functions are exported
// for non-React callers and tests; screens should prefer the hooks.
export { API_MODE, HTTP_PASSTHROUGH_PREFIXES, type ApiMode } from "./config";
export {
  setOnForbidden,
  setOnUnauthorized,
  type ForbiddenHandler,
  type UnauthorizedHandler,
} from "./client";
export { api } from "./endpoints";
export { ApiError, isApiError, CLIENT_ERROR_CODES, type ApiErrorDetail } from "./errors";
export { queryKeys, officeKeys } from "./query-keys";
export {
  computeAccessSnapshotRefetchInterval,
  shouldRetryAccessSnapshot,
} from "./hooks/access-snapshot-options";
export {
  useAccessSnapshot,
  useAccountTenants,
  useCreateAccountTenant,
  useMe,
  useTenantAuditLogs,
  useTenantPortalSummary,
} from "./hooks/account";
export {
  isAlreadySignedOutError,
  runSignOutRequest,
  useAcceptInvitation,
  useBetterAuthChangePassword,
  useBetterAuthDisableTwoFactor,
  useBetterAuthEnableTwoFactor,
  useBetterAuthUpdateUser,
  useBetterAuthVerifyTwoFactorEnrollment,
  useDemoAuthPresets,
  useInvitationPreview,
  useRequestPasswordReset,
  useResendVerificationEmail,
  useResetPassword,
  useSignIn,
  useSignOut,
  useTenantAccessContext,
  useTenantAccessSnapshot,
  useTenantForgotPassword,
  useTenantResetPassword,
  useTenantSignIn,
  useTenantSignOut,
  useTenantVerifyTwoFactor,
  useVerifySignInTwoFactor,
  type UniversalSignInResult,
  type VerifySignInTwoFactorInput,
  type VerifySignInTwoFactorResult,
} from "./hooks/auth";
export {
  useAdvanceOfficeFileStage,
  useArchiveOfficeFile,
  useCreateOfficeFile,
  useOfficeFile,
  useOfficeFiles,
  useUpdateOfficeFile,
} from "./hooks/office-files";
export {
  useAdjustOfficeWallet,
  useApproveOfficeRequisition,
  useArchiveExpenseCategory,
  useAttachExpenseReceipt,
  useDeleteExpenseReceipt,
  useExpenseReceiptLink,
  useExpenseReceipts,
  useCreateExpenseCategory,
  useCreateOfficeExpense,
  useCreateOfficeRequisition,
  useCreateOfficeWallet,
  useDisburseOfficeRequisition,
  useExpenseCategories,
  useExpenseTotals,
  useOfficeExpenses,
  useOfficeRequisitions,
  useOfficeWallet,
  useOfficeWalletStatement,
  useOfficeWallets,
  useQrewOfficeFiles,
  useRejectOfficeRequisition,
  useSettleOfficeWallet,
  useUpdateExpenseCategory,
  useVoidOfficeExpense,
} from "./hooks/office-financials";
export {
  useArchiveOfficeClient,
  useCreateOfficeClient,
  useOfficeClients,
  useOfficeStaffs,
  useUpdateOfficeClient,
  useUpdateOfficeStaff,
} from "./hooks/office-records";
export { useCommerceOfficeSettings, useOfficeSettings, usePlatformOfficeCurrency, useUpdateOfficeSettings, useUpdatePlatformOfficeCurrency } from "./hooks/office-settings";
export {
  useOfficeDeliverySettings,
  useOfficePaymentSettings,
  useUpdateOfficeDeliverySettings,
  useUpdateOfficePaymentSettings,
} from "./hooks/office-admin-settings";
export {
  useAssignOfficeMember,
  useAttachOfficeCustomRole,
  useCreateOfficeInvitation,
  useCreateOfficeRole,
  useDeleteOfficeRole,
  useDetachOfficeCustomRole,
  useOfficeInvitations,
  useOfficeMembers,
  useOfficeRoles,
  useRevokeOfficeInvitation,
  useUpdateOfficeAssignment,
  useUpdateOfficeRole,
} from "./hooks/office-roles";
export {
  IMAGES_NOT_CONFIGURED_CODE,
  useCommerceImagesUnavailable,
  useDeleteCommerceProductImage,
  useReorderCommerceProductImages,
  useUpdateCommerceProductImage,
  useUploadCommerceProductImage,
  type ImageUploadStep,
} from "./hooks/commerce-product-images";
export {
  useAddCommerceVariant,
  useArchiveCommerceProduct,
  useArchiveCommerceVariant,
  useCommerceFieldDefinitions,
  useCommerceProduct,
  useCommerceProductDetails,
  useCommerceProducts,
  useCreateCommerceProduct,
  useCreateFieldDefinition,
  useRetireFieldDefinition,
  useUpdateCommerceProduct,
  useUpdateCommerceVariant,
  useUpdateFieldDefinition,
} from "./hooks/commerce-products";
export {
  useArchiveCommerceCustomer,
  useCommerceCustomer,
  useCommerceCustomers,
  useCreateCommerceCustomer,
  useUpdateCommerceCustomer,
} from "./hooks/commerce-customers";
export {
  useAdjustCommerceStock,
  useCommerceLowStock,
  useCommerceStockMovements,
  useReceiveCommerceStock,
} from "./hooks/commerce-stock";
export { useCommerceAnalytics } from "./hooks/commerce-analytics";
export {
  useCancelCommerceOrder,
  useCommerceOrder,
  useCommerceOrderDetails,
  useCommerceOrders,
  useCreateCommerceOrder,
  useOfficeSummary,
  useUpdateCommerceOrderStatus,
} from "./hooks/commerce-orders";
export {
  useAdjustEcommerceStock,
  useArchiveEcommerceProduct,
  useArchiveEcommerceSupplier,
  useCreateEcommerceOrder,
  useCreateEcommerceProduct,
  useCreateEcommerceSupplier,
  useEcommerceOrders,
  useEcommerceProducts,
  useEcommerceReviews,
  useEcommerceStockMovements,
  useEcommerceSuppliers,
  useUpdateEcommerceOrderFields,
  useUpdateEcommerceOrderStatus,
  useUpdateEcommerceProduct,
  useUpdateEcommerceReviewStatus,
  useUpdateEcommerceSupplier,
  useUploadProductImage,
} from "./hooks/office-ecommerce";
export {
  useArchiveTenant,
  useCreateTenant,
  useCreateTenantOffice,
  useDeleteTenant,
  usePlatformSummary,
  useTenantOffices,
  useTenants,
  useUpdatePlatformTenantStatus,
  useUpdateTenant,
  type TenantOfficesResult,
  type TenantOfficesState,
} from "./hooks/platform-tenants";
export {
  useAddPlatformTenantDomain,
  useCheckPlatformEmailSender,
  useCheckPlatformTenantDomain,
  useConfigurePlatformEmailSender,
  usePlatformTenantDomains,
  useRemovePlatformTenantDomain,
  useSetPrimaryPlatformTenantDomain,
  useUpdatePlatformTenantBrand,
} from "./hooks/platform-domains";
export {
  usePlatformOfficeModules,
  usePlatformTenantModules,
  useUpdatePlatformOfficeModules,
  useUpdatePlatformTenantModules,
} from "./hooks/platform-modules";
export {
  useCreatePlan,
  useDeletePlan,
  usePlanTenants,
  useResetPlans,
  useSubscriptionPlans,
  useUpdatePlan,
  type PlanTenantsResult,
  type PlanTenantsState,
} from "./hooks/subscription-plans";
export {
  useApplyTemplateUpgrade,
  useCreateInvoice,
  useCreateInvoiceRevision,
  useDownloadInvoicePdf,
  useInvoice,
  useInvoiceRevision,
  useInvoiceRevisions,
  useInvoiceTemplateUpgrade,
  useInvoices,
  useIssueInvoice,
  usePreviewInvoiceRevision,
  useUpdateInvoice,
  useVoidInvoice,
} from "./hooks/invoices";
export {
  useArchiveInvoiceTemplate,
  useCreateInvoiceTemplate,
  useInvoiceNumberPreview,
  useInvoiceTemplate,
  useInvoiceTemplates,
  useInvoiceTemplateVersion,
  useInvoiceTemplateVersions,
  usePublishInvoiceTemplate,
  useRestoreInvoiceTemplate,
  useSaveInvoiceNumbering,
  useSaveInvoiceTemplateDraft,
  useUpdateInvoiceTemplate,
} from "./hooks/office-invoice-templates";
export { useOfficeModules } from "./hooks/office-modules";
export {
  useClearRenamedOfficeFields,
  useOfficeConfig,
  useOfficeConfigPreview,
  useOfficeConfigWorkspace,
  usePublishOfficeConfig,
  useResetOfficeConfig,
  useSaveOfficeConfigDraft,
} from "./hooks/office-config";
export {
  clearRenamedOfficeFields,
  getOfficeConfig,
  getOfficeConfigPreview,
  getOfficeConfigWorkspace,
  publishOfficeConfig,
  resetOfficeConfig,
  saveOfficeConfigDraft,
} from "./endpoints/office-config";
export {
  useCreateWorkflow,
  useCreateWorkflowFolder,
  useDeleteWorkflow,
  useDeleteWorkflowFolder,
  useOfficeWorkflows,
  usePublishWorkflow,
  useRenameWorkflowFolder,
  useSaveWorkflowGraph,
  useUpdateWorkflow,
} from "./hooks/workflows";
export {
  useCreatePlatformUser,
  useDeletePlatformUser,
  usePlatformRoles,
  usePlatformUsers,
  useUpdatePlatformUser,
} from "./hooks/platform-access";
export { usePlatformSettings, useUpdatePlatformSettings } from "./hooks/platform-settings";
export {
  useResetTenantThemePackage,
  useTenantThemePackage,
  useUpdateTenantThemePackage,
} from "./hooks/theme-packages";
export { usePermissionCatalog } from "./hooks/permission-catalog";
export {
  useRolePermissionCatalog,
  useSetupFieldDefinitions,
  useSetupOfficeName,
} from "./hooks/office-setup";
export { SetupScopeProvider, useSetupScope, type SetupScope } from "./setup-scope";
export {
  buildPermissionCatalog,
  type PermissionCatalog,
  type PermissionCatalogCategory,
  type PermissionCatalogScope,
} from "./permission-catalog-view";
export {
  useCreateMemberTask,
  useMemberActivities,
  useMemberTasks,
  useMemberWorkspace,
  useUpdateMemberTaskStatus,
} from "./hooks/member";
export { useClientHost } from "./hooks/client-host";
export { usePlatformLanding, useTenantLanding } from "./hooks/landing";
export {
  useChangePassword,
  useConfirmTwoFactor,
  useDisableTwoFactor,
  useEnrollTwoFactor,
  useProfile,
  useProfileAppearance,
  useResetProfile,
  useResetProfileAppearance,
  useTwoFactorBackupCodes,
  useUpdateProfile,
  useUpdateProfileAppearance,
} from "./hooks/profile";
export {
  useAttachTenantMemberCustomRole,
  useCreateTenantRole,
  useDeleteTenantRole,
  useDetachTenantMemberCustomRole,
  useTenantRoles,
  useUpdateTenantMembershipRole,
  useUpdateTenantRole,
} from "./hooks/tenant-roles";
export { useTenantSettings, useUpdateTenantSettings } from "./hooks/tenant-settings";
export {
  useAddTenantMemberToOffice,
  useAssignableOfficeRoles,
  useAssignOfficeOwner,
  useCreateTenantWorkspaceOffice,
  useTransferOfficeOwnership,
  useInviteTenantMember,
  useRemoveTenantMember,
  useRevokeTenantInvitation,
  useTenantInvitations,
  useTenantMembers,
  useTenantSummary,
  useMyOffices,
  useTenantWorkspaceOffices,
  useUpdateTenantMemberStatus,
  useUpdateTenantWorkspaceOffice,
} from "./hooks/tenant-workspace";
export {
  useCreatePlatformFieldDefinition,
  useOfficeEffectiveLabels,
  useOfficeModuleConfig,
  usePlatformFieldDefinitions,
  usePlatformTenantLabels,
  useRetirePlatformFieldDefinition,
  useTenantInterfaceLabels,
  useUpdateOfficeModuleConfig,
  useUpdatePlatformFieldDefinition,
  useUpdatePlatformTenantLabels,
} from "./hooks/module-config";
export type { ModuleConfigContextMode } from "./endpoints/module-config";
export {
  useArchiveOpsFile,
  useCancelOpsFile,
  useCompleteOpsFile,
  useCreateOpsFile,
  useCreateOpsFileStage,
  useMoveOpsFileStage,
  useOpsFile,
  useOpsFileHistory,
  useOpsFiles,
  useOpsFileWorkflow,
  useReorderOpsFileStages,
  useReplaceOpsFileTransitions,
  useRetireOpsFileStage,
  useSetOpsFileStageRequiredFields,
  useUpdateOpsFile,
  useUpdateOpsFileStage,
} from "./hooks/ops-files";
export { createQueryClient } from "./query-client";
export {
  useAdjustLedger,
  useArchivePaymentMethod,
  useClientLedger,
  useCreatePaymentMethod,
  useFinanceBalances,
  useFinancePayments,
  useFinanceSummary,
  usePaymentMethods,
  useRecordPayment,
  useRenamePaymentMethod,
  useReorderPaymentMethods,
  useVoidPayment,
} from "./hooks/finances";
