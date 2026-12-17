const state = {
  view: "live",
  incidents: [],
  status: null,
  selectedId: null,
  triaging: false,
  query: "",
  historyFilter: "all",
  memoryQuery: "checkout-api payment timeout",
  memoryResults: [],
  memorySearching: false,
  openModal: null
};

const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const dateShort = (value) => new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const timeAgo = (value) => {
  const minutes = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};
const api = async (url, options = {}) => {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
};
const selected = () => state.incidents.find((incident) => incident.id === state.selectedId) || null;
const matches = (query) => {
  const needle = query.trim().toLowerCase();
  return state.incidents.filter((incident) => !needle || [incident.id, incident.title, incident.service, incident.symptoms, incident.rootCause, incident.runbook].join(" ").toLowerCase().includes(needle));
};
const activeCount = () => state.incidents.filter((incident) => incident.status === "open").length;
const closedCount = () => state.incidents.filter((incident) => incident.status === "resolved").length;

function toast(message, kind = "") {
  const node = document.createElement("div");
  node.className = `toast ${kind}`;
  node.textContent = message;
  $("#toast-root").append(node);
  setTimeout(() => node.remove(), 3600);
}

function updateMemoryStatus() {
  const status = state.status;
  const node = $("#memory-status");
  if (!status) return;
  node.classList.toggle("connected", status.hindsight === "connected");
  node.classList.toggle("unavailable", status.hindsight === "unavailable");
  const label = status.hindsight === "connected" ? "Hindsight connected" : status.hindsight === "unavailable" ? "Hindsight unavailable · demo memory" : status.hindsight === "connecting" ? "Connecting to Hindsight" : "Local demo memory";
  node.innerHTML = `<i></i><span>${esc(label)}</span>`;
  $("#open-count").textContent = activeCount();
}

function navTo(view) {
  state.view = view;
  const labels = { live: "Live incidents", history: "Incident history", runbooks: "Runbooks", memory: "Team memory" };
  $("#page-title").textContent = labels[view] || "Live incidents";
  document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.view === view));
  render();
  if (view === "memory" && !state.memoryResults.length && !state.memorySearching) searchMemory();
}

function statCard(label, number, caption, tone = "") {
  return `<div class="stat-card"><span class="stat-icon">◌</span><div class="stat-label">${label}</div><div class="stat-number">${number}</div><div class="stat-caption ${tone}">${caption}</div></div>`;
}

