import "reflect-metadata";
import "dotenv/config";
import { createApp } from "../app";

// Shares the database queue with the API, but opens no HTTP listener.
process.env.DEPLOYMENT_WORKER_ENABLED = "true";
void createApp().then(app => app.enableShutdownHooks());
