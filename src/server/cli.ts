import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp, validateOpeningsDirectory } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "../..");
const DEFAULT_OPENINGS_DIR = path.join(PROJECT_ROOT, "openings");
const DIST_CLIENT_DIR = path.join(PROJECT_ROOT, "dist", "client");

interface CliOptions {
  devMode: boolean;
  openingsDirArg?: string;
  port: number;
}

function parseCliArgs(argv: string[], env: NodeJS.ProcessEnv): CliOptions {
  let devMode = false;
  let openingsDirArg: string | undefined;

  for (const arg of argv) {
    if (arg === "--dev") {
      devMode = true;
    } else if (!arg.startsWith("-") && openingsDirArg === undefined) {
      openingsDirArg = arg;
    }
  }

  const rawPort = env.PORT;
  let port = 3000;
  if (rawPort !== undefined && rawPort.trim() !== "") {
    const parsed = Number(rawPort);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      throw new Error(`Invalid PORT environment variable: ${rawPort}`);
    }
    port = parsed;
  }

  return { devMode, openingsDirArg, port };
}

async function main(): Promise<void> {
  let options: CliOptions;
  let resolvedOpeningsDir: string;

  try {
    options = parseCliArgs(process.argv.slice(2), process.env);
    const targetDir = options.openingsDirArg ?? DEFAULT_OPENINGS_DIR;
    resolvedOpeningsDir = validateOpeningsDirectory(targetDir);
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }

  const app = createApp(resolvedOpeningsDir);

  if (options.devMode || !existsSync(path.join(DIST_CLIENT_DIR, "index.html"))) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      root: PROJECT_ROOT,
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_CLIENT_DIR));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(DIST_CLIENT_DIR, "index.html"));
    });
  }

  app.listen(options.port, () => {
    console.log("FirpuxChessCoach server running");
    console.log(`Openings Directory: ${resolvedOpeningsDir}`);
    console.log(`Local URL: http://localhost:${options.port}`);
  });
}

void main();