function heading(eyebrow, title, description, action = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function statusBadge(incident) {
  return incident.status === "open" ? `<span class="status-pill open">● Active</span>` : `<span class="status-pill">Resolved</span>`;
}

function getMemoryContext(memory) {
  const id = memory.incidentId || (memory.text || "").match(/INC-\d{4}/)?.[0];
  return state.incidents.find((incident) => incident.id === id) || null;
}

function renderMemoryCard(memory, index, source = "") {
  const incident = getMemoryContext(memory);
  const rawText = memory.text || "";
  const title = incident?.title || memory.title || `Incident memory ${index + 1}`;
  const detail = incident?.rootCause || rawText.replace(/\n/g, " ").slice(0, 185) || "No memory text available.";
  const runbook = incident?.runbook || rawText.match(/Runbook:\s*([^\n]+)/)?.[1];
  const lesson = incident?.outcome || rawText.match(/Lesson:\s*([^\n]+)/)?.[1];
  return `<article class="memory-card"><div class="memory-card-top"><span class="match-tag">${index === 0 ? "CLOSEST MATCH" : "RELATED MEMORY"}</span><span class="memory-id">${esc(incident?.id || memory.incidentId || memory.type || "HINDSIGHT")}</span></div><h3>${esc(title)}</h3><p>${esc(detail)}</p><div class="memory-card-bottom"><span>↳ ${esc(runbook || "Verified postmortem")}</span><span>${esc(lesson ? lesson.slice(0, 76) + (lesson.length > 76 ? "…" : "") : "Learned from postmortem")}</span><span class="memory-source">${esc(source || "RECALLED")}</span></div></article>`;
}

function renderTimeline(incident) {
  const items = (incident.timeline || []).slice(-5);
  if (!items.length) return `<div class="empty-memory">Incident activity will appear here.</div>`;
  return `<div class="timeline">${items.map((item) => `<div class="timeline-item"><span class="timeline-time">${esc(item.time)}</span><i class="timeline-dot ${esc(item.kind || "")}"></i><span class="timeline-copy">${esc(item.text)}</span></div>`).join("")}</div>`;
}

function renderRunbookSteps(incident) {
  const match = incident.analysis?.memories?.map(getMemoryContext).find(Boolean);
  const resolution = match?.resolution || "Check the last deploy and dependency health. Compare service metrics with the incident start time.";
  const steps = resolution.split(/(?<=[.;])\s+/).filter(Boolean).slice(0, 3);
  return `<div>${steps.map((step, index) => `<div class="runbook-row"><span class="runbook-num">${index + 1}</span><div class="runbook-copy"><strong>${esc(step.replace(/[.;]$/, ""))}</strong><small>${index === 0 ? "From the closest verified incident" : "Verify before proceeding"}</small></div></div>`).join("")}</div>`;
}

function renderLive() {
  const open = state.incidents.filter((incident) => incident.status === "open");
  let incident = selected();
  if (!incident || (incident.status !== "open" && open.length)) incident = open[0] || null;
  if (incident && state.selectedId !== incident.id) state.selectedId = incident.id;
  const matchCount = incident?.analysis?.memories?.length || 0;
  const healthy = state.status?.hindsight === "connected";
  const integrationName = healthy ? "HINDSIGHT RECALL" : "LOCAL DEMO RECALL";
  const action = `<button class="button button-primary" data-action="new-incident"><span class="plus">＋</span> New incident</button>`;
  if (!incident) return `${heading("OPERATIONS CENTER", "Live incidents", "See what is happening now and bring previous fixes into the response.", action)}<div class="panel empty-state"><strong>All clear for now</strong>No active incidents. Start a drill or create a new incident to try the memory workflow.<br><button class="button button-secondary button-small" data-action="new-incident" style="margin-top:14px">Create an incident</button></div>`;

  const last = incident.analysis?.analyzedAt ? `Updated ${timeAgo(incident.analysis.analyzedAt)}` : "Waiting for first memory search";
  const memoryHtml = state.triaging
    ? `<div class="empty-memory"><div class="loading-line"><i class="spinner"></i>Searching incident memory and checking prior outcomes…</div></div>`
    : matchCount
      ? `<div class="memory-list">${incident.analysis.memories.map((memory, index) => renderMemoryCard(memory, index, integrationName)).join("")}</div>`
      : `<div class="empty-memory"><strong>No matching postmortem found yet.</strong><br>After a resolution is recorded, this incident becomes part of the team's searchable memory.</div>`;
  const reflectionHtml = state.triaging
    ? `<section class="agent-brief"><div class="agent-brief-head"><span>✳</span><strong>Memory-informed response</strong><small>REFLECTING</small></div><p>Comparing current signals with prior outcomes…</p></section>`
    : incident.analysis?.reflection
      ? `<section class="agent-brief"><div class="agent-brief-head"><span>✳</span><strong>Memory-informed response</strong><small>${incident.analysis.source === "hindsight" ? "HINDSIGHT REFLECT" : "LOCAL DEMO"}</small></div><p>${esc(incident.analysis.reflection)}</p></section>`
      : "";

  return `${heading("OPERATIONS CENTER", "Live incidents", "The right past fix, while the current incident is still unfolding.", action)}
    <div class="stats-grid">
      ${statCard("Active incidents", activeCount(), activeCount() ? "Needs attention" : "All quiet", activeCount() ? "attention" : "good")}
      ${statCard("Postmortems learned", closedCount(), "Available to recall", "good")}
      ${statCard("Memory matches", state.triaging ? "…" : matchCount, incident.analysis?.source === "hindsight" ? "From Hindsight recall" : "For this incident", "good")}
      ${statCard("Current response", incident.duration || "In progress", incident.severity === "P1" ? "Priority response" : "On track", incident.severity === "P1" ? "attention" : "good")}
    </div>
    <div class="live-layout">
      <div>
        <section class="panel">
          <div class="panel-head"><div><div class="panel-title">Active incident</div><div class="panel-sub">${esc(incident.service)} · opened ${timeAgo(incident.createdAt)}</div></div><button class="button button-secondary button-small" data-action="triage" ${state.triaging ? "disabled" : ""}>↻ &nbsp;${state.triaging ? "Searching…" : "Re-run diagnosis"}</button></div>
          <div class="panel-body">
            <article class="open-incident">
              <div class="incident-topline"><span class="severity ${incident.severity === "P2" ? "severity-p2" : incident.severity === "P3" ? "severity-p3" : ""}">${esc(incident.severity)}</span><span class="status-live">INVESTIGATING</span><span class="incident-time">${esc(incident.id)}</span></div>
              <h2>${esc(incident.title)}</h2>
              <p class="incident-desc">${esc(incident.symptoms)}</p>
              <div class="signal-row"><span class="signal-chip">${esc(incident.signal || incident.service)}</span><span class="signal-chip">service: ${esc(incident.service)}</span><span class="signal-chip">last updated ${esc(last.toLowerCase())}</span></div>
              <div class="incident-footer"><span class="mini-owner"><span class="avatar avatar-purple">${esc((incident.owner || "U").split(" ").map((part) => part[0]).join("").slice(0, 2))}</span>${esc(incident.owner || "Unassigned")}</span><button class="button button-secondary button-small" data-action="resolve">Resolve &amp; write postmortem</button></div>
            </article>
            <div class="recall-heading"><span class="recall-glyph">✳</span><strong>Similar incidents remembered</strong><small>${esc(integrationName)} · ${state.triaging ? "searching" : `${matchCount} found`}</small></div>
            ${memoryHtml}
            ${reflectionHtml}
          </div>
        </section>
      </div>
      <div class="right-column">
        <section class="panel"><div class="panel-head"><div><div class="panel-title">Incident timeline</div><div class="panel-sub">Signals and memory activity</div></div><span class="eyebrow">LIVE</span></div><div class="panel-body">${renderTimeline(incident)}</div></section>
        <section class="panel"><div class="panel-head"><div><div class="panel-title">Suggested first checks</div><div class="panel-sub">Compare with evidence before acting</div></div></div><div class="panel-body">${renderRunbookSteps(incident)}<div class="safety-note"><span class="safety-icon">ⓘ</span><span><b>Human in the loop.</b> These are suggestions from prior incidents. Verify current signals and use your team's change process before taking action.</span></div></div></section>
      </div>
    </div>`;
}

function renderHistory() {
  const term = state.query;
  let incidents = matches(term);
  if (state.historyFilter === "open") incidents = incidents.filter((incident) => incident.status === "open");
  if (state.historyFilter === "resolved") incidents = incidents.filter((incident) => incident.status === "resolved");
  incidents.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const rows = incidents.map((incident) => `<tr data-action="incident-detail" data-id="${esc(incident.id)}"><td><div class="table-incident"><strong>${esc(incident.title)}</strong><small>${esc(incident.id)} · ${dateShort(incident.createdAt)}</small></div></td><td><span class="severity ${incident.severity === "P2" ? "severity-p2" : incident.severity === "P3" ? "severity-p3" : ""}">${esc(incident.severity)}</span></td><td><span class="table-service">${esc(incident.service)}</span></td><td>${statusBadge(incident)}</td><td class="duration">${esc(incident.duration || "—")}</td></tr>`).join("");
  const action = `<div class="page-toolbar"><div class="search-wrap"><input id="history-search" class="search-input" type="search" placeholder="Search incidents…" value="${esc(term)}" aria-label="Search incidents"></div></div>`;
  return `${heading("OPERATIONAL MEMORY", "Incident history", "Every resolved incident adds context the next on-call can use.", action)}
    <div class="filter-pills"><button class="filter-pill ${state.historyFilter === "all" ? "active" : ""}" data-action="filter-history" data-filter="all">All incidents <b>${state.incidents.length}</b></button><button class="filter-pill ${state.historyFilter === "open" ? "active" : ""}" data-action="filter-history" data-filter="open">Active <b>${activeCount()}</b></button><button class="filter-pill ${state.historyFilter === "resolved" ? "active" : ""}" data-action="filter-history" data-filter="resolved">Resolved <b>${closedCount()}</b></button></div>
    <section class="panel"><table class="incident-table"><thead><tr><th>Incident</th><th>Severity</th><th>Service</th><th>Status</th><th>Duration</th></tr></thead><tbody>${rows || `<tr><td colspan="5"><div class="empty-state">No incidents match this search.</div></td></tr>`}</tbody></table></section>`;
}

function renderRunbooks() {
  const runs = state.incidents.filter((incident) => incident.status === "resolved");
  const unique = [...new Map(runs.map((incident) => [incident.runbook, incident])).values()];
  const cards = unique.map((incident) => `<article class="runbook-card"><span class="runbook-icon">▤</span><div class="eyebrow">${esc(incident.service)} · ${esc(incident.id)}</div><h3>${esc(incident.runbook || incident.title)}</h3><p>${esc(incident.outcome || incident.resolution)}</p><div class="runbook-card-footer"><span>✓ Proven in ${esc(incident.duration || "incident")}</span><button class="button button-quiet button-small" data-action="incident-detail" data-id="${esc(incident.id)}">View postmortem ↗</button></div></article>`).join("");
  return `${heading("TEAM PLAYBOOKS", "Runbooks", "Response steps backed by your team's incident outcomes.")}<div class="notice-box">Runbooks here are drawn from stored postmortems. Treat them as a starting point and confirm each step against the current production state.</div><div class="runbook-grid">${cards}</div>`;
}

function renderMemory() {
  const body = state.memorySearching
    ? `<div class="loading-line"><i class="spinner"></i>Recalling incident knowledge…</div>`
    : state.memoryResults.length
      ? `<div class="memory-results">${state.memoryResults.map((memory, index) => renderMemoryCard(memory, index, state.memorySource === "hindsight" ? "HINDSIGHT" : "LOCAL DEMO")).join("")}</div>`
      : `<div class="empty-memory">No memories match that search. Save postmortems to help the agent build useful incident knowledge.</div>`;
  return `${heading("LEARNING OVER TIME", "Team memory", "Inspect the operational knowledge behind each recommendation.")}
    <section class="memory-hero"><div><div class="eyebrow">RETAIN · RECALL · REFLECT</div><h2>Every resolved incident teaches the next response.</h2><p>Verified postmortems enter the Hindsight memory bank. During triage, the agent recalls similar failures and reflects on what worked, what failed, and what to verify.</p></div><div class="memory-stat"><strong>${closedCount()}</strong><small>POSTMORTEMS AVAILABLE</small></div></section>
    <section class="panel"><div class="panel-head"><div><div class="panel-title">Search incident memory</div><div class="panel-sub">${state.status?.hindsight === "connected" ? `Bank: ${esc(state.status.bankId || "incident-echo")}` : "Local demo memory is active; connect Hindsight for persistent shared memory."}</div></div></div><div class="panel-body"><form id="memory-search-form" class="page-toolbar"><div class="search-wrap"><input class="search-input" name="query" type="search" value="${esc(state.memoryQuery)}" placeholder="service, symptom, root cause…" aria-label="Search memory" /></div><button class="button button-primary button-small" type="submit">⌕ &nbsp; Recall</button></form><div style="height:13px"></div>${body}</div></section>
    <section class="learn-loop"><h3>How the learning loop works</h3><div class="learn-steps"><div class="learn-step"><span class="step-number">01</span><span><b>Remember:</b> save a verified root cause, mitigation, runbook, and outcome from the postmortem.</span></div><div class="learn-step"><span class="step-number">02</span><span><b>Recall:</b> compare a new incident's service and symptoms with past incidents.</span></div><div class="learn-step"><span class="step-number">03</span><span><b>Improve:</b> surface prior fixes and failed approaches with evidence for the responder.</span></div></div></section>`;
}

function render() {
  const root = $("#view-root");
  if (!root) return;
  const view = { live: renderLive, history: renderHistory, runbooks: renderRunbooks, memory: renderMemory }[state.view] || renderLive;
  root.innerHTML = view();
}

function renderModal(content) {
  $("#modal-root").innerHTML = content ? `<div class="modal-backdrop" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true">${content}</section></div>` : "";
}

function openNewIncident() {
  state.openModal = "new";
  renderModal(`<div class="modal-head"><div><h2>Start an incident</h2><p>Give the agent current, observable signals to compare against past incidents.</p></div><button class="modal-close" data-action="close-modal" aria-label="Close">×</button></div>
    <form id="new-incident-form"><div class="form-grid"><div class="form-field full"><label for="incident-title">Incident title</label><input class="field-input" id="incident-title" name="title" required maxlength="180" placeholder="e.g. API error spike after deploy" /></div><div class="form-field"><label for="incident-service">Service</label><input class="field-input" id="incident-service" name="service" required maxlength="80" placeholder="checkout-api" /></div><div class="form-field"><label for="incident-severity">Severity</label><select class="field-select" id="incident-severity" name="severity"><option>P1</option><option>P2</option><option>P3</option></select></div><div class="form-field full"><label for="incident-symptoms">What are you seeing?</label><textarea class="field-textarea" id="incident-symptoms" name="symptoms" required maxlength="3000" placeholder="Error rate, latency, region, recent changes, dependency health…"></textarea></div><div class="form-field full"><label for="incident-owner">Incident lead</label><input class="field-input" id="incident-owner" name="owner" value="Maya Patel" maxlength="60" /></div></div><div class="form-footer"><button class="button button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Create &amp; find similar incidents →</button></div></form>`);
  $("#incident-title")?.focus();
}

function openResolve() {
  const incident = selected();
  if (!incident) return;
  const match = incident.analysis?.memories?.map(getMemoryContext).find(Boolean);
  state.openModal = "resolve";
  renderModal(`<div class="modal-head"><div><h2>Resolve &amp; teach memory</h2><p>${esc(incident.id)} · ${esc(incident.title)}</p></div><button class="modal-close" data-action="close-modal" aria-label="Close">×</button></div>
    <div class="notice-box">Postmortems become future incident knowledge. Save the confirmed cause and outcome; avoid storing guesses as facts.</div>
    ${match ? `<div class="suggestion"><b>Prior incident reference (${esc(match.id)}):</b> ${esc(match.rootCause)} The earlier fix was: ${esc(match.resolution)} This is not confirmation of the current cause.</div>` : ""}
    <form id="resolve-form"><div class="form-field"><label for="root-cause">Verified root cause</label><textarea class="field-textarea" id="root-cause" name="rootCause" required maxlength="1200" placeholder="What caused the incident? What evidence confirms it?"></textarea></div><div class="form-field"><label for="resolution">Resolution steps taken</label><textarea class="field-textarea" id="resolution" name="resolution" required maxlength="1600" placeholder="What changed, in what order, and what was verified?"></textarea></div><div class="form-field"><label for="runbook">Runbook used or created</label><input class="field-input" id="runbook" name="runbook" required maxlength="240" placeholder="e.g. Checkout DB saturation" /></div><div class="form-field"><label for="outcome">What worked or should be avoided next time?</label><textarea class="field-textarea" id="outcome" name="outcome" required maxlength="1200" placeholder="Record effective steps, failed attempts, and safety checks."></textarea></div><div class="form-footer"><button class="button button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save postmortem &amp; retain memory</button></div></form>`);
  $("#root-cause")?.focus();
}

function openIncidentDetail(id) {
  const incident = state.incidents.find((item) => item.id === id);
  if (!incident) return;
  state.openModal = "detail";
  renderModal(`<div class="modal-head"><div><div class="eyebrow">${esc(incident.id)} · ${esc(incident.service)}</div><h2 style="margin-top:6px">${esc(incident.title)}</h2><p>${esc(dateShort(incident.createdAt))} · ${esc(incident.severity)} · ${esc(incident.status)}</p></div><button class="modal-close" data-action="close-modal" aria-label="Close">×</button></div>
    <div class="form-field"><label>Verified root cause</label><div class="notice-box">${esc(incident.rootCause || "This incident is still active; no root cause has been confirmed.")}</div></div><div class="form-field"><label>Resolution</label><div class="notice-box">${esc(incident.resolution || "Resolution steps have not been recorded yet.")}</div></div><div class="form-field"><label>Runbook</label><div class="notice-box">${esc(incident.runbook || "No runbook recorded.")}</div></div><div class="form-field"><label>Outcome and lesson</label><div class="notice-box">${esc(incident.outcome || "No postmortem lesson recorded yet.")}</div></div><div class="form-footer"><button class="button button-secondary" data-action="close-modal">Close</button>${incident.status === "open" ? `<button class="button button-primary" data-action="view-live" data-id="${esc(incident.id)}">Open live incident</button>` : ""}</div>`);
}

function openHelp() {
  state.openModal = "help";
  const memorySetup = state.status?.hindsight === "connected"
    ? "Connected to Hindsight."
    : state.status?.hindsight === "unavailable"
      ? `Hindsight is unavailable. ${state.status.detail || "Check the endpoint and API key."} <button class="button button-secondary button-small" data-action="hindsight-reconnect">Retry connection</button>`
      : state.status?.hindsight === "connecting"
        ? "Connecting to Hindsight…"
        : "Local demo data is active. Configure HINDSIGHT_API_KEY in .env and restart to use the persistent Hindsight bank.";
  renderModal(`<div class="modal-head"><div><h2>How Incident Echo works</h2><p>Incident memory for the moments production needs it.</p></div><button class="modal-close" data-action="close-modal" aria-label="Close">×</button></div><div class="help-modal-content"><p><strong>1. Start with live signals.</strong> Add the service, error symptoms, and recent change context. The agent doesn't need a polished incident report to start helping.</p><p><strong>2. Recall what happened before.</strong> With Hindsight connected, the backend retrieves related postmortems from a persistent memory bank and uses reflection to synthesize evidence. This prototype shows the source incident and its recorded outcome.</p><p><strong>3. Verify before acting.</strong> Suggestions are prompts for the incident responder, not automated changes. Confirm today's metrics, runbook, and approval path.</p><p><strong>4. Make the next response better.</strong> Save the verified root cause, steps, runbook, and what worked or failed. That postmortem is retained to Hindsight for future recall.</p><div class="notice-box"><b>Current memory mode:</b> ${memorySetup}</div></div><div class="form-footer"><button class="button button-primary" data-action="close-modal">Got it</button></div>`);
}

async function refresh() {
  const [status, incidentData] = await Promise.all([api("/api/status"), api("/api/incidents")]);
  state.status = status;
  state.incidents = incidentData.incidents;
  if (!state.selectedId || !state.incidents.some((incident) => incident.id === state.selectedId)) {
    state.selectedId = state.incidents.find((incident) => incident.status === "open")?.id || null;
  }
  updateMemoryStatus();
  render();
}

async function runTriage() {
  const incident = selected();
  if (!incident || state.triaging) return;
  state.triaging = true;
  render();
  try {
    const result = await api(`/api/incidents/${encodeURIComponent(incident.id)}/triage`, { method: "POST", body: JSON.stringify({}) });
    state.incidents = state.incidents.map((item) => item.id === incident.id ? result.incident : item);
    if (state.view === "memory") return;
  } catch (error) {
    toast(error.message, "error");
  } finally {
    state.triaging = false;
    render();
  }
}

async function searchMemory() {
  const query = state.memoryQuery.trim();
  if (!query) return;
  state.memorySearching = true;
  render();
  try {
    const result = await api(`/api/memories/search?q=${encodeURIComponent(query)}`);
    state.memoryResults = result.memories;
    state.memorySource = result.source;
  } catch (error) {
    toast(error.message, "error");
  } finally {
    state.memorySearching = false;
    render();
  }
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "go") navTo(button.dataset.view);
  if (action === "new-incident") openNewIncident();
  if (action === "resolve") openResolve();
  if (action === "triage") runTriage();
  if (action === "help") openHelp();
  if (action === "hindsight-reconnect") {
    button.disabled = true;
    button.textContent = "Connecting…";
    try {
      const result = await api("/api/hindsight/reconnect", { method: "POST", body: JSON.stringify({}) });
      state.status = await api("/api/status");
      updateMemoryStatus();
      openHelp();
      toast(result.connected ? "Hindsight connected; saved postmortems are synced." : `Hindsight could not connect: ${result.error || "check your settings"}`, result.connected ? "" : "error");
    } catch (error) {
      toast(error.message, "error");
      button.disabled = false;
      button.textContent = "Retry connection";
    }
  }
  if (action === "close-modal") {
    if (event.target === button || button.classList.contains("modal-close") || button.tagName === "BUTTON") {
      if (button.classList.contains("modal-backdrop") && event.target !== button) return;
      state.openModal = null;
      renderModal("");
    }
  }
  if (action === "filter-history") {
    state.historyFilter = button.dataset.filter;
    render();
  }
  if (action === "incident-detail") openIncidentDetail(button.dataset.id);
  if (action === "view-live") {
    state.selectedId = button.dataset.id;
    state.openModal = null;
    renderModal("");
    navTo("live");
  }
  if (action === "focus-search") {
    navTo("history");
    setTimeout(() => $("#history-search")?.focus(), 30);
  }
  if (action === "workspace") toast("This demo workspace is local to your team.");
}
);

