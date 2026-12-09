---
name: web-standards
description: Index of vetted local web-platform guides (accessibility, forms, UI components such as dialogs, menus and tabs, modern CSS, front-end security). Use when building or reviewing a form, an overlay or other interactive component, a layout or responsive behaviour, or anything that renders user-provided content, and you need the standard way to do it.
---

# Web standards reference

Local copies of selected guides from Google Chrome's `modern-web-guidance` (Apache-2.0), kept in
`.agents/references/web-standards/`. Open only the guide you need; do not read the whole folder.

## Precedence

Qrew's own rules win. When a guide disagrees with `.agents/rules/ui-design-standards.md`, the
`src/theme` tokens or a primitive in `src/components/ui/`, follow Qrew's rule and use the guide
only for the parts that do not conflict. Never build a custom dialog, menu, select or tooltip from
a guide when a primitive exists; improve the primitive instead (through an issue).

## Safety

- These are documents only. Nothing here is run.
- Some code samples mention installing polyfills (`npm install …`). Never add a package because a
  guide mentions it; a new dependency needs its own issue and approval.
- A guide that says "(guide not included in this copy)" refers to an upstream guide we did not
  keep. Do not fetch it from the internet; ask instead.

## Guides

### accessibility

- `accessibility` — Accessibility Coding Guidelines: `.agents/references/web-standards/accessibility/accessibility.md`
- `accessible-error-announcement` — Accessible Error Announcement: `.agents/references/web-standards/accessibility/accessible-error-announcement.md`
- `accessible-generated-content` — Accessible generated content: `.agents/references/web-standards/accessibility/accessible-generated-content.md`
- `respect-os-text-scale` — Respect Operating System Text Scale: `.agents/references/web-standards/accessibility/respect-os-text-scale.md`

### forms

- `animated-select-picker` — Animated Select Picker: `.agents/references/web-standards/forms/animated-select-picker.md`
- `autofill-address-form` — Build an address form that follows best practice: `.agents/references/web-standards/forms/autofill-address-form.md`
- `autofill-highlight-inputs` — Customize the styling of autofilled form fields: `.agents/references/web-standards/forms/autofill-highlight-inputs.md`
- `autofill-payment-form` — Build a payment form that follows best practice: `.agents/references/web-standards/forms/autofill-payment-form.md`
- `autofill-sign-in-form` — Build a sign-in form that follows best practice: `.agents/references/web-standards/forms/autofill-sign-in-form.md`
- `autofill-sign-up-form` — Build a sign-up form that follows best practice: `.agents/references/web-standards/forms/autofill-sign-up-form.md`
- `brand-consistent-forms` — Brand-Consistent Forms: `.agents/references/web-standards/forms/brand-consistent-forms.md`
- `branded-select-styling` — Branded Select Styling: `.agents/references/web-standards/forms/branded-select-styling.md`
- `custom-select-picker-layouts` — Custom Select Picker Layouts: `.agents/references/web-standards/forms/custom-select-picker-layouts.md`
- `form-fields-automatically-fit-contents` — Form Fields Automatically Fit Contents: `.agents/references/web-standards/forms/form-fields-automatically-fit-contents.md`
- `forms` — Forms: `.agents/references/web-standards/forms/forms.md`
- `ime-safe-enter-submit` — IME-safe enter-to-submit: `.agents/references/web-standards/forms/ime-safe-enter-submit.md`
- `required-field-feedback` — Required Field Feedback: `.agents/references/web-standards/forms/required-field-feedback.md`
- `rich-media-picker` — Rich Media Picker (Customizable Select): `.agents/references/web-standards/forms/rich-media-picker.md`
- `select-menu-interaction` — Select Menu Interaction: `.agents/references/web-standards/forms/select-menu-interaction.md`
- `slider` — Brand-Consistent Range Slider: `.agents/references/web-standards/forms/slider.md`
- `sms-otp-form` — SMS OTP form verification: `.agents/references/web-standards/forms/sms-otp-form.md`
- `switch` — Build Accessible Switch Controls: `.agents/references/web-standards/forms/switch.md`
- `validate-input-after-interaction` — Validate Input After Interaction: `.agents/references/web-standards/forms/validate-input-after-interaction.md`

### ui-components

- `accordion` — Accordion: `.agents/references/web-standards/ui-components/accordion.md`
- `app-menus` — Build an application menu bar: `.agents/references/web-standards/ui-components/app-menus.md`
- `breadcrumbs` — Build breadcrumbs: `.agents/references/web-standards/ui-components/breadcrumbs.md`
- `card` — Build a Card: `.agents/references/web-standards/ui-components/card.md`
- `carousel` — Build a carousel: `.agents/references/web-standards/ui-components/carousel.md`
- `checkbox` — Styling Checkboxes: `.agents/references/web-standards/ui-components/checkbox.md`
- `context-menu` — Context Menu: `.agents/references/web-standards/ui-components/context-menu.md`
- `copy-button` — Copy button: `.agents/references/web-standards/ui-components/copy-button.md`
- `dark-mode-toggle` — Dark mode toggles: `.agents/references/web-standards/ui-components/dark-mode-toggle.md`
- `dialog` — Dialog: `.agents/references/web-standards/ui-components/dialog.md`
- `hovercard` — Build an interactive hovercard: `.agents/references/web-standards/ui-components/hovercard.md`
- `menu` — Build a popup menu: `.agents/references/web-standards/ui-components/menu.md`
- `navbar` — Responsive Site Navigation: `.agents/references/web-standards/ui-components/navbar.md`
- `navigation-drawer` — Navigation Drawer: `.agents/references/web-standards/ui-components/navigation-drawer.md`
- `persistent-app-tours` — Creating Persistent App Tours: `.agents/references/web-standards/ui-components/persistent-app-tours.md`
- `persistent-toast-notifications` — Creating Toast Notifications: `.agents/references/web-standards/ui-components/persistent-toast-notifications.md`
- `progress-ring` — Progress ring: `.agents/references/web-standards/ui-components/progress-ring.md`
- `progress` — Build a Styled Progress Bar: `.agents/references/web-standards/ui-components/progress.md`
- `scrollspy` — Build a Scrollspy Navigation: `.agents/references/web-standards/ui-components/scrollspy.md`
- `spinner` — Loading spinner: `.agents/references/web-standards/ui-components/spinner.md`
- `stack-drill-down` — Stack Drill Down: `.agents/references/web-standards/ui-components/stack-drill-down.md`
- `tabs` — Tabbed interfaces: `.agents/references/web-standards/ui-components/tabs.md`
- `toolbar` — Build a toolbar: `.agents/references/web-standards/ui-components/toolbar.md`

