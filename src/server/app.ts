import express, { type Express } from "express";
import type { OpeningsListResponse, OpeningTreeResponse } from "../shared/types.js";
import {
  InvalidOpeningIdError,
  listOpenings,
  loadOpeningTree,
  OpeningNotFoundError,
  validateOpeningsDirectory,
} from "./openingsDirectory.js";

export { validateOpeningsDirectory };

export function createApp(openingsDir: string): Express {
  const resolvedDir = validateOpeningsDirectory(openingsDir);
  const app = express();

  app.get("/api/openings", (_req, res) => {
    const payload: OpeningsListResponse = {
      openingsDirectory: resolvedDir,
      openings: listOpenings(resolvedDir),
    };
    res.json(payload);
  });

  app.get("/api/openings/tree", (req, res) => {
    const openingId = typeof req.query.id === "string" ? req.query.id.trim() : "";
    if (!openingId) {
      res.status(400).json({ error: "Missing required query parameter: id" });
      return;
    }

    try {
      const payload: OpeningTreeResponse = {
        tree: loadOpeningTree(resolvedDir, openingId),
      };
      res.json(payload);
    } catch (error) {
      if (error instanceof InvalidOpeningIdError) {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error instanceof OpeningNotFoundError) {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error instanceof Error ? error.message : "Failed to load Opening Tree" });
    }
  });

  return app;
}
