# LLM-Last-Day_Luzern

A small chat app: one page, one backend file, one database table. Built with Next.js, TypeScript and PostgreSQL.

| File | What it is |
| --- | --- |
| `app/page.tsx` | The frontend: the page you see |
| `app/api/chat/route.ts` | The backend: saves the chats and asks the model |
| `prompt.md` | What the bot is and how it answers |
| `docker-compose.yml` | Starts the app and its database on your laptop, with Docker |
| `package.json` | The libraries, and the version of the app |
| `Dockerfile` | The recipe for the package |
| `.github/workflows/` | The pipeline: checks for a pull request |

## Settings

| Setting | Value |
| --- | --- |
| `DATABASE_URL` | The address of your database. Your host gives it to you |
| `LLM_BASE_URL` | Where the model runs. On your laptop: Ollama. Online: from your lecturer, without a slash at the end |
| `LLM_API_KEY` | On your laptop: any word. Online: the real key from your lecturer, only on your host, never in Git |
| `LLM_MODEL` | On your laptop: a model from `ollama ls`. Online: from your lecturer |
| `ACCESS_CODE` | A code that your group chooses. Everyone who wants to chat needs it |

## Run it on your laptop with npm

Install [Node.js 26](https://nodejs.org) and [Ollama](https://ollama.com/download), and start Ollama. Docker is not needed. Open a terminal in this folder:

```powershell
ollama pull qwen3.5:0.8b
Copy-Item .env.example .env
npm install
npm run dev
```

On macOS or Linux, use `cp .env.example .env` instead of `Copy-Item`. If you already have a `.env`, keep it and check its settings rather than overwriting it. For the local database, set `DATABASE_URL=postgres://chat:chat@127.0.0.1:5433/chat`.

Open http://localhost:3000. The access code from `.env.example` is `change-me`. Stop the app with `Ctrl` + `C`. The included [PGlite](https://pglite.dev) database stores chats in `.data`; start only one copy of the app at a time. When you stop it, it may print an error.

## Run with Docker

To run the app and PostgreSQL in Docker, start Docker Desktop and run `docker compose up --build`. To run only PostgreSQL in Docker, run `docker compose up -d db`, then `npm install` and `npm run dev:postgres`. Both ways also need `.env` and Ollama as described above.

Stop Docker with `docker compose down` before starting the local PGlite database: both use port 5433. Docker's database and `.data` are separate, so chats do not automatically move between them.

## Deploy on Vercel

The local database at `127.0.0.1:5433` and Ollama on your laptop are not accessible from Vercel. Create a hosted PostgreSQL database, for example through Vercel's Storage integration, and set its connection URL as `DATABASE_URL` in the Vercel project settings. Use a remotely accessible model provider for `LLM_BASE_URL`, `LLM_MODEL` and `LLM_API_KEY`, and set your chosen `ACCESS_CODE` there too. Do not copy the local `.env` values into Vercel.

Apply the settings to the deployment environment you use (Production or Preview), then redeploy. A `401` means the access code does not match that deployment's `ACCESS_CODE`. A database connection error means the database URL or connectivity still needs attention.
