import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Availability of imported products (never prices or texts). Parts edited by hand are left alone.
crons.interval("refresh imported stock", { minutes: 30 }, internal.importer.refreshStock, {});

export default crons;
