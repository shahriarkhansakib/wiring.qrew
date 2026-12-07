# Sign in and sign up (`src/features/auth/`)

## What
`/sign-in` (`SignInView`) and `/sign-up` (`SignUpView`).

## How
`demo-credentials.ts` holds the demo personas; the shell's `WorkspaceSwitcherPills` imports it too.

## Why
A way into each demo workspace. There is no real authentication (issue #3).

## Data
Old store (not migrated). `useQrewStore`; credentials are fictional demo values.
