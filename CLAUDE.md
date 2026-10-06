# CLAUDE.md

This file provides guidance to Claude Code when working with this repository.

**General Instructions**: See `~/.claude-instructions.md` for git workflow, versioning, and general coding conventions that apply to all Pedro Díaz's personal projects.

## Project Overview

This is a serverless API microservice that powers the AI chatbot on Pedro Díaz's portfolio website. It uses the DeepSeek API to provide intelligent responses about Pedro's professional background, skills, and experience.

## Architecture

**Type**: Serverless API (Vercel Functions)
**AI Provider**: DeepSeek API
**Language**: Node.js (ES modules)
**Deployment**: Vercel

### How It Works

1. **Portfolio site** (GitHub Pages) sends user message via fetch
2. **This API** receives the message at `/api/chat` endpoint
3. **DeepSeek AI** processes the message with Pedro's context
4. **API** returns the AI response
5. **Portfolio site** displays response in chat widget

## File Structure

```
cv-chatbot-api/
├── api/
│   ├── chat.js              # Main chat endpoint (DeepSeek + function calling)
│   └── health.js            # Health check endpoint (no quota usage)
├── context/
│   ├── pedro-info.js        # Chatbot instructions; re-exports the generated context
│   └── dogma.generated.js   # GENERATED from the CV base (npm run sync), do not edit
├── scripts/
│   └── sync-dogma.mjs       # CV base (dogma) -> dogma.generated.js
├── lib/
│   └── cors.js              # Centralized CORS configuration
├── .env                     # Environment variables (not in git)
├── .env.example             # Example env file
├── .gitignore              # Git ignore rules
├── package.json            # Dependencies and scripts
├── package-lock.json       # Locked dependency versions
├── vercel.json             # Vercel deployment config
├── CLAUDE.md               # This file
└── README.md               # Setup and usage instructions
```

## Key Files

### api/chat.js
Main API endpoint that:
- Handles POST requests from portfolio site
- Validates input (message length, format)
- Calls DeepSeek API with Pedro's context
- Manages conversation history
- Returns AI-generated responses
- Implements CORS for cross-origin requests
- Error handling for API failures, rate limits, etc.

### context/pedro-info.js
Contains two main exports:
- `pedroContext`: Pedro's skills, experience, and projects. Re-exported from `dogma.generated.js`, which is generated from the CV base. Do not write CV facts here.
- `chatbotInstructions`: Guidelines for how the AI should respond (hand-written)

See "Updating Pedro's Information" below.

### vercel.json
Vercel deployment configuration:
- Defines serverless function routing
- Configures environment variables
- Sets up Node.js runtime

## Development

