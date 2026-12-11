# KOLEKT server

Express + MongoDB, MVC. Build steps so far: auth and profile, groups (create, join with owner approval, members, custom split), and Paystack payments with the webhook.

## Run it

```bash
cd server
npm install
cp .env.example .env     # then fill in MONGODB_URI and JWT_SECRET
npm run dev
```

API base: `http://localhost:5000/api/v1`

## Try it (cookie session)

```bash
# health
curl localhost:5000/api/v1/health

# sign up (stores the session cookie in cookies.txt)
curl -i -c cookies.txt -X POST localhost:5000/api/v1/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Adaeze Okafor","email":"adaeze@kolekt.app","phone":"+2348031234567","password":"longenough1","confirmPassword":"longenough1","acceptedTerms":true}'

# who am I (sends the cookie)
curl -b cookies.txt localhost:5000/api/v1/auth/me

# log in with email or phone
curl -c cookies.txt -X POST localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"identifier":"adaeze@kolekt.app","password":"longenough1"}'

# update profile
curl -b cookies.txt -X PATCH localhost:5000/api/v1/users/me \
  -H "Content-Type: application/json" \
  -d '{"preferredCurrency":"GHS"}'

# log out
curl -b cookies.txt -c cookies.txt -X POST localhost:5000/api/v1/auth/logout
```

In Postman, cookies are kept automatically after signup or login.

## Routes in this step

| Method | Path | Auth |
|---|---|---|
| GET | `/health` | no |
| POST | `/auth/signup` | no |
| POST | `/auth/login` | no |
| POST | `/auth/logout` | no |
| GET | `/auth/me` | yes |
| GET | `/users/me` | yes |
| PATCH | `/users/me` | yes |
| PATCH | `/users/me/password` | yes |
| POST | `/groups` | yes (multipart, optional `image`) |
| GET | `/groups` | yes |
| GET | `/groups/:id` | approved member |
| PATCH | `/groups/:id` | owner |
| POST | `/groups/join` | yes |
| GET | `/groups/:id/join-requests` | owner |
| PATCH | `/groups/:id/members/:memberId` | owner |
| GET | `/groups/:id/members` | approved member |
| DELETE | `/groups/:id/members/me` | yes |
| PUT | `/groups/:id/split` | owner |
| POST | `/groups/:id/payments` | approved member |
| GET | `/payments/:reference` | the person who paid |
| GET | `/transactions` | yes |
| POST | `/webhooks/payments` | Paystack only (signature checked) |

## Groups, quick tour

```bash
# create a group (multipart so an image can be attached; leave out -F image=... to skip it)
curl -b cookies.txt -X POST localhost:5000/api/v1/groups \
  -F name="Lagos Tech Summit Trip" -F category=trips_events -F currency=NGN \
  -F targetAmount=50000000 -F splitMode=equal -F plannedMembers=20 \
  -F startDate=2026-12-15 -F deadline=2027-03-01 -F frequency=monthly \
  -F image=@photo.jpg

# my groups, one group
curl -b cookies.txt "localhost:5000/api/v1/groups?role=owner"
curl -b cookies.txt localhost:5000/api/v1/groups/<groupId>

# a second user joins by code, then the owner approves
curl -b cookies2.txt -X POST localhost:5000/api/v1/groups/join \
  -H "Content-Type: application/json" -d '{"code":"KLK-8F2Q7M"}'
curl -b cookies.txt localhost:5000/api/v1/groups/<groupId>/join-requests
curl -b cookies.txt -X PATCH localhost:5000/api/v1/groups/<groupId>/members/<membershipId> \
  -H "Content-Type: application/json" -d '{"status":"approved"}'

# custom split (group created with splitMode=custom): every approved member, amounts add up to the target
curl -b cookies.txt -X PUT localhost:5000/api/v1/groups/<groupId>/split \
  -H "Content-Type: application/json" \
  -d '{"memberAmounts":[{"userId":"<id1>","amount":30000000},{"userId":"<id2>","amount":20000000}]}'
```

Use a separate cookie file (`cookies2.txt`) for the second user.

## Group rules worth knowing

