# Forge — Guided Workout Log

I built Forge because I was tired of opening a spreadsheet at the gym and typing every rep and weight into tiny cells. I wanted something that felt natural on my phone: choose the workout, follow each exercise, tap in the result, and keep moving.

Forge gives me that simpler experience without making me give up the workout history I already keep in Google Sheets. It also puts an exercise demo, a quick coaching cue, and a rest timer beside each set. When the workout is over, it compares the session with my previous performance and suggests how I can push a little further next time.

**Live site:** [Open Forge](https://forge-workout-log.z-hangtian.chatgpt.site)

![Forge workout home screen](forge-home-iphone-17-pro.png)

## Why I made it

My spreadsheet was useful for storing data, but it was never designed to guide a workout. Logging sets interrupted the session, looking up exercise form meant switching apps, and the numbers did not tell me what to do next.

Forge turns that same information into a focused workout flow. Google Sheets stays in the background as my source of truth while the site handles the experience I actually want in the gym.

## What Forge does

- Guides permitted Site visitors through a live seven-day Google Sheets program.
- Shows the private four-day strength and six-day glute programs only when the connected account is `zhanhangsky@gmail.com`; their Sheet IDs are delivered by an owner-guarded server endpoint and never embedded in the public client.
- Finds `Workout Monday` through `Workout Sunday` in Google Drive and reads each latest `Week N` tab dynamically.
- Converts an approved user's workout PDF into a seven-day Forge plan and stores the source PDF, Plan Notes, and generated workout-day Sheets in a named Google Drive folder.
- Reuses the root `Forge` folder automatically or creates it when missing; rest and cardio days remain in Plan Notes instead of becoming workout Sheets.
- Publishes incomplete conversions with visible review warnings so the user can finish or correct the plan directly in Google Drive.
- Starts sheet-driven sessions with the linked warm-up video, then shows each exercise’s linked YouTube demonstration and coaching cue.
- Records reps and load with large, phone-friendly controls, then saves cardio completion and session notes.
- Saves every set directly to the connected Google Sheet.
- Remembers an active workout so I can leave and continue later.
- Lets me revisit and correct sets I have already logged.
- Runs the appropriate rest timer after each set.
- Compares training volume with previous results.
- Suggests when to add weight, add a rep, or stay with the current load.

![Forge exercise logging screen](forge-workout-expanded-iphone-17-pro.png)

## How it works

1. Connect a Google account on this browser or device.
2. Pick a workout day loaded from that account's Google Drive.
3. Follow the exercise demo and coaching cue.
4. Log each set; Forge writes it to Google Sheets immediately.
5. Review the session summary and progression suggestion.

## Built with

- React and TypeScript
- vinext and Vite
- Cloudflare Workers and D1
- Drizzle ORM
- Google OAuth and the Google Sheets API
- OpenAI Sites hosting

## Run it locally

### Requirements

- Node.js 22.13 or newer
- A Google OAuth client with Google Sheets access

Install the dependencies and start the lightweight local UI preview:

```bash
npm install
npm run dev
```

Open the localhost URL printed by Vite. The preview uses sample data, the actual Forge UI and CSS, and mock API responses. It does not need secrets, connect to Google, or start Cloudflare. Use `?preview=weekly7&owner=1` to start on the Workout tab, or `?device=iphone17pro` for a 402px-wide phone viewport.

For real backend integration development, run `npm run dev:worker`. Forge expects these runtime values for its Google connection and PDF conversion:

```text
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GOOGLE_TOKEN_ENCRYPTION_KEY
OPENAI_API_KEY
OPENAI_WORKOUT_IMPORT_MODEL
```

The encryption key must be a base64-encoded AES key. `OPENAI_WORKOUT_IMPORT_MODEL` defaults to `gpt-6.3-astra`. The Google OAuth client also needs the app's `/api/google/callback` URL registered as an authorized redirect URI. Keep the Site visitor list private. Apply the Drizzle migrations through 0004_google_access before enabling sign-in. The existing owner account is always approved. After signing in, open the **Owner** tab after **Check-in** to add exact Google addresses or remove them and disconnect their saved devices. Site invitations and Google OAuth test users are managed separately. Adding an address here sends no invitation.

Forge first requests identity and verified email. Only approved accounts proceed to Drive and Sheets consent. The same email must complete both steps. The privacy page is outside this Google check, but Site hosting permissions still apply to every path.

## Useful commands

```bash
npm run dev          # Start the local UI-only preview
npm run dev:worker   # Start the full Cloudflare development runtime
npm run build        # Create a production build
npm test             # Build and run the rendered-page tests
npm run lint         # Check the codebase
npm run db:generate  # Generate migrations after schema changes
```

## Privacy

Forge uses Google access only to identify the connected account and read, create, or update its workout files. PDF imports are sent to OpenAI for structured workout extraction, while the original PDF and generated results are stored in the user's Google Drive. Each browser connects separately using an HttpOnly device cookie; Google authorization tokens are encrypted in server-side storage and never placed in browser storage. See the [privacy policy](https://forgeworkout.ca/privacy) for details.
