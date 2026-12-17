import "dotenv/config";
import express from "express";
import { HindsightClient } from "@vectorize-io/hindsight-client";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seedIncidents, toMemory } from "./seed.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dataDir = path.join(root, "data");
const dataPath = path.join(dataDir, "incidents.json");
const app = express();
const port = Number(process.env.PORT || 3000);
const bankId = process.env.HINDSIGHT_BANK_ID || "incident-echo";
const hindsightBaseUrl = process.env.HINDSIGHT_BASE_URL || "https://api.hindsight.ai";
const hindsightConfigured = Boolean(process.env.HINDSIGHT_API_KEY || !/\/\/api\.hindsight\.ai\/?$/i.test(hindsightBaseUrl));
const hindsight = hindsightConfigured
  ? new HindsightClient({
      baseUrl: hindsightBaseUrl,
      apiKey: process.env.HINDSIGHT_API_KEY
    })
  : null;

let hindsightReady = false;
let hindsightError = "";
let hindsightConnectionStatus = hindsightConfigured ? "connecting" : "not-configured";
let data = null;

async function saveData() {
  const temp = `${dataPath}.tmp`;
  await writeFile(temp, JSON.stringify(data, null, 2), "utf8");
  await rename(temp, dataPath);
}

async function loadData() {
  await mkdir(dataDir, { recursive: true });
  try {
    data = JSON.parse(await readFile(dataPath, "utf8"));
    if (!Array.isArray(data.incidents)) throw new Error("Invalid incident store");
  } catch (error) {
    if (error.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
    data = { incidents: structuredClone(seedIncidents), hindsightSeeded: false };
    await saveData();
  }
  data.hindsightSeeded ??= false;
}

async function connectHindsight() {
  if (!hindsight) return;
  hindsightConnectionStatus = "connecting";
  hindsightError = "";
  try {
    await hindsight.createBank(bankId, {
      name: "Incident Echo",
      background: "Operational memory for verified production incidents, root causes, mitigations, runbooks, and postmortem lessons. Prefer evidence-backed actions. Clearly flag uncertainty and never execute changes.",
      disposition: { skepticism: 4, literalism: 4, empathy: 2 }
    });
    for (const incident of data.incidents.filter((item) => item.status === "resolved" && item.memoryRetainedBankId !== bankId)) {
        await hindsight.retain(bankId, toMemory(incident), {
          context: "Verified incident postmortem",
          metadata: { incidentId: incident.id, service: incident.service, severity: incident.severity }
        });
        incident.memoryRetainedBankId = bankId;
        await saveData();
    }
    if (!data.hindsightSeeded) {
      data.hindsightSeeded = true;
      await saveData();
    }
    hindsightReady = true;
    hindsightConnectionStatus = "connected";
  } catch (error) {
    hindsightReady = false;
    hindsightConnectionStatus = "unavailable";
    hindsightError = error?.message || "Could not connect to Hindsight";
    console.error("Hindsight connection error:", hindsightError);
  }
}

const clean = (value, max = 3000) => String(value ?? "").trim().slice(0, max);
const notFound = (res) => res.status(404).json({ error: "Incident not found" });

function localRecall(query, limit = 5) {
  const tokens = new Set(clean(query, 2000).toLowerCase().match(/[a-z0-9-]{3,}/g) || []);
  return data.incidents
    .filter((incident) => incident.status === "resolved")
    .map((incident) => {
      const body = [incident.title, incident.service, incident.symptoms, incident.rootCause, incident.resolution, incident.runbook, incident.outcome].join(" ");
      const words = body.toLowerCase();
      const score = [...tokens].reduce((total, token) => total + (words.includes(token) ? 1 : 0), 0);
      return { incident, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ incident, score }) => ({
      text: `${incident.id} · ${incident.title}\nRoot cause: ${incident.rootCause}\nResolution: ${incident.resolution}\nRunbook: ${incident.runbook}\nLesson: ${incident.outcome}`,
      incidentId: incident.id,
      title: incident.title,
      score
    }));
}

app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(root, "public")));

app.get("/api/status", (_req, res) => {
  res.json({
    app: "Incident Echo",
    memoryMode: hindsightReady ? "hindsight" : "local-demo",
    hindsight: hindsightReady ? "connected" : hindsightConnectionStatus,
    bankId: hindsightReady ? bankId : null,
    memoryCount: data.incidents.filter((item) => item.status === "resolved").length,
    detail: hindsightError ? "Hindsight is unavailable; local demo memory is active." : null
  });
});

app.get("/api/incidents", (req, res) => {
  const status = req.query.status;
  let incidents = data.incidents;
  if (status === "open" || status === "resolved") incidents = incidents.filter((item) => item.status === status);
  incidents = [...incidents].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ incidents });
});

app.get("/api/incidents/:id", (req, res) => {
  const incident = data.incidents.find((item) => item.id === req.params.id);
  if (!incident) return notFound(res);
  res.json({ incident });
});

app.post("/api/incidents", async (req, res) => {
  const title = clean(req.body.title, 180);
  const service = clean(req.body.service, 80);
  const symptoms = clean(req.body.symptoms, 3000);
  const severity = clean(req.body.severity, 3).toUpperCase();
  if (!title || !service || !symptoms || !["P1", "P2", "P3"].includes(severity)) {
    return res.status(400).json({ error: "Add a title, service, symptoms, and valid severity." });
  }
  const now = new Date();
  const incident = {
    id: `INC-${String(2500 + data.incidents.length).padStart(4, "0")}`,
    title,
    service,
    severity,
    status: "open",
    createdAt: now.toISOString(),
    symptoms,
    signal: symptoms.slice(0, 80),
    owner: clean(req.body.owner, 60) || "Unassigned",
    timeline: [{ time: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }), text: "Incident created; memory search is ready", kind: "alert" }]
  };
  data.incidents.push(incident);
  await saveData();
  res.status(201).json({ incident });
});

