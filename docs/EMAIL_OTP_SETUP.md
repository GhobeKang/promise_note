# Email OTP setup

Promise Archive signs in only with a six-digit email OTP. The client calls Supabase
`signInWithOtp` with account creation enabled, then verifies the six digits with
`verifyOtp` using the `email` token type. It does not offer passwords, Magic Links,
or social sign-in.

## Supabase email template

Configure the Supabase **Confirm signup** email template in the selected Supabase
project to include this exact token variable where the six-digit code should appear:

```text
{{ .Token }}
```

This repository does not modify a remote Supabase project or email template. Never
put a received code, access token, refresh token, or service credential in source,
logs, screenshots, or test artifacts.

## Delivery prerequisites

Local OTP QA uses the configured local Supabase mail sink (Mailpit). A production
deployment needs an account-owner-selected SMTP sender, verified sender identity,
and Supabase email rate-limit configuration before user sign-in can be relied on.
