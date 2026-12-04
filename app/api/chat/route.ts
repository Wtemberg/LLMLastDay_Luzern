
 // The whole backend: one address, /api/chat.
 // GET lists the chats and available models.
 // POST asks the selected model.

import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import pkg from "@/package.json";

function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`The setting ${name} is missing`);
  return value;
}

type Message = {
  role: string;
  content: string;
  name?: string;
};

// Fetch the provider's models once and keep them in memory.
let modelsCache: Promise<string[]> | undefined;

async function fetchModels(): Promise<string[]> {
  const response = await fetch(
    `${setting("LLM_BASE_URL")}/models`,
    {
      headers: {
        Authorization: `Bearer ${setting("LLM_API_KEY")}`,
      },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      `Could not fetch models: ${response.status}`
    );
  }

  const result = await response.json();

  const models: string[] = result.data.map(
    (model: { id: string }) => model.id
  );

  console.log(`Loaded ${models.length} models from provider`);

  return models;
}

// Reuse the cached model list.
// If fetching fails, allow another attempt.
function getModels(): Promise<string[]> {
  modelsCache ??= fetchModels().catch((error) => {
    modelsCache = undefined;
    throw error;
  });

  return modelsCache;
}

// One table: a row is one chat with all its messages.
let pool: Pool | undefined;

async function db(
  sql: string,
  values: unknown[] = []
) {
  const connectionString = setting("DATABASE_URL");

  if (process.env.VERCEL) {
    const host = new URL(connectionString)
      .hostname.toLowerCase();

    if (
      host === "localhost" ||
      host === "[::1]" ||
      host.startsWith("127.")
    ) {
      throw new Error(
        "DATABASE_URL points to localhost. On Vercel, configure a hosted PostgreSQL database and redeploy."
      );
    }
  }

  pool ??= new Pool({ connectionString });

  try {
    await pool.query(
      "CREATE TABLE IF NOT EXISTS chats (id SERIAL PRIMARY KEY, title TEXT NOT NULL, messages JSONB NOT NULL)"
    );

    return (await pool.query(sql, values)).rows;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ECONNREFUSED"
    ) {
      console.error("Database connection refused.");

      throw new Error(
        "Could not connect to the database. Check DATABASE_URL and ensure PostgreSQL is running and accessible."
      );
    }

    throw error;
  }
}

// Ask the model selected by the user.
async function askModel(
  messages: Message[],
  model: string
) {
  const prompt = readFileSync(
    path.join(process.cwd(), "prompt.md"),
    "utf8"
  );

  const response = await fetch(
    `${setting("LLM_BASE_URL")}/chat/completions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${setting("LLM_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: prompt,
          },
          ...messages.map(({ role, name, content }) => ({
            role,
            content: name ? `${name}: ${content}` : content,
          })),
        ],
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `The model answered with status ${response.status}: ${await response.text()}`
    );
  }

  const result = await response.json();

  console.log(`Requested model: ${model}`);
  console.log(`Provider response model: ${result.model ?? "unknown"}`);

  return result.choices[0].message.content;
}

// Checks the access code, does the work, and writes one log line.
// Errors go back to the page as plain text.
async function handle(
  request: Request,
  work: () => Promise<object>
) {
  const started = Date.now();

  let response;

  try {
    response =
      request.headers.get("X-Access-Code") ===
      setting("ACCESS_CODE")
        ? Response.json(await work())
        : new Response("Wrong access code", {
            status: 401,
          });
  } catch (error) {
    response = new Response(
      (error as Error).message,
      {
        status: 500,
      }
    );
  }

  console.log(
    `${new Date().toISOString()} ${request.method} /api/chat status=${response.status} duration_ms=${Date.now() - started}`
  );

  return response;
}

// Return all chats and the cached list of available models.
export function GET(request: Request) {
  return handle(request, async () => ({
    version: pkg.version,
    models: await getModels(),
    chats: await db(
      "SELECT * FROM chats ORDER BY id DESC"
    ),
  }));
}

// Gets:
// {"id": 2 or null, "name": "...", "message": "...", "model": "..."}
// Uses the selected model and returns the saved chat.
export function POST(request: Request) {
  return handle(request, async () => {
    const { id, name, message, model } =
      await request.json();

    // Check that the selected model is available.
    const models = await getModels();

    if (
      typeof model !== "string" ||
      !models.includes(model)
    ) {
      throw new Error("Invalid or unavailable model");
    }

    const before: Message[] = id
      ? (
          await db(
            "SELECT messages FROM chats WHERE id = $1",
            [id]
          )
        )[0].messages
      : [];

    const question = {
      role: "user",
      name,
      content: message,
    };

    const answer = {
      role: "assistant",
      content: await askModel(
        [...before, question],
        model
      ),
    };

    const added = JSON.stringify([
      question,
      answer,
    ]);

    const [chat] = id
      ? await db(
          "UPDATE chats SET messages = messages || $2::jsonb WHERE id = $1 RETURNING *",
          [id, added]
        )
      : await db(
          "INSERT INTO chats (title, messages) VALUES ($1, $2) RETURNING *",
          [message.slice(0, 60), added]
        );

    return chat;
  });
}
