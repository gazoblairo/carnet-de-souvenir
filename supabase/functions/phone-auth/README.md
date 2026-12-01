# phone-auth

Public Edge Function endpoint for phone and password registration and login. It accepts `POST` JSON requests:

```json
{"action":"signup","phone":"+22890123456","password":"a-long-password"}
```

Use `"action":"login"` for sign-in. Phone numbers must be E.164. A successful response contains the normal Supabase Auth session fields; pass `access_token` as a bearer token to Supabase APIs and persist/refresh the session using the client application's normal Supabase Auth session handling.

## Server secrets

Configure these Edge Function secrets before deploying:

- `PHONE_AUTH_ALLOWED_ORIGIN`: exact HTTPS origin allowed to call the function (for example `https://app.example.com`).
- `PHONE_AUTH_EMAIL_DOMAIN`: a domain accepted by Supabase Auth's email validator, e.g. `auth.example.com`. It is only used to construct non-deliverable synthetic addresses; no email is sent.
- `PHONE_AUTH_HMAC_SECRET`: a random secret of at least 32 bytes, used as the HMAC-SHA-256 key for deriving the synthetic email local part. Keep it stable; changing it makes existing phone accounts unreachable through this function.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`: Supabase project values. The service role key is read only inside this server function and must never be returned to a caller or placed in frontend code.

Deploy this endpoint with JWT verification disabled because signup and login happen before a user has a session (`supabase functions deploy phone-auth --no-verify-jwt`). The function itself checks the configured browser origin and only returns a user's own Supabase Auth session after password verification. Origin checks are a browser boundary, not a substitute for rate limiting: configure gateway-level rate limits for this public endpoint before production use.

Supabase Auth stores and hashes the password. This function does not write passwords or phone numbers to a custom table, and it does not invoke email or SMS delivery. The phone is converted to an HMAC-derived synthetic email server-side; the raw phone number is not stored by this function. This endpoint is independent of the existing `webauthn` function and makes no changes to its files or database tables.