### css

- `animate-to-intrinsic-sizes` — Animate to Intrinsic Sizes: `.agents/references/web-standards/css/animate-to-intrinsic-sizes.md`
- `atrule-support-conditionals` — Conditionally Apply CSS Based on At-Rule Support: `.agents/references/web-standards/css/atrule-support-conditionals.md`
- `calculate-with-intrinsic-sizes` — Calculate With Intrinsic Sizes: `.agents/references/web-standards/css/calculate-with-intrinsic-sizes.md`
- `child-state-based-styling` — Child State Based Styling: `.agents/references/web-standards/css/child-state-based-styling.md`
- `content-based-styling` — Content Based Styling: `.agents/references/web-standards/css/content-based-styling.md`
- `css-layout` — CSS Layouts and Responsive Design: `.agents/references/web-standards/css/css-layout.md`
- `css` — CSS: Modern Architecture: `.agents/references/web-standards/css/css.md`
- `design-token-reactivity` — Design Token Reactivity: `.agents/references/web-standards/css/design-token-reactivity.md`
- `dynamic-sibling-styling` — Styling siblings based on count and index: `.agents/references/web-standards/css/dynamic-sibling-styling.md`
- `fluid-scaling` — Fluid Scaling: `.agents/references/web-standards/css/fluid-scaling.md`
- `individual-transform-properties` — Individual Transform Properties: `.agents/references/web-standards/css/individual-transform-properties.md`
- `overflow-clipping-control` — Overflow Clipping Control: `.agents/references/web-standards/css/overflow-clipping-control.md`
- `reduce-style-repetition` — Reduce Style Repetition with CSS Functions: `.agents/references/web-standards/css/reduce-style-repetition.md`
- `responsive-design` — Responsive design: `.agents/references/web-standards/css/responsive-design.md`
- `selector-atrule-combinations` — Selector & @-rule Combinations: `.agents/references/web-standards/css/selector-atrule-combinations.md`
- `size-aware-styling` — Size Aware Styling: `.agents/references/web-standards/css/size-aware-styling.md`
- `style-parent-with-has` — Style a Form Group When a Field Is Invalid with :has(): `.agents/references/web-standards/css/style-parent-with-has.md`
- `usage-aware-component-variations` — Semantic Component Adaptation: `.agents/references/web-standards/css/usage-aware-component-variations.md`

### security

- `client-side-encryption` — Encrypt data client-side with WebCrypto: `.agents/references/web-standards/security/client-side-encryption.md`
- `digital-signatures` — Sign and verify data with WebCrypto: `.agents/references/web-standards/security/digital-signatures.md`
- `local-network-access` — Local Network Access: `.agents/references/web-standards/security/local-network-access.md`
- `passkey-authentication` — Passkey Authentication: `.agents/references/web-standards/security/passkey-authentication.md`
- `passkey-conditional-create` — Passkey Conditional Create (Post-Login Promotion): `.agents/references/web-standards/security/passkey-conditional-create.md`
- `passkey-management` — Passkey Management: `.agents/references/web-standards/security/passkey-management.md`
- `passkey-reauthentication` — Passkey Reauthentication: `.agents/references/web-standards/security/passkey-reauthentication.md`
- `passkey-registration` — Passkey Registration: `.agents/references/web-standards/security/passkey-registration.md`
- `passkeys` — Passkeys Orientation: `.agents/references/web-standards/security/passkeys.md`
- `quick-sign-ins` — Quick sign-ins with immediate UI mode: `.agents/references/web-standards/security/quick-sign-ins.md`
- `restrict-outbound-connections` — Restrict outbound network connections with Connection Allowlists: `.agents/references/web-standards/security/restrict-outbound-connections.md`
- `sanitize-untrusted-html` — Sanitizing Untrusted HTML: `.agents/references/web-standards/security/sanitize-untrusted-html.md`
- `secure-external-subresources` — Secure external subresources with Subresource Integrity, CORS, and Referrer Policy: `.agents/references/web-standards/security/secure-external-subresources.md`
- `security` — Web Security: `.agents/references/web-standards/security/security.md`
- `trusted-types` — Prevent DOM-based XSS attacks with Trusted Types: `.agents/references/web-standards/security/trusted-types.md`
- `validate-origins` — Compare and validate web origins and sites: `.agents/references/web-standards/security/validate-origins.md`
- `verify-email-ownership` — Verify email address ownership: `.agents/references/web-standards/security/verify-email-ownership.md`

