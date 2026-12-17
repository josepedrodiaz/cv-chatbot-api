# CV Chatbot API

AI chatbot microservice for Pedro Díaz's portfolio website, powered by DeepSeek AI.

## 🚀 Overview

This serverless API provides an intelligent chatbot that answers questions about Pedro's professional background, skills, and experience. It's designed to be integrated into the portfolio website as a floating chat widget.

## ✨ Features

- 🤖 **AI-Powered**: Uses DeepSeek AI for natural language responses
- ⚡ **Serverless**: Runs on Vercel Functions (free tier)
- 🔒 **Secure**: API keys stored as environment variables
- 🌐 **CORS Enabled**: Ready for cross-origin requests
- 📝 **Conversation History**: Maintains chat context
- 🛡️ **Input Validation**: Rate limiting and message length checks
- 💬 **Professional Tone**: Configured to represent Pedro accurately

## 🏗️ Architecture

```
Portfolio Website (GitHub Pages)
         ↓ fetch('/api/chat')
    CV Chatbot API (Vercel)
         ↓ DeepSeek API call
    DeepSeek AI
         ↓ AI response
    Return to Portfolio
```

## 📋 Prerequisites

- Node.js 18+
- Vercel account (free tier)
- DeepSeek API key ([Get it](https://platform.deepseek.com/api_keys))

## 🔧 Setup

### 1. Clone and Install

```bash
git clone https://github.com/josepedrodiaz/cv-chatbot-api.git
cd cv-chatbot-api
npm install
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and add your DeepSeek API key:
```
DEEPSEEK_API_KEY=your_actual_api_key_here
```

### 3. Run Locally

```bash
npm run dev
```

API will be available at: `http://localhost:3000/api/chat`

### 4. Test the API

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What are Pedro'\''s main skills?"}'
```

## 🚢 Deployment

### Deploy to Vercel

1. Install Vercel CLI:
```bash
npm i -g vercel
```

2. Login:
```bash
vercel login
```

3. Deploy:
```bash
vercel --prod
```

4. Add environment variable in Vercel dashboard:
   - Go to your project settings
   - Add `DEEPSEEK_API_KEY`
   - Apply to Production, Preview, Development

Your API will be live at: `https://your-project.vercel.app/api/chat`

## 📡 API Reference

### POST /api/chat

Send a message to the chatbot.

**Request Body:**
```json
{
  "message": "What technologies does Pedro work with?",
  "conversationHistory": [],
  "tracking": { "fbp": "fb.1...", "fbc": null, "url": "https://www.josepedrodiaz.com/" }
}
```

`tracking` is optional (Meta Conversions API, see below).

**Success Response (200):**
```json
{
  "success": true,
  "response": "Pedro Díaz specializes in WordPress, PHP, Laravel...",
  "timestamp": "2026-01-29T15:30:00.000Z",
  "lead": { "eventId": "…" }
}
```

`lead` only appears when the chatbot saved a lead and Meta tracking is configured.

**Error Response (400/500):**
```json
{
  "error": "Error type",
  "message": "Human-readable error message"
}
```

## 📈 Meta Conversions API (server-side tracking)

When the chatbot saves a lead, the API also sends a **server-side `Lead` event** to Meta's Conversions API. The portfolio also sends **`PageView`** through `/api/event`. Every event is shared with the browser pixel through the same `event_id`, so Meta counts it once.

```
Visitor leaves name + email in the chat
        ↓ DeepSeek calls save_lead
/api/chat → Google Sheets (Apps Script)       ← existing lead capture
          → Meta Conversions API: Lead         ← server event, event_id = X
          → response { lead: { eventId: X } }
        ↓
Widget → fbq('track', 'Lead', {}, { eventID: X })   ← browser event, same id
        ↓
Meta deduplicates the pair (same event_name + event_id)
```

**What is sent** (`lib/meta-capi.js`):

| Field | How |
|---|---|
| `em`, `ph`, `fn`, `ln` | Normalized (lowercase, digits-only phone, etc.) then SHA-256 hashed |
| `client_ip_address`, `client_user_agent` | From the request (`x-forwarded-for`), not hashed |
| `fbp`, `fbc` | `_fbp` / `_fbc` cookies sent by the widget (cross-origin requests can't read them); `fbc` is built from `?fbclid=` when the cookie isn't there yet |
| `event_source_url` | The page URL, accepted only if it is on josepedrodiaz.com |
| `custom_data` | `content_name`, `lead_source` |

**Design choices**

- **Tracking never breaks the chat.** Not configured → no-op. Meta error → logged with the `event_id` and `fbtrace_id`, never with personal data or the token.
- **Awaited inside the function.** Vercel can freeze a function right after it responds, so the call to Meta finishes first (3 s timeout).
- **`/api/event` is public, so it is narrow:** allowlisted events only (`PageView`, `ViewContent`), `event_source_url` must be on the portfolio, well-formed `event_id` only, per-instance rate limit. Leads are never accepted from the browser.
- **Test mode:** set `META_TEST_EVENT_CODE` and events show up only under *Events Manager → Test events*. Remove it to go live.

### Configuration

| Variable | Required | Notes |
|---|---|---|
| `META_PIXEL_ID` | yes | Pixel (dataset) ID |
| `META_CAPI_TOKEN` | yes | Conversions API access token. Vercel env var only, never in code |
| `META_TEST_EVENT_CODE` | no | For testing |
| `META_API_VERSION` | no | Defaults to `v26.0` |

On the site, set `META_PIXEL_ID` in `env.js`; `meta-tracking.js` loads the pixel and sends `PageView`.

### Tests

```bash
npm test   # node --test, no extra dependencies
```

### POST /api/event

```json
{ "event_name": "PageView", "event_id": "uuid", "url": "https://www.josepedrodiaz.com/", "fbp": "fb.1...", "fbc": null }
```

Sent with `navigator.sendBeacon` as `text/plain`, so it needs no CORS preflight. Responds `202`.

## 🔐 Security

- API keys stored in environment variables (never in code)
- Input validation (max 500 characters, conversation history validated and sanitized)
- CORS restricted to `josepedrodiaz.com` and `www.josepedrodiaz.com` in production (localhost only in development)
- Webhook URL guard on lead capture function

## 📝 Updating Information

Pedro's data comes from his CV base (`~/cv/private/<year>/CV-base-ES.yaml`), not from this repo. To update it:

1. Change the CV base. Running `cv base` (or `npm run sync`) regenerates `context/dogma.generated.js`.
2. Deploy: `npm run deploy` (syncs again, then `vercel --prod`).

`npm run check` fails if the generated context is out of date. `npm run status` compares the dogma with the live chatbot (via the `context` hash in `/api/health`) and says if a deploy is pending.

## 🔍 Troubleshooting

**"API key not configured"**
- Check `.env` file exists with valid key
- Verify environment variable in Vercel dashboard

**CORS errors**
- CORS is configured in `lib/cors.js` — production only allows `josepedrodiaz.com`
- Localhost origins are added automatically when `NODE_ENV !== 'production'`

**Rate limit errors**
- DeepSeek applies rate limits per API key — check your DeepSeek dashboard for your current quota
- When saturated, the API returns a friendly "try again" message automatically

## 📦 Project Structure

```
cv-chatbot-api/
├── api/
│   ├── chat.js              # Main chat endpoint (DeepSeek + function calling)
│   ├── event.js             # Meta CAPI beacon for PageView
│   └── health.js            # Health check endpoint
├── context/
│   ├── pedro-info.js        # Chatbot instructions
│   └── dogma.generated.js   # Generated from the CV base, do not edit
├── scripts/
│   └── sync-dogma.mjs       # CV base -> dogma.generated.js
├── lib/
│   ├── cors.js              # Centralized CORS configuration
│   ├── meta-capi.js         # Meta Conversions API client (hashing, dedup, send)
│   └── meta-capi.test.js    # Unit tests (node --test)
├── .env                     # Environment variables (gitignored)
├── .env.example             # Example environment file
├── .gitignore              # Git ignore rules
├── package.json            # Dependencies
├── package-lock.json       # Locked dependency versions
├── vercel.json             # Vercel config
├── CLAUDE.md               # Development guidelines
└── README.md               # This file
```

## 🛠️ Tech Stack

- **Runtime**: Node.js 18+
- **Platform**: Vercel Serverless Functions
- **AI**: DeepSeek API
- **Package Manager**: npm

## 📄 License

MIT

## 👤 Author

**Pedro Díaz**
- Portfolio: [josepedrodiaz.github.io](https://josepedrodiaz.github.io)
- GitHub: [@josepedrodiaz](https://github.com/josepedrodiaz)
- LinkedIn: [josepedrodiaz](https://www.linkedin.com/in/josepedrodiaz)

---

Built with ❤️ using DeepSeek AI
