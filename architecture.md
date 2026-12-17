# Incident Echo architecture

## User workflow

```text
New incident signals
        |
        v
Express API -----> Hindsight recall (similar prior incidents)
        |                         |
        |                         v
        |              Hindsight reflect (evidence-based synthesis)
        |                         |
        +-------------------------+
                                  v
                    Responder sees source + advice
                                  |
                                  v
             Verified root cause / fix / lesson captured
                                  |
                                  v
                    Hindsight retain (postmortem)
```

## Hindsight operations

| Operation | Trigger | Data passed |
| --- | --- | --- |
| `createBank` | Server startup | Mission and a cautious, literal disposition for production support |
| `retain` | First connected startup and resolved postmortem save | Incident ID, service, severity, symptoms, verified root cause, resolution, runbook, and outcome |
| `recall` | Incident triage or memory search | Service, incident title, symptoms, and optional extra query |
| `reflect` | Incident triage | Current signals and recalled memory text; requests matching cases, evidence-backed checks, failed/risky approaches, uncertainty, and recovery verification |

Hindsight runs in the backend. If the key is absent, the app uses a clearly labeled local demo search over its JSON fixture data. Hindsight recommendations never execute changes.

## Trust and safety decisions

- Only a responder's saved postmortem is added after resolution; model-generated triage text is not automatically retained as fact.
- Root cause and actions are separate fields from suggestions, helping distinguish evidence from hypotheses.
- Each recommendation is paired with its source incident and outcome when available.
- Human verification and normal change controls remain part of the UI.
- Input sizes are bounded, errors are returned without key material, and secrets remain server-side.

## Production follow-ups

Add organization login and role checks, tenant-aware Hindsight banks, shared transactional storage, request and audit logs, data deletion/export, alert-provider integrations, and an evaluation set with known similar and novel incidents. Measure recommendation accuracy, source faithfulness, time-to-mitigation, and whether failed steps are correctly surfaced before broad deployment.
