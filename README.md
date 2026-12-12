# Kolekt (frontend, wired to the Kolekt API)

Group money collection: create a group, invite by code, approve members, pay contributions through Paystack, chat in real time.

## Run it
```
npm install
npm run dev        # opens http://localhost:5173  (redirects to the landing page)
```
Or serve the `public/` folder with any static host (Netlify, Vercel). Pages are plain HTML.

## Point it at the backend (one place)
Edit `public/shared/config.js`:
- `apiBase`: deployed API URL ending in `/api/v1`
- `socketUrl`: leave empty unless the Socket.IO server is on a different origin than the API
- `demo`: `'auto'` (default), `'on'`, or `'off'`

Quick override without editing: open any page with `?api=https://your-api/api/v1`.

**Backend must allow this site:** set the backend `CLIENT_ORIGIN` to the exact deployed frontend origin (https, no trailing slash). Login uses an httpOnly cookie, so the API needs HTTPS and `SameSite=None; Secure` cookies when frontend and API are on different domains.

## Demo mode (stage safety net)
If the API cannot be reached, the app switches itself to a built-in demo backend (same endpoints and response shapes; data is kept in the browser). A dark banner shows at the top with:
- Load sample data: fills in groups, members, a join request, a payment and chat
- Reset demo
- Use live API

Force it with `?demo=1`, turn it off with `?demo=0`. The simulated Paystack page lives at `public/shared/mock-paystack.html`.

## Structure
- `public/shared/kolekt.js`: API helper (cookies, errors, money in minor units), session guard, demo backend
- `public/<page>/*.html`: Auth, Dashboard, My Groups, Create Group, Join Group, Group Details (members, approvals, custom split, chat), Payment Checkout, Transactions, Notifications, Profile
- Pages load Tailwind, Lucide and Google Fonts from CDNs, so the presenting machine needs internet.
