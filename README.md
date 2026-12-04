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
