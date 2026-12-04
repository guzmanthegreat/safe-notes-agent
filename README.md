# Safe Notes Agent

A deliberately small AI agent for CS4680 Assignment 4. The user writes a natural-language request in a web UI. Google's Gemini API converts it into a structured, allowlisted action, and the app stores each user's notes privately in Cloud Firestore.

## What it demonstrates

- **LLM integration:** Google Gemini Developer API with structured JSON output and automatic retries for rate limits/server errors.
- **Action interpreter/executor:** create, add to, replace, read, list, and delete notes; calculate arithmetic; or return a plain response.
- **Web UI:** natural-language input, example prompts, progress, action name, result, and errors.
- **Persistence:** Cloud Firestore keeps notes after deployments and synchronizes the sidebar with every change.
- **Safety:** anonymous Firebase Authentication, owner-only Firestore rules, no arbitrary commands, safe filenames, a strict action schema, delete confirmation, input limits, and action logs.
- **Prompt engineering:** role, constrained action vocabulary, field rules, safe fallbacks, and schema-constrained output.

## Run locally

1. Install Node.js 20 or newer.
2. Create a free Gemini API key at <https://aistudio.google.com/apikey>.
3. Copy `.env.example` to `.env` and add the Gemini API key.
4. Load it and start:

   ```bash
   set -a
   source .env
   set +a
   npm start
   ```

5. Open <http://localhost:3000>.

Run the automated safety tests with `npm test`.

## Firebase setup

The app is configured for the Firebase project `automate-9aa60`. In Firebase Console:

1. Enable **Authentication > Sign-in method > Anonymous**.
2. Create a **Cloud Firestore Standard** database.
3. Open **Firestore Database > Rules**, paste the contents of `firestore.rules`, and click **Publish**.

Notes are stored under `users/{anonymousUserId}/notes`. The anonymous sign-in is remembered by that browser, so its notes remain available when it returns. Clearing browser site data creates a new anonymous user.
