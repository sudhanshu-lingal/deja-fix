# Incident Echo

**Incident response that remembers what worked.** Incident Echo gives an on-call engineer a persistent, searchable record of production incidents, verified root causes, resolutions, runbooks, and postmortem lessons. When a new incident looks familiar, it brings those past outcomes into the response and shows where they came from.

This project is built for the Incident Response Agent challenge in the HackwithHyderabad 4.0 problem statement. It implements a frontend, an Express API, local incident history, and an official Hindsight client integration. Sample records are fictional demo data.

## Start the app

Requirements: Node.js 18 or newer and npm.

```bash
npm install
cp .env.example .env
npm start
```

Open [http://localhost:3000](http://localhost:3000). The app starts in **Local demo memory** mode without credentials. It is usable offline with the included fictional incident history.

## Connect Hindsight

Hindsight Cloud is the quickest way to get the required persistent memory running:

1. Create a Hindsight Cloud account and open **Connect** to create an API key. The official API endpoint shown in the Connect page is `https://api.hindsight.ai`.
2. Add the endpoint and key to `.env`:

   ```dotenv
   HINDSIGHT_BASE_URL=https://api.hindsight.ai
   HINDSIGHT_API_KEY=your_key_here
   HINDSIGHT_BANK_ID=incident-echo
   ```

3. Restart `npm start`. The server creates the `incident-echo` bank, retains the included resolved postmortems once, and the header changes to **Hindsight connected**.

The problem statement lists the promo code `MEMHACK1218` for Hindsight Cloud credits after registration, and requires participants to download and use [Band AI desktop](https://www.band.ai). Keep the API key in `.env`; never commit it or place it in browser code. `.env` is ignored by Git.

### Self-host Hindsight (optional)

With Docker installed and a Groq or OpenAI key for Hindsight's model calls, run a local Hindsight server. This uses the recommended Qwen model from the problem statement:

```bash
mkdir -p .hindsight-data
export GROQ_API_KEY=your_groq_key_here
docker run -d --pull always --name incident-echo-hindsight --restart unless-stopped \
  --shm-size=1g -p 8888:8888 -p 9999:9999 \
  -e HINDSIGHT_API_LLM_PROVIDER=groq \
  -e HINDSIGHT_API_LLM_API_KEY="$GROQ_API_KEY" \
  -e HINDSIGHT_API_LLM_MODEL=qwen/qwen3-32b \
  -v "$PWD/.hindsight-data:/home/hindsight/.pg0" \
  ghcr.io/vectorize-io/hindsight:latest
```

Set this in the app's `.env`, then restart Incident Echo:

```dotenv
HINDSIGHT_BASE_URL=http://localhost:8888
HINDSIGHT_API_KEY=
HINDSIGHT_BANK_ID=incident-echo
```

Hindsight Cloud is still the simplest setup. See the [Hindsight TypeScript SDK guide](https://docs.hindsight.ai/cloud/typescript-sdk/), [API integration guide](https://docs.hindsight.ai/cloud/api-integration/), and [self-host quickstart](https://github.com/vectorize-io/hindsight/blob/main/hindsight-docs/docs/developer/api/quickstart.mdx) for current setup details. Each postmortem is synced once per configured memory bank.

## The memory loop

1. **Retain:** When a responder resolves an incident, they save the confirmed cause, resolution steps, runbook, and what worked or should be avoided. The backend passes this postmortem to Hindsight `retain`.
2. **Recall:** For each triage, the backend asks Hindsight `recall` for memories related to the service and incident signals.
3. **Reflect:** The backend asks Hindsight `reflect` to synthesize the relevant prior outcomes, call out uncertainty, and suggest what to verify. The UI shows the underlying incident memory beside the reflection.
4. **Learn:** The next postmortem is retained in the same bank, so future responses can use new evidence from the team.

The first view automatically triages the sample active incident to make the memory flow visible. You can create a new incident to try another query. The included dataset is synthetic and must not be presented as a real production history.

## What is included

- Responsive incident response console with active incident status, event timeline, first checks, recalled similar incidents, history, runbooks, and a searchable team-memory view.
- Backend API for creating and triaging incidents and saving postmortems.
- Hindsight client kept on the server; API key does not leave the backend.
- Local JSON incident store for a no-credentials demo. When Hindsight is not configured or reachable, the interface labels the fallback **Local demo memory**.
- Example incidents with realistic symptoms, root causes, fixes, and lessons. They are explicitly sample data.
- Draft submission article, social post, demo plan, and video script in [`docs/submission-kit.md`](docs/submission-kit.md).

## Demo flow

1. Open **Live incidents** and point out the P1 checkout error spike.
2. Show **Similar incidents remembered** and open **Team memory** to inspect the source postmortem.
3. Explain the prior evidence: a payment SDK timeout change was fixed by rollback; restarting pods alone did not help.
4. Create a new incident with `checkout-api`, a payment timeout symptom, and a recent deploy. The agent searches memory again.
5. Open the history to see the incident and its source outcome. End on the memory loop: a confirmed fix can be saved as a new postmortem.

For a learning demo, resolve the active sample incident with a confirmed root cause and outcome. With Hindsight connected, its postmortem is retained in the bank and can be recalled in later triage.

## API routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/status` | Hindsight connection and memory mode |
| `GET` | `/api/incidents` | Incident list; optional `?status=open` or `?status=resolved` |
| `GET` | `/api/incidents/:id` | Incident detail |
| `POST` | `/api/incidents` | Create a current incident |
| `POST` | `/api/incidents/:id/triage` | Recall and reflect over similar incidents |
| `POST` | `/api/incidents/:id/resolve` | Save a postmortem and retain it |
| `GET` | `/api/memories/search?q=...` | Search incident memories |
| `POST` | `/api/hindsight/reconnect` | Retry Hindsight connection and pending postmortem sync |

## Project layout

```text
public/             Browser app, styles, and views
server/index.js     Express routes and Hindsight memory workflow
server/seed.js      Clearly labeled fictional demo incidents
docs/               Architecture notes and hackathon submission drafts
data/               Created at runtime; local incident records are gitignored
```

## Prototype boundaries

This is a hackathon prototype, not a production incident platform. It has no login, multi-tenant access control, incident paging integration, or automated production actions. Its local incident store is a JSON file intended for a single local demo. Before using real company incident data, add authentication, authorization, secret management, retention controls, audit logging, and secure shared storage. Recommendations are decision support and must be verified by a human responder.
