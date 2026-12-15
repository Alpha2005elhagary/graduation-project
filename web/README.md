<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/8a787c39-70a0-4c77-b554-c64fed2a8b55

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## AgentMail (coach inbox)

The server gives the AI coach its own email inbox with the AgentMail SDK.
Set these values in `.env.local` (see `.env.example`):

| Variable | Required | Purpose |
|---|---|---|
| `AGENTMAIL_API_KEY` | yes | API key from console.agentmail.to (`am_...`). Read from the environment by `agentmail.ts`. |
| `AGENTMAIL_WEBHOOK_SECRET` | for replies | `whsec_...` signing secret of the webhook you register for this app. |

Endpoints served by `server.ts`:

- `GET /api/agent/email/inbox` - creates the coach inbox on first call and returns its address.
- `POST /api/agent/email/send` - sends a message, or replies when `replyToMessageId` is set.
- `POST /api/agent/email/webhook` - receives `message.received` events, checks the Svix
  signature, and answers the sender in the same thread.

Register the webhook in the AgentMail console with the URL `<your public URL>/api/agent/email/webhook`
and copy its signing secret to `AGENTMAIL_WEBHOOK_SECRET`. Without an API key the endpoints
answer `503`; the rest of the app keeps working.

## Browserless (managed browser for Playwright)

The `browserless` project in `playwright.config.ts` connects over CDP to a
managed browser at Browserless instead of a local one. It runs the example in
`e2e/browserless.spec.ts`, which opens `https://example.com/` and checks the
page title.

| Variable | Required | Purpose |
|---|---|---|
| `BROWSERLESS_TOKEN` | yes | API token from <https://browserless.io/account/>. Read from the environment by `playwright.config.ts`. |

Set it in `.env.local` (see `.env.example`) or in the shell, then run:

```bash
cd web
BROWSERLESS_TOKEN=... npm run test:e2e:browserless
```

Without the token the example is skipped. `npm run test:e2e` keeps running the
app suite on a local browser, because that suite opens `127.0.0.1:5080`, which a
cloud browser cannot reach. For another region, change `browserlessEndpoint` in
`playwright.config.ts` (EU: `wss://production-lon.browserless.io`).
