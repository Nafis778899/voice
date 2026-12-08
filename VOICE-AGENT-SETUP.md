# Smart AI Voice Agent — Setup & Deployment

Your website now includes an interactive **AI Voice Agent** across every page (`voice-agent.js` + `voice-agent.css`, loaded automatically via `app.js`) backed by live **Cal.com API v2** availability checks and direct appointment booking.

## What It Does
- **Two-Way Voice + Text**: Supports browser speech recognition (with real-time microphone audio visualizer and hands-free auto-listen mode), natural voice playback, barge-in interruption, and full typed input fallback.
- **Website Q&A**: Grounded in all Smart AI pages (`pricing`, `services`, `ai-voice-agents`, `ai-chat-agents`, `website-design`, `workflow-automation`, `seo-services`, `aeo-services`, `geo-services`, `faq`, `contact`, `about`, `terms`).
- **Live Cal.com Booking**:
  - Checks real open 30-minute slots from your Cal.com event (`https://cal.com/sam-sammy-p72wxp/30min`, `eventTypeId: 2715371`).
  - Lets visitors pick a date/time by voice or by tapping live slot chips, enter or speak their name & email, and creates a real confirmed Cal.com booking (`POST /api/book` -> Cal.com API v2 `/v2/bookings`).
  - Keeps your `CAL_API_KEY` **strictly server-side** (never exposed in browser JavaScript).

## Run Locally
```bash
npm start
```
Then open `http://localhost:3000`.

Your `.env` file is pre-configured locally (and listed in `.gitignore` so it is never committed publicly).

## Deploy to Cloudflare Pages
This repo includes native **Cloudflare Pages Functions** in `functions/api/`:
- `functions/api/agent.js` (`POST /api/agent`)
- `functions/api/availability.js` (`GET /api/availability`)
- `functions/api/book.js` (`POST /api/book`)
- `functions/api/tts.js` (`POST /api/tts`)
- `functions/api/health.js` (`GET /api/health`)

In **Cloudflare Pages → Settings → Environment variables**, add:
- `CAL_API_KEY` = your Cal.com API key (`cal_live_...`) as a Secret
- `CAL_EVENT_TYPE_ID` = `2715371`
- `CAL_BOOKING_URL` = `https://cal.com/sam-sammy-p72wxp/30min`
- `CAL_TIMEZONE` = `America/Toronto`

### Optional Upgrades (Zero Code Changes)
- **Frontier LLM conversation & tool-calling**: Add `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env` / Cloudflare Pages env vars. Without one, the built-in Smart AI Knowledge & Booking Engine runs automatically.
- **Studio Neural Voice (TTS)**: Add `ELEVENLABS_API_KEY` (and optional `ELEVENLABS_VOICE_ID`) or `OPENAI_API_KEY` to upgrade from browser speech synthesis to studio neural audio.
