# HackwithHyderabad 4.0 submission kit

These are editable drafts for the challenge's article, social post, demo video, live demo, and Hindsight explanation. The problem statement refers to a separate official Content Guide but does not include its detailed word counts or platform requirements. Check that guide before posting, then replace team names and links with the real ones. The incident examples in the app are fictional.

## Project one-liner

**Incident Echo helps on-call engineers move faster by recalling what fixed similar production incidents and learning from each verified postmortem.**

## Article draft

### Production incidents are expensive. Repeating the same investigation makes them worse.

An outage is a poor time to discover that the last engineer who solved the same failure has gone offline. The fix may be buried in a ticket, a chat thread, or an old postmortem. The next responder starts from scratch while customers wait.

Incident Echo is an incident response agent built around a simple idea: a team's past incident outcomes should be available during the next incident. An on-call engineer enters a service, symptoms, and current signals. Incident Echo searches previous postmortems for related cases and surfaces the verified cause, resolution steps, runbook, and lesson about what worked or failed.

Persistent memory is the core of the workflow. Incident Echo uses Hindsight's `recall` operation to retrieve relevant incident memories, then `reflect` to synthesize a response that includes evidence and uncertainty. After an engineer confirms recovery, the engineer saves a postmortem with the root cause, actions taken, runbook, and outcome. The backend sends that verified record through Hindsight `retain`, making it available for future incidents.

The responder stays in control. Suggestions are not executed automatically, and a similarity is not proof that two incidents have the same cause. Engineers still compare today's telemetry, check the runbook, and follow their change controls before acting. This matters because a past mitigation can be unsafe when the current conditions are different.

The demo uses a fictional checkout outage: payment timeouts rise after a deployment. The memory view connects it to previous incidents and makes the different outcomes visible. In one prior event, an SDK timeout change was corrected by rolling back the SDK; restarting pods alone did not help. Another incident linked checkout latency to retry-driven database pool saturation. The agent has to show which evidence matches, rather than hand over a generic checklist.

Incident Echo is a hackathon prototype. Its local mode uses sample data so the workflow can be explored without credentials; the Hindsight Cloud integration is configured with a server-side key. A production version would need authentication, shared storage, access controls, audit trails, and integrations with the team's alerting and incident tools.

The goal is not to replace an incident commander. It is to make the team's hard-won operational knowledge easier to find when every minute matters.

**Project:** Incident Echo  
**Team:** [Team name]  
**Repository:** [GitHub URL]  
**Demo:** [Demo URL or video]

## Social media post draft

Production incidents shouldn't make every on-call engineer start from zero.

We built **Incident Echo**: an incident response agent that uses Hindsight memory to recall similar outages, surface the fix that worked (and what didn't), then learn from a verified postmortem.

Human stays in control. Memory gets better with each incident.

[Demo / repo link]

#HackwithHyderabad #Hindsight #AIAgents #IncidentResponse #DevOps

## Demo video script (about 60 seconds)

**0–8 sec — The problem**  
“A checkout outage starts. The team has solved similar failures before, but the details are scattered across old incident notes.”

**8–18 sec — The incident**  
Show the live P1 card. “Checkout errors jumped after a deploy. The current symptoms include an 18% 5xx rate and payment timeouts.”

**18–34 sec — Memory in action**  
Show similar incidents remembered. “Incident Echo asks Hindsight to recall related postmortems. Here, an earlier payment timeout followed an SDK upgrade. The team rolled it back; restarting pods alone did not help.”

**34–45 sec — Human-led response**  
Show suggested first checks and timeline. “The agent gives us evidence to compare. It does not run production changes. The responder checks the current signals and follows the team's approval process.”

**45–55 sec — Learning**  
Show the postmortem form. “Once the cause and fix are confirmed, the engineer records what worked and what to avoid. The backend retains that verified postmortem in Hindsight.”

**55–60 sec — Close**  
“The next incident starts with the team's memory, not a blank page. This is Incident Echo.”

## Suggested live demo sequence

1. **Show the problem:** open the active fictional checkout incident and read its observable signals.
2. **Show memory is central:** point to the Hindsight status, recall label, source incident, and recorded lesson.
3. **Show the answer gets better with history:** open Team memory and explain that without these prior postmortems, the response has no team-specific evidence.
4. **Ask a second question:** create a new incident with a different service/symptom combination and run triage.
5. **Show the learning loop:** resolve the incident with a clearly marked confirmed cause and outcome; verify the postmortem appears in history and can be searched.

If Hindsight is not connected, the app explicitly labels local demo mode. Do not describe local keyword matching as a Hindsight result.

## Hindsight explanation for judges

Hindsight is the persistent memory system, not a decorative chatbot feature. At startup, Incident Echo creates a dedicated bank and retains the included resolved postmortems once. On each triage, it calls `recall` with service and symptom context; then it calls `reflect` over the incident and returned memories to synthesize relevant prior causes, actions, and cautions. When a human saves a verified postmortem, the backend calls `retain` with its cause, resolution, runbook, and outcome. The UI shows the recalled source so a responder can inspect the evidence behind the recommendation. If Hindsight is disconnected, the UI clearly switches to local demo memory.

## Judging criteria map

| Criterion | Demo evidence |
| --- | --- |
| Innovation (30%) | Postmortem experience is active triage context, not a generic chatbot transcript. |
| Hindsight memory (25%) | Show retain after resolution, recall during triage, and reflect grounded in returned memories. |
| Technical implementation (20%) | Explain the Express API, server-only Hindsight client, validation, local fallback, and human approval boundary. |
| User experience (15%) | Show the active incident, memory source, timeline, first checks, and postmortem workflow in one console. |
| Real-world impact (10%) | Explain how this helps reduce repeat investigations while leaving operational decisions with the responder. |

## Submission checklist

- [ ] Add the GitHub repository URL and ensure `.env` and real company data are excluded.
- [ ] Connect a real Hindsight bank and record the Hindsight-powered demo (not local demo mode).
- [ ] Record the live app flow and verify the postmortem is retained and recalled.
- [ ] Use/download Band AI desktop as required by the problem statement.
- [ ] Complete the official Content Guide's specific article, social, and video requirements for every team member.
- [ ] Add the final demo video URL and project/team details above.
- [ ] Explain the retain/recall/reflect flow and show the source memories to judges.