### Prerequisites
- Node.js 18+ installed
- Vercel CLI installed (`npm i -g vercel`)
- DeepSeek API key (get it at https://platform.deepseek.com/api_keys)

### Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` file:
   ```bash
   cp .env.example .env
   ```

3. Add your DeepSeek API key to `.env`:
   ```
   DEEPSEEK_API_KEY=your_actual_api_key_here
   ```

4. Run development server:
   ```bash
   npm run dev
   ```

5. Test endpoint at: `http://localhost:3000/api/chat`

### Testing the API

Using curl:
```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What are Pedro'\''s main skills?"}'
```

Expected response:
```json
{
  "success": true,
  "response": "Pedro Díaz is a Senior Full-Stack Developer...",
  "timestamp": "2026-01-29T..."
}
```

## Deployment

### Initial Deployment to Vercel

1. Login to Vercel:
   ```bash
   vercel login
   ```

2. Deploy:
   ```bash
   vercel --prod
   ```

3. Add environment variable in Vercel dashboard:
   - Go to: https://vercel.com/your-project/settings/environment-variables
   - Add: `DEEPSEEK_API_KEY` with your API key
   - Select: Production, Preview, Development

4. Your API will be live at: `https://your-project.vercel.app/api/chat`

### Updating Production

After making changes:
```bash
npm run deploy
```

Or simply:
```bash
git push
```
(if you've connected Vercel to your GitHub repository)

## API Usage

### Endpoint
```
POST https://your-project.vercel.app/api/chat
```

### Request Format
```json
{
  "message": "What technologies does Pedro work with?",
  "conversationHistory": [
    {
      "role": "user",
      "content": "Previous user message"
    },
    {
      "role": "assistant",
      "content": "Previous AI response"
    }
  ]
}
```

### Response Format
```json
{
  "success": true,
  "response": "AI-generated response text",
  "timestamp": "2026-01-29T12:34:56.789Z"
}
```

### Error Response
```json
{
  "error": "Error type",
  "message": "Human-readable error message"
}
```

## Security & Best Practices

### Environment Variables
- **NEVER** commit `.env` file
- Store API keys in Vercel environment variables
- Use different keys for development and production

### CORS
- Configured in `lib/cors.js` (centralized, shared across all endpoints)
- **Production origins**: `josepedrodiaz.com`, `www.josepedrodiaz.com`
- **Development**: `localhost:8000` and `localhost:3000` added only when `NODE_ENV !== 'production'`

### Rate Limiting
- DeepSeek applies rate limits per API key — check your DeepSeek dashboard for your current quota
- The lead capture fallback mechanism uses 2 API calls per lead

### Input Validation
- Maximum message length: 500 characters
- Only accepts POST requests
- Validates message format
- `conversationHistory` validated: must be array, max 20 entries, each entry max 2000 chars, extra fields stripped

## Updating Pedro's Information

Pedro's data is NOT edited here. The source of truth is the CV base (the "dogma"), `~/cv/private/<year>/CV-base-ES.yaml`, which lives outside git and has no deploy. `context/dogma.generated.js` is generated from it by `scripts/sync-dogma.mjs` (email, phone and `contacto_por_empresa` are never copied).

When Pedro's information changes:

1. Change it in the dogma (never in `context/`).
2. `cv base` regenerates the CV PDF and runs `npm run sync` here. You can also run `npm run sync` by hand; `npm run check` fails if the generated file is stale.
3. `npm run deploy` runs the sync again and then `vercel --prod`, so a deploy never ships an old context.

The deploy is the one manual step, so there is a guard. `/api/health` returns `context`, the hash of the context the live chatbot was deployed with. `npm run status` compares it with the dogma (0 = matches, 1 = deploy needed, 2 = could not check). It runs at the end of every `cv` command and, through the Claude Code hook `scripts/dogma-hook.sh` (registered in `~/.claude/settings.json`), whenever `CV-base-ES.yaml` is edited from a Claude session. If it says deploy, run `npm run deploy`.

Behaviour rules (tone, lead capture, boundaries) are the only thing hand-written, in `chatbotInstructions` inside `context/pedro-info.js`. Keep CV facts out of it.

## Troubleshooting

### "API key not configured"
- Check `.env` file exists and contains `DEEPSEEK_API_KEY`
- For production: verify environment variable in Vercel dashboard

### "Rate limit exceeded"
- DeepSeek rate limit reached for your API key
- The API returns a friendly "try again" message when saturated
- Don't run many test calls in sequence — burns through quota fast

### CORS errors
- Verify `Access-Control-Allow-Origin` header
- Check portfolio site origin matches CORS config

### "500 Internal Server Error"
- Check Vercel function logs
- Verify DeepSeek API key is valid
- Check for syntax errors in recent changes

## Branch Information

- **Main branch**: `main` (production deployment)
- Vercel auto-deploys from `main` branch

## Future Enhancements

Potential improvements to consider:
- Add response caching for common questions
- Implement conversation memory/sessions
- Add analytics for popular questions
- Support for file attachments (resume, etc.)
- Multi-language support matching portfolio
- Rate limiting per IP address