document.addEventListener("submit", async (event) => {
  if (event.target.id === "new-incident-form") {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.target));
    try {
      const result = await api("/api/incidents", { method: "POST", body: JSON.stringify(values) });
      state.incidents.push(result.incident);
      state.selectedId = result.incident.id;
      state.openModal = null;
      renderModal("");
      navTo("live");
      toast("Incident created. Checking the team's past incidents…");
      await runTriage();
    } catch (error) {
      toast(error.message, "error");
    }
  }
  if (event.target.id === "resolve-form") {
    event.preventDefault();
    const incident = selected();
    if (!incident) return;
    const values = Object.fromEntries(new FormData(event.target));
    try {
      const result = await api(`/api/incidents/${encodeURIComponent(incident.id)}/resolve`, { method: "POST", body: JSON.stringify(values) });
      state.incidents = state.incidents.map((item) => item.id === incident.id ? result.incident : item);
      state.openModal = null;
      renderModal("");
      const status = await api("/api/status");
      state.status = status;
      updateMemoryStatus();
      render();
      toast(result.memorySaved ? "Postmortem saved to Hindsight memory." : state.status.hindsight === "connected" ? "Postmortem saved. Hindsight retain needs a retry." : "Postmortem saved to the local demo store.");
    } catch (error) {
      toast(error.message, "error");
    }
  }
  if (event.target.id === "memory-search-form") {
    event.preventDefault();
    state.memoryQuery = new FormData(event.target).get("query").toString();
    searchMemory();
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "history-search") {
    const cursor = event.target.selectionStart;
    state.query = event.target.value;
    render();
    const input = $("#history-search");
    input?.focus();
    input?.setSelectionRange(cursor, cursor);
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    navTo("history");
    setTimeout(() => $("#history-search")?.focus(), 30);
  }
  if (event.key === "Escape" && state.openModal) {
    state.openModal = null;
    renderModal("");
  }
});

try {
  await refresh();
  if (state.status?.hindsight === "connecting") {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      state.status = await api("/api/status");
      updateMemoryStatus();
      if (state.status.hindsight !== "connecting") break;
    }
    await refresh();
  }
  const incident = selected();
  if (incident?.status === "open" && !incident.analysis) void runTriage();
} catch (error) {
  $("#view-root").innerHTML = `<section class="panel empty-state"><strong>Could not load Incident Echo</strong>${esc(error.message)}<br>Check the server terminal, then refresh this page.</section>`;
}