- Amounts are integers in minor units. `perMemberAmount` for an equal split is the target divided by `plannedMembers`, rounded up.
- Joining creates a `pending` membership. The owner approves or rejects it. A rejected request can't be re-sent, but the owner can still approve it later.
- An equal-split group stops approving members once `plannedMembers` is reached (`409 GROUP_FULL`).
- `currency`, `targetAmount`, `splitMode` and `plannedMembers` can't be changed after creation.
- Custom split: after anyone new is approved, the owner has to send the split again so it covers every approved member.
- `GET /groups` takes `role=owner|member`, `status=approved|pending` (default `approved`), `page` and `limit`, and returns `{ groups, pagination }`. Each group carries `membershipStatus`.
- Leaving deletes the membership. The owner can't leave. A pending request can be cancelled the same way.
- Images: JPG, PNG, WebP or GIF up to 5 MB, stored on Cloudinary. Without the `CLOUDINARY_*` variables, creating a group with an image fails with `503 UPLOAD_UNAVAILABLE`.

## Payments (Paystack)

### How a payment flows

1. The frontend calls `POST /groups/:id/payments` with `{ amount, method }` (amount in minor units, method one of `card`, `bank_transfer`, `ussd`, `mobile_money`).
2. The server records a `pending` transaction and asks Paystack to start checkout. The response is `{ transaction, reference, checkoutUrl }`. The frontend sends the customer to `checkoutUrl`.
3. The customer pays on Paystack's page and is redirected to `PAYMENT_CALLBACK_URL?reference=...`. That page must call `GET /payments/:reference`. Being redirected back does not prove payment, so this call asks Paystack for the real status.
4. Paystack also calls `POST /webhooks/payments` (`charge.success`). The server checks the signature, re-verifies with Paystack, and only then marks the transaction `success` and updates the group's `collectedAmount` and the member's `amountPaid`.

Either path can finish the job first, and running both is harmless. The totals are recalculated from successful transactions, not incremented.

### Rules

- A member can pay in parts, up to what they still owe (`amountDue` minus what they've paid). Open checkouts started in the last 30 minutes count toward that, so two open checkouts can't overpay.
- On a custom-split group, nothing can be paid until the owner has set the split (`409`).
- A payment that comes back with a different amount or currency than requested is never credited. It's marked `failed` with a reason and logged as `PAYMENT MISMATCH` so you can check it by hand.
- The customer abandoning checkout leaves the transaction `pending`. It is only marked `failed` when Paystack says it failed.

### Set it up

1. Add `PAYSTACK_SECRET_KEY` (test key first) and `PAYMENT_CALLBACK_URL` to `.env`.
2. On the Paystack dashboard (Developers, API configuration) set the webhook URL to `https://<your-api-domain>/api/v1/webhooks/payments`. Test and live have separate settings.
3. Generate a webhook signing secret there and put it in `PAYSTACK_WEBHOOK_SECRET` (starts with `whsec_`). Without it the server falls back to Paystack's older `X-Paystack-Signature` header, which still works with the secret key.
4. Paystack can't reach `localhost`. To test the webhook locally, run a tunnel such as ngrok and use its https URL as the test webhook URL.
5. Optional: allow only Paystack's webhook IPs (`52.31.139.75`, `52.49.173.169`, `52.214.14.220`) at your host. The signature check does not depend on it.

### Tests

`npm test` runs the checks that need no database or Paystack account: webhook signatures (new and older header, wrong secret, tampered body, old timestamp, secret rotation), how Paystack's answers are interpreted, the requests sent to Paystack (against a local mock), and the payment validators.

## Notes

- Phone numbers must be in international format (`+234...`). Spaces and dashes are stripped.
- Session lives in an `httpOnly` cookie named `kolekt_token`. The frontend must send `credentials: 'include'`.
- If the frontend and API are on different domains, set `COOKIE_SAME_SITE=none` (needs HTTPS) and put the exact frontend origin in `CLIENT_ORIGIN`.
- Wrong login returns `401 INVALID_CREDENTIALS` and does not say whether the email or the password was wrong.
- Not built yet: forgot/reset password (needs the email service), notifications (join requests, payment confirmations), dashboard summary, chat.
