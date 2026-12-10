# ORYN assistant setup

## Local development

1. Copy `.env.example` to `.env`.
2. Add a Gemini API key to `GEMINI_API_KEY`. Optional fallback providers can be configured with `GROQ_API_KEY` and `OPENROUTER_API_KEY`.
3. Start the API in one terminal with `bun run dev:server`.
4. Start Vite in another terminal with `bun run dev`. Vite proxies `/api` and `/health` to port 10000.

The server reads the Firebase Web API key from `firebase-applet-config.json` unless `FIREBASE_API_KEY` is explicitly provided. The key is used only for Firebase Identity Toolkit token validation. It is not an AI provider secret.

## Deployment

The repository includes a Render Blueprint and Dockerfile. Create a Render service from `render.yaml`, then provide the secret environment variables in the Render dashboard:

- `GEMINI_API_KEY` — primary provider.
- `GROQ_API_KEY` — optional OpenAI-compatible fallback.
- `OPENROUTER_API_KEY` — optional final fallback.
- `APP_URL` — public service URL, used as OpenRouter request metadata.

The server tries configured providers in order: Gemini, Groq, then OpenRouter. A provider is skipped when its key is absent. Free-tier availability, model names and rate limits are controlled by the provider and may change.

## Privacy and safety

- The assistant endpoint requires a valid Firebase ID token and a verified email.
- Requests are rate-limited per authenticated user.
- AI keys stay on the server; do not add provider keys to `VITE_*` variables or client code.
- Workspace context sharing is off by default. Enable it in Settings only if you want workspace records included with assistant prompts.
- Prompts, tokens and workspace content are not written to server logs.
- The assistant currently provides advice and dictation-based chat. It cannot create, edit, delete or schedule workspace records. Voice input is transcription only.
- Assistant chat history is saved locally per Firebase UID in this browser. It is not synchronized across devices or stored in Firestore yet.
- Supported direct task commands: `add task: ...`, `remind me to ...`, `study session: ...`, and `mark done: ...`. Voice dictation can enter these commands; they execute only after you submit them.
