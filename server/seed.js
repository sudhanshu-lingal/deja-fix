export const seedIncidents = [
  {
    id: "INC-2481",
    title: "Checkout 5xx spike after payments deploy",
    service: "checkout-api",
    severity: "P1",
    status: "open",
    createdAt: "2026-12-17T14:08:00.000Z",
    symptoms: "5xx rate climbed to 18% within two minutes of deploy 8f3c2a. Payment authorization calls are timing out. Latency p95 is 4.8s; inventory and catalog are healthy.",
    signal: "5xx 18.2% · p95 4.8s · deploy 8f3c2a",
    owner: "Maya Patel",
    timeline: [
      { time: "14:08", text: "Alert fired: checkout 5xx above 5% for 3 minutes", kind: "alert" },
      { time: "14:11", text: "Deploy 8f3c2a identified as the last change", kind: "change" },
      { time: "14:14", text: "Incident Echo found 3 related payment timeout incidents", kind: "memory" }
    ]
  },
  {
    id: "INC-2479",
    title: "Queue lag cleared after consumer pool rollback",
    service: "order-worker",
    severity: "P2",
    status: "resolved",
    createdAt: "2026-12-15T09:32:00.000Z",
    resolvedAt: "2026-12-15T10:04:00.000Z",
    duration: "32 min",
    rootCause: "A worker concurrency increase exhausted the database connection pool. Retries amplified the saturation.",
    resolution: "Rolled back worker concurrency from 24 to 10, drained the retry queue, then raised the pool limit after confirming headroom.",
    runbook: "Worker saturation: reduce concurrency, drain retries, verify DB pool",
    outcome: "Rollback first; drain retries only after pool pressure falls.",
    symptoms: "Order queue age exceeded 12 minutes after the worker concurrency change. Database connections were at 100%.",
    signal: "queue age 12m · DB pool 100%",
    owner: "Dev Shah",
    timeline: [{ time: "09:32", text: "Queue age alert fired", kind: "alert" }, { time: "09:41", text: "Concurrency rollback started", kind: "change" }, { time: "10:04", text: "Queue returned to normal", kind: "resolved" }]
  },
  {
    id: "INC-2472",
    title: "Payment authorization timeouts in eu-west",
    service: "checkout-api",
    severity: "P1",
    status: "resolved",
    createdAt: "2026-12-11T18:20:00.000Z",
    resolvedAt: "2026-12-11T18:47:00.000Z",
    duration: "27 min",
    rootCause: "A payment provider SDK upgrade changed the default connection timeout, causing requests to queue behind slow TLS handshakes.",
    resolution: "Rolled back the SDK, restored the 2-second connect timeout, and recycled the checkout pods.",
    runbook: "Payment provider latency: compare SDK/config, rollback, recycle pods",
    outcome: "SDK rollback restored checkout within 7 minutes. Restarting pods alone did not help.",
    symptoms: "Authorization timeout rate 14% in eu-west, normal elsewhere. Started directly after a payments SDK release.",
    signal: "auth timeout 14% · eu-west only · SDK upgrade",
    owner: "Maya Patel",
    timeline: [{ time: "18:20", text: "Regional timeout alert fired", kind: "alert" }, { time: "18:29", text: "SDK version linked to the start of the spike", kind: "memory" }, { time: "18:47", text: "Rollback completed; error rate normalized", kind: "resolved" }]
  },
  {
    id: "INC-2458",
    title: "Checkout latency from connection pool saturation",
    service: "checkout-api",
    severity: "P2",
    status: "resolved",
    createdAt: "2026-12-03T11:06:00.000Z",
    resolvedAt: "2026-12-03T11:31:00.000Z",
    duration: "25 min",
    rootCause: "A retry policy change allowed each request to open extra database connections during a brief downstream slowdown.",
    resolution: "Disabled the new retry policy, capped checkout DB connections at 40, and watched pool utilization return below 70%.",
    runbook: "Checkout DB saturation: inspect retries, cap pool, confirm utilization",
    outcome: "Disabling retries was the fastest mitigation. Raising the pool limit without checking DB capacity increased load.",
    symptoms: "Checkout p95 rose above 4 seconds with DB pool at 100%; downstream payment service was intermittently slow.",
    signal: "p95 4.2s · DB pool 100% · retry change",
    owner: "Iris Chen",
    timeline: [{ time: "11:06", text: "Latency alert fired", kind: "alert" }, { time: "11:13", text: "Retry policy change identified", kind: "change" }, { time: "11:31", text: "Pool utilization stable at 64%", kind: "resolved" }]
  },
  {
    id: "INC-2441",
    title: "Payment webhook backlog after certificate rotation",
    service: "payment-webhooks",
    severity: "P2",
    status: "resolved",
    createdAt: "2026-11-27T07:50:00.000Z",
    resolvedAt: "2026-11-27T08:26:00.000Z",
    duration: "36 min",
    rootCause: "One webhook worker image still referenced the old certificate bundle after rotation.",
    resolution: "Rolled the worker deployment to the current image, verified TLS handshakes, then replayed the delayed events in batches.",
    runbook: "Webhook delivery backlog: validate TLS, roll workers, replay gradually",
    outcome: "Replay only after successful handshake checks; bulk replay before fixing TLS caused more retries.",
    symptoms: "Webhook delivery lag reached 9 minutes. Checkout remained healthy but downstream order updates were delayed.",
    signal: "webhook lag 9m · TLS handshake errors",
    owner: "Dev Shah",
    timeline: [{ time: "07:50", text: "Webhook delivery lag alert fired", kind: "alert" }, { time: "08:02", text: "Old certificate bundle found on one worker pool", kind: "change" }, { time: "08:26", text: "TLS healthy; queue replay completed", kind: "resolved" }]
  },
  {
    id: "INC-2416",
    title: "Checkout errors during provider brownout",
    service: "checkout-api",
    severity: "P1",
    status: "resolved",
    createdAt: "2026-11-12T16:14:00.000Z",
    resolvedAt: "2026-11-12T16:52:00.000Z",
    duration: "38 min",
    rootCause: "The payment provider had elevated latency and the checkout circuit breaker threshold was too permissive.",
    resolution: "Enabled the secondary provider for eligible cards, lowered the circuit breaker threshold, and monitored authorization success by provider.",
    runbook: "Payment provider degradation: isolate provider, fail over, check authorization mix",
    outcome: "Provider failover reduced customer errors. Do not replay failed authorizations without checking idempotency keys.",
    symptoms: "Authorization failures 11% across regions, provider latency elevated, no recent checkout deploy.",
    signal: "auth failures 11% · multi-region · no deploy",
    owner: "Maya Patel",
    timeline: [{ time: "16:14", text: "Provider health alert fired", kind: "alert" }, { time: "16:26", text: "External provider degradation confirmed", kind: "memory" }, { time: "16:52", text: "Traffic shifted; success rate recovered", kind: "resolved" }]
  }
];

export function toMemory(incident) {
  return [
    `Resolved production incident ${incident.id}: ${incident.title}.`,
    `Service: ${incident.service}. Severity: ${incident.severity}. Symptoms: ${incident.symptoms}`,
    `Verified root cause: ${incident.rootCause}`,
    `Resolution steps: ${incident.resolution}`,
    `Runbook used: ${incident.runbook}`,
    `Postmortem lesson: ${incident.outcome}`
  ].join("\n");
}