app.post("/api/incidents/:id/triage", async (req, res) => {
  const incident = data.incidents.find((item) => item.id === req.params.id);
  if (!incident) return notFound(res);
  const query = [incident.service, incident.title, incident.symptoms, clean(req.body.query, 700)].filter(Boolean).join("\n");
  let memories = [];
  let reflection = "";
  let source = "local-demo";

  if (hindsightReady) {
    try {
      const recalled = await hindsight.recall(bankId, query, { limit: 5, budget: "mid" });
      source = "hindsight";
      memories = (recalled.results || []).map((memory) => ({ text: memory.text, title: memory.type || "Hindsight memory" }));
      const answer = await hindsight.reflect(
        bankId,
        "For this production incident, identify the strongest matching past incidents, evidence-backed first response, useful runbook, any failed or risky approaches to avoid, and what must be verified before declaring recovery. Say when memory is insufficient. Do not invent systems or claim a fix is safe without verification.",
        { context: `Current incident:\n${query}\n\nRetrieved incident memories:\n${memories.map((memory) => memory.text).join("\n\n")}`, budget: "mid" }
      );
      reflection = answer.text || "";
    } catch (error) {
      hindsightError = error?.message || "Hindsight triage failed";
      console.error("Hindsight triage error:", hindsightError);
    }
  }

  if (!memories.length && source !== "hindsight") memories = localRecall(query);
  if (!reflection) {
    const first = memories[0];
    reflection = first
      ? `A similar incident was found in the ${first.incidentId} postmortem. Compare its verified root cause and symptoms with the current signals before changing production. The recorded mitigation was: ${data.incidents.find((item) => item.id === first.incidentId)?.resolution || first.text}`
      : "No similar postmortem matched these signals. Check the latest deploy, service health, dependencies, and dashboards before choosing a mitigation. Record verified findings in the incident timeline.";
  }

  const analysis = { memories, reflection, source, analyzedAt: new Date().toISOString() };
  incident.analysis = analysis;
  incident.timeline ??= [];
  incident.timeline.push({ time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }), text: memories.length ? `Incident memory recalled ${memories.length} relevant postmortem${memories.length === 1 ? "" : "s"}` : "No matching postmortem found", kind: "memory" });
  await saveData();
  res.json({ analysis, incident });
});

app.post("/api/incidents/:id/resolve", async (req, res) => {
  const incident = data.incidents.find((item) => item.id === req.params.id);
  if (!incident) return notFound(res);
  const rootCause = clean(req.body.rootCause, 1200);
  const resolution = clean(req.body.resolution, 1600);
  const runbook = clean(req.body.runbook, 240);
  const outcome = clean(req.body.outcome, 1200);
  if (!rootCause || !resolution || !runbook || !outcome) {
    return res.status(400).json({ error: "Complete root cause, resolution, runbook, and outcome to save the postmortem." });
  }
  Object.assign(incident, { rootCause, resolution, runbook, outcome, status: "resolved", resolvedAt: new Date().toISOString() });
  incident.timeline ??= [];
  incident.timeline.push({ time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }), text: "Postmortem saved; outcome ready to teach incident memory", kind: "resolved" });
  await saveData();

  let memorySaved = false;
  if (hindsightReady && incident.memoryRetainedBankId !== bankId) {
    try {
      await hindsight.retain(bankId, toMemory(incident), {
        context: "Verified incident postmortem",
        metadata: { incidentId: incident.id, service: incident.service, severity: incident.severity }
      });
      memorySaved = true;
      incident.memoryRetainedBankId = bankId;
      data.hindsightSeeded = true;
      await saveData();
    } catch (error) {
      hindsightError = error?.message || "Could not retain postmortem";
      console.error("Hindsight retain error:", hindsightError);
    }
  }
  res.json({ incident, memorySaved, memoryMode: hindsightReady ? "hindsight" : "local-demo" });
});

app.get("/api/memories/search", async (req, res) => {
  const query = clean(req.query.q, 500);
  if (!query) return res.status(400).json({ error: "Add a search query." });
  if (hindsightReady) {
    try {
      const found = await hindsight.recall(bankId, query, { limit: 8, budget: "mid" });
      return res.json({ memories: (found.results || []).map((item) => ({ text: item.text, type: item.type || "memory" })), source: "hindsight" });
    } catch (error) {
      hindsightError = error?.message || "Memory search failed";
    }
  }
  res.json({ memories: localRecall(query, 8), source: "local-demo" });
});

app.post("/api/hindsight/reconnect", async (_req, res) => {
  if (!hindsight) return res.status(400).json({ error: "Set HINDSIGHT_API_KEY in .env, then restart the server." });
  await connectHindsight();
  res.json({ connected: hindsightReady, error: hindsightError || null });
});

app.get("*", (_req, res) => res.sendFile(path.join(root, "public", "index.html")));

await loadData();
app.listen(port, () => {
  console.log(`Incident Echo ready at http://localhost:${port}`);
  if (hindsight) void connectHindsight();
  else console.log("Hindsight is not configured; running with clearly labeled local demo memory.");
});
