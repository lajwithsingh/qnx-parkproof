# ParkProof implementation plan

**Release decision for a parked EV** · Automotive & Mobility · QNX 8.0 on x86-64 QEMU · No physical hardware

A release engineer sees **0 pending requests, 6 shutdown acknowledgments and 2 W of simulated draw**. Hide the ninth meter reading. Two fault pairs explain the trace. Change how the last message travels and when Telemetry shuts down. Repeat with the same hidden sample and identify the pair. Then ask whether any legal shutdown can do it one tick sooner.

ParkProof is the vehicle view and release comparison. Signal Foundry chooses the route and commands, derives the diagnostic rule and explains a failed constraint. The product helps engineers design a shutdown test before shipping an update. Identifying a stuck load still leaves a defect to fix.

[Concept brief](../ParkProof-Idea.md) · [Delivery schedule](#delivery-schedule) · [Reference experiment](#reference-experiment) · [Build tasks](#build-tasks) · [Submission checklist](#submission-checklist)

## Delivery schedule

**Official deadline — Tuesday 15 December 2026, 2 pm EST, equivalent to Wednesday 16 December, 12.30 am IST.** Target submission by **10.30 pm IST on 15 December**, with two hours for upload or form problems. See the [official rules, sections 1, 4 and 6](https://qnx.devpost.com/rules).

### Implementation checkpoint · 15 December

Work was scheduled for 10 am IST. At the 1 pm checkpoint, the [native runner](../guest/runner.c) and six service processes boot in an isolated QNX guest. Both [probe cases](../runs/probe/) and [eight guest traces](../runs/guest/) are available. Rebuild and verify using the [guest guide](guest.md). The measured guest version is QNX 8.0.0. The full dashboard and recorded evidence also work offline.

**Today's remaining schedule · IST**

| By | Deliverable | Fallback |
|---|---|---|
| 14:00 | Preserve the tested build, raw traces and CLI decisions. Confirm registration, source destination and ownership. | Keep the offline replay and tested source snapshot. |
| 16:00 | Rehearse the judge experiment, check the video frame at 1280 × 720, review rights and remove unapproved branding from the recording. | Use an original six-service diagram if asset rights are unclear. |
| 17:00 | Freeze features, test a clean source copy and finish the English demo script. | Defer all stretch work. |
| 20:30 | With authorization, publish source and video, check both signed out and prepare the Devpost form. | Fix access and reproducibility first. |
| 22:30 | Authorized entrant submits and preserves confirmation. | Retain two hours for upload or form issues. |

### Feature priorities and evidence

| Priority | User action | What is working | Remaining acceptance work |
|---|---|---|---|
| P0 | Run the digital twin | Go live forwards QNX IPC while the guest is running. The standalone version replays captures. | Verify the demo host before filming. Use 1.4 s interactive ticks and keep 100 ms benchmark results separate. |
| P0 | Try to break shutdown | Select a loop, freeze Cache, delay Display, withhold an ACK, choose up to two stuck loads or remove one meter sample. | The blind judge challenge hides two random loads and a reading until submission. All 180 pair and gap combinations are tested. |
| P0 | Detect, repair and verify | Diagnosis analyzes masked evidence. Auto-repair retests duplicate suppression and shutdown timing with undo and export. Live runs support one automatic retest. | [Tests](../api/tests/analysis.test.mjs) cover all 264 reference fault and loss combinations. Residual faults still block release. |
| P1 | Specify sensor accuracy | Power computes the maximum guaranteed absolute error and the limiting hypothesis pair from applied off times. | The planned mixed schedule covers 264 cases at ±299 mW and 120 at ±300 mW. |
| P1 | Benchmark QNX performance | Runs shows per-service round trips and pooled latency percentiles across fresh or recorded QEMU boots. | [Recorded batch](../runs/benchmark/planned.json) contains 20 boots and 340 round trips. Keep live-demo timings separate. |
| P0 | Stress a deadline | Compare planned and late with tick 10 hidden. Display moved from 9 to 10 and coverage fell from 264 to 254. | Preserve actual timing if future runs differ. |
| P0 | Block a release | The [CI gate](ci.md) validates the candidate, runs the tests and withholds the package on FAIL or INCONCLUSIVE. The CLI and a fresh QEMU run passed locally. | Run the [workflow](../.github/workflows/parkproof.yml) on GitHub and enable the required status check after repository access is confirmed. |
| P1 | Rewind the event recorder | Messages and the live Recorder join startup, IPC phases, off ACKs, errors, simulated readings and confirmed process exits on a filterable timeline. | Verified in QEMU across eight cases. Select a work event to rewind the car. |
| P1 | Estimate parked drain | Power projects constant simulated watts × hours × vehicles / 1000 in kWh. At 2 W for 30 days, one vehicle uses 1.44 kWh. | Keep the assumptions and units visible in the video. |
| P1 | Teach native IPC | [ParkProof setup guide](https://lajwithsingh.github.io/qnx-parkproof/) includes two narrated videos and the runnable source ZIP. Rebuilt in a clean directory, verified a live guest stream and tested all six worker recoveries. | Add the [bonus URL](bonus.md) to the eligible Devpost entry. |
| P2 | Explain the evidence | Current explanations are deterministic. | An optional assistant may summarize only verified events, reference their IDs and abstain on ambiguity. It cannot set the verdict or see injected truth. Defer until after the core submission. |

**Demo and publication risks.** Judges can evaluate the video alone. Prioritize the native IPC evidence and deadline experiment for the QNX-specific technology bonus. Review the [Devpost rules](https://qnx.devpost.com/rules) before publication. Use cleared visuals, names and audio in the video. No public repository, upload or submission is confirmed here.

## Reference experiment

### One workload, two permitted routes

Use the [rotatable 3D EV wireframe](../web/cutaway.mjs) for both Sensors and Shutdown. Keep the eight virtual inputs attached to their components and use the same six illustrative service locations for live messages and recorded playback. The service freeze test in Sensors checks the QNX timeout, replacement PID, unchanged peer PIDs and replies to identical inputs. It is independent of shutdown policy repair.

Use stable service IDs in this order throughout the tables — **Charge, Cache, AppSync, History, Display, Telemetry**. Model six 1 W switchable loads, initially on. All routing rules, required deliveries, request times, powers and limits belong in scenario data. The readiness vectors below are test expectations. Derive them from work events in the application.

| Tick | Required work | Why it matters |
|---|---|---|
| 1 | Inject R1 `charge_done` at Charge. Fast path forwards to Cache, which forwards to AppSync now and queues History for tick 2. Slow path forwards to AppSync, which queues Cache and a separate `receipt` for Charge at tick 2. | Fast releases Charge at 1. Slow keeps it available for its application receipt. |
| 2 | Slow Cache forwards R1 to History this tick. Both paths must reach History. The regression adds History → Cache for the same R1 and kind. On a return, Cache forwards to History immediately. | A repeated request can keep the system awake. A transport reply and the slow application receipt have distinct meanings. |
| 3 | Inject fresh R2 `refresh` at AppSync. It requests Cache in the same tick. Cache queues R2 `result` for AppSync at 5. | The new work must survive suppression. Cache is free after this dispatch. |
| 5, 7, 9, 10 | AppSync accepts the result at 5, History records it at 7, Display shows it at 9, Telemetry records completion at 10. Each receiver queues the next event before replying. | Only the receiver needs to stay available until each due tick. |

For R1 require Charge, Cache, AppSync and History, plus the slow receipt when applicable. For R2 require both refresh handlers and all four result handlers. Check these sets independently of the generated route. An accepted reply transfers future delivery ownership to the runner. Suppress duplicate processing by `(run, request, kind, recipient)` only when the scenario declares that delivery idempotent. Acknowledge duplicates without forwarding. A repeated key with conflicting content fails validation. Clear state on reset.

Order events by due tick, then by insertion sequence. Include same-tick follow-ups. Count queued future deliveries and in-flight work as pending. Track scheduled shutdown commands separately. Stop after 32 work dispatches in a run if more remain. Preserve pending work and report the incomplete request. Never count exhaustion, timeout or a crashed process as a drained queue. A loop stopped at tick 2 leaves R2 scheduled and unprocessed. Re-run from the start with suppression to show R2 completing.

Each tick finishes due work first, applies legal off commands second, then takes one shared reading. An off command is legal after the service's final required work, including same-tick dispatches. Check the entire replay for later work at an off service. Show the initial 6 W at tick 0 outside the loss budget. A stuck load ignores its sole off command. Software still acknowledges the command. No load comes back on in this experiment.

### What the planner must beat

Use a 12-tick deadline, exact readings, zero to two stuck loads, and at most one missing reading whose position is known. Replay every permitted fault set with every possible erased sample. The following are model results from `node docs/verify-plan.mjs`, conditional on the readiness times above. The script runs on Node 24 without packages. It derives readiness from a hand-written ledger of successful deliveries, checks a late delivery and compares traces across 2,772 timing choices over four start/deadline combinations. The application must generate its own ledger from graph execution.

| Route and policy | Off ticks in service order | Unique single-loss diagnoses | Failing erased ticks |
|---|---|---:|---|
| Slow, immediate | 2, 3, 5, 7, 9, 10 | 244 / 264 | 2 or 9 |
| Fast, immediate | 1, 3, 5, 7, 9, 10 | 254 / 264 | 9 |
| Fast, planned | 1, 3, 5, 7, 9, 11 | **264 / 264** | None |
| Slow, planned with 13 ticks | 2, 4, 6, 8, 10, 12 | 286 / 286 | None |

**Judge action.** Inject Cache and Display, then hide tick 9 on fast immediate. Cache + Display and Cache + Telemetry survive. With Telemetry off at 11, tick 10 reads 3 W for the first pair and 2 W for the second. Repeat the run with the same injection and erasure. Reveal the truth only after recording the answer. Both schedules end at 2 W. A repair improves observability without repairing either load.

**Why 11 fails.** There are 22 hypotheses, including healthy, and 231 unordered pairs. A pair needs different predictions at two or more sample positions to survive any one erasure. With equal loads the two adjacent singleton faults differ only between their commands. The last singleton and healthy differ only from the last command onward. Six disjoint intervals therefore need at least twelve samples. Simultaneous commands cannot distinguish the associated singletons. Two readings per interval suffice because the remaining power steps reveal each load's response. If all first commands must wait until tick 2, tick 1 contributes no distinction and the earliest finish is 13. This proof assumes the stated meter, commands and fault family.

### Planner and repair contract

1. Replay each allowed route without consulting injected truth. Reject incomplete work, invalid edges, missing receipts, cycles and timeouts. Record why. Set each ready tick to the final service work tick, with a minimum of 1. Keep the original graph and any suppression change visible.
2. For equal loads and the base meter, sort readiness times and assign each next command at the later of its ready tick or two ticks after the preceding command. Require one more reading after the last command. Swapping an inverted pair of ready times preserves feasibility, so this gives the earliest possible finish for each route. Use stable ID order for ties. Independently verify every winner by replay. Cross-check small cases with brute force.
3. For each hypothesis predict the sum of loads still uncommanded or stuck, counting each load once. Filter on observed readings only. Return all survivors, a unique answer, or an inconsistency with its first impossible sample. Separately report whether **all** permitted faults and erasures are distinguishable. A successful individual diagnosis cannot certify a whole schedule.
4. For other models use bounded enumeration of legal orders and times, including same-tick commands when allowed. Use integer milliwatts and closed error intervals. A sample separates a pair only if their intervals are disjoint. Touching still overlaps. For independent bounded errors and one erasure, require two separating observations for every pair. Disable equal-load pruning outside its assumptions. Return a collision witness and hidden index when possible.
5. Compare unchanged behavior, suppression alone, immediate off, reorder only, retiming, route changes and their combinations. Then test one or two more ticks and one extra acquisition at each possible tick. Include combinations within those bounds. Respect locked routes and deadlines. Compare direct per-load telemetry separately as extra instrumentation. Report candidates tried, rejected reasons, search limits and verified ties. Budget exhaustion means **unknown** unless a proof covers the remainder.
6. Rank verified choices lexicographically by changed external constraints, extra acquisitions beyond one per tick, then finish tick. Count a relaxed deadline and a changed sampling policy once each. Permitted routes and timing choices are free within existing limits. Show total samples and changed code or policy separately. Prefer the simplest passing baseline on ties. Limit any minimum-cost claim to the declared search space.
7. At 11 ticks, extending to 12 and moving Telemetry to 11 wins under that cost rule. Extending time alone with the old commands still fails. With a locked 11-tick deadline, fast immediate plus a second independent reading at tick 9 also passes if the meter permits it. A copied value adds no observation. Losing both readings in a tick is outside this model.

## Execution and evidence

**Host.** Use plain browser modules shared with Node's built-in tests. Run a local Node static server with no package-install prerequisite. The host owns scenarios, visual playback, the simulated loads, shared meter, loss injection, solver and report. Keep the application usable offline after setup. Drive playback from ordered events. Pausing and scrubbing a recording cannot change guest time.

**QNX.** Use one C service executable with six configurations and an independent runner. The runner owns a bounded work queue and sends one request at a time. Services implement the routing and duplicate decision, record acceptance or command application, and return follow-up work in their replies. The runner enqueues follow-ups after the reply. Never send synchronously back around the service graph. QNX [MsgSend](https://qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/m/msgsend.html) waits for a reply, so nested sends can turn the intended wakeup loop into a deadlock. Use a watchdog covering send and reply, a bounded startup handshake, process cleanup and explicit errors.

**Clock.** Establish guest monotonic origin after all services report ready. Record the tick width, initially 100 ms, with the trace. Use absolute guest deadlines to start each work cycle. Wait for each due handler to complete before issuing its off command. If work spills into the next tick, retain the delay. Tick 1 covers elapsed time from zero up to but excluding one width. Map using `1 + floor((applied_ns - origin_ns) / tick_ns)`. Timestamp command application at the service. Keep intent, application and reply distinct. Use one monotonic guest timebase, integer nanoseconds serialized as decimal strings, and a sequence number to break ties. A command on the right boundary belongs to the next tick. Reconstruct each simulated end-of-tick sample from commands strictly before that boundary, even when the following cycle starts late. Report late work, missed deadlines and incomplete logs. Never substitute intended times. QEMU timing does not establish real vehicle performance.

**Exchange.** Export a versioned JSON scenario and a bounded runner input generated from it. Include permitted edges, requirements, inputs, policy, off schedule and configuration digest. Keep stuck loads and meter gaps on the host. Send a fixed case name to exercise native delays, loops and timeouts. Stream newline-delimited JSON during a live demonstration or import a saved log for replay. Retain raw logs. Only a newly executed plan can produce new guest evidence. The source selector distinguishes host simulation from guest recordings. Adjusting a meter gap or load recalculates the electrical model over the same capture.

| Record | Minimum contents |
|---|---|
| Run header and trailer | Schema version, run ID, scenario digest, build ID, execution source, clock origin and width, final status, event count and pending work |
| Work event | Sequence, event type, request ID, kind, source, recipient, handler PID for guest work, due tick, event time, accepted or suppressed decision, queue depth |
| Off event | Command ID, service, planned tick, actual application time, derived tick and separate acknowledgment |
| Meter event | Sample ID, tick, simulated milliwatts or an explicit gap, acquisition index and error bound |
| Verdict | Delivery coverage, queue status, deadline, power, candidates, distinguishing samples or witness, cost, search completeness and reason |

Store captures under `runs/guest/` and release replays under `runs/release/` with configuration, events, verdict, reproduction command, versions and source. Keep raw guest evidence where relevant. Keep injected truth and unmasked readings in a separate reveal file outside diagnostic inputs. A missing reading must disappear from tooltips, accessible text and the diagnostic export. Reject unsupported schemas, bad digests, duplicate event IDs, invalid clocks, unknown services, malformed records and truncated runs. A well-formed incomplete run remains inspectable with a failure verdict.

Use persistent labels **Browser simulation**, **Synthetic IPC fixture** or **Recorded QNX 8.0 / QEMU** alongside **Simulated power**. Guest recordings require matching raw evidence. A hidden sample is a gap, never zero. Display command status separately from physical truth. The diagnostic module accepts only the public model, applied commands and masked aggregate samples. The planner receives the allowed fault family and loss budget, never the selected faults or the position the judge will hide. Changing hidden metadata must leave its answer unchanged.

## Build tasks

Tasks below retain the original acceptance targets. Checkmarks indicate a working milestone. Named checks and suggested module splits describe intended coverage. Consult the [actual test suite](../api/tests/) and [guest setup](guest.md) for the current commands. The generated routing header replaces a separate input file and all six service instances share one executable. The two-process probe has its own trace. Vehicle playback uses the six-service recordings.

### [ ] 0 · Platform checked and example frozen, confirm repository and event access

- **Scope** — `docs/guest.md`, `guest/probe/`, `scenarios/demo/`, `api/core/events.mjs`, `api/tests/acceptance/parkproof.test.mjs`, `runs/preflight/`.
- Check Devpost access and the public repository destination. Check Node, QEMU, available QNX 8.0 license, SDP environment, x86-64 compiler and compatible guest image. Follow the [SDP Quickstart](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.quickstart/topic/about.html) for the toolchain and [event resources](https://qnx.devpost.com/resources) for access. Use QEMU only. Record actual versions and commands with private details removed.
- Attempt a two-process request immediately. Keep building the host if blocked. Define the scenario and trace schema, golden inputs, required deliveries, independent expected outputs and named acceptance checks before the solver. Make missing implementations visible.
- **Pass** — `scenario_round_trip`, `reject_bad_schema`, `reference_counts`. The [guest guide](guest.md) shows exactly what is available and which execution path is feasible.

### [x] 1 · Show the virtual car first

- **Scope** — `web/index.html`, `web/style.css`, `web/view.mjs`, `api/core/simulator.mjs`, `scripts/dev.mjs`.
- Run `node scripts/dev.mjs`. Put the six labeled loads on one vehicle diagram. Keep the pending count, acknowledgments, shared meter and deadline in view. Align off markers, reading dots and work events to one timeline. Provide run, pause, step, reset and export. Use text and shape as well as color.
- **Pass** — `healthy_shutdown` starts at 6 W and produces `5 5 4 4 3 3 2 2 1 1 0 0`. Pause holds the cursor. Step advances exactly once. Reset cancels old timers. Replaying the export reproduces all logical events. Check keyboard operation and a 1280 × 720 recording viewport.

### [x] 2 · Diagnose without access to the answer

- **Scope** — `api/core/diagnosis.mjs`, `web/faults.mjs`, `web/view.mjs`, `api/tests/diagnosis.test.mjs`.
- Add fault selection, a blind preset, a clickable missing sample, candidate history, reveal and replay. Show the two surviving pairs and highlight the first separating reading. Avoid displaying individual physical state before reveal.
- **Pass** — `lost sample`, `missing boundary`, `last_reading_lost`, `truth_isolation`, `inconsistent_trace`. Check all 22 intact cases and 264 single erasures. Delete tick 9 or any other single sample. No fabricated candidate when a sample matches none.

### [x] 3 · Prove native IPC before expanding it

- **Scope** — `guest/probe/`, `guest/Makefile`, `api/core/import.mjs`, `web/replay.mjs`, `runs/probe/`.
- Build and launch a client and server on QNX 8.0. Correlate send, receive and reply by ID, PID and monotonic time. Use the two-process console probe to test normal and withheld replies. Replay the six-process exchange and timeouts in the vehicle view. Capture the exact build, image setup, boot, transfer, launch and log retrieval steps.
- **Pass** — `qnx_ipc_round_trip`, `guest_timeout`. Require a guest version, two different PIDs and real matched events. With no SDK or guest, keep this task blocked and test synthetic imports separately.

### [x] 4 · Reproduce and stop the wakeup loop

- **Scope** — `api/core/messages.mjs`, `api/core/simulator.mjs`, `scenarios/demo/`, `web/messages.mjs`, `api/tests/messages.test.mjs`.
- Compare the previous graph with the added History → Cache edge. Highlight repeated R1 edges and pending work. Apply suppression, then run R2 on the same service instances. Derive both readiness vectors from completed work.
- **Pass** — `same_id_cycle`, `cycle terminates`, `fresh_request`, `same_id_different_kind`, `required_delivery_missing`, `empty_queue_two_watts`. R1 repeats until the cap without suppression. After suppression, both requests complete, all six commands are acknowledged, pending work is zero and simulated power ends at 2 W.

### [x] 5 · Run six services and import their actual timing

- **Scope** — `guest/service/`, `guest/runner/`, `guest/Makefile`, `scripts/pack.mjs`, `api/core/import.mjs`, `api/tests/import.test.mjs`, `runs/guest/`.
- Generate the runner package from the same scenario used by the browser. Capture healthy, looping, suppressed and fresh-request runs. Show six distinct service PIDs plus the runner. Compare required deliveries, policy decisions and intended order against the host. Report timing differences separately.
- **Pass** — `six_guest_processes`, `guest_cycle_then_fresh_request`, `guest_replay_is_repeatable`, `reject_truncated_log`, `boundary_timestamp`. Replay the same file twice and compare normalized verdicts. For a controlled delay, move Display from tick 9 to 10 on the planned route and hide tick 10. Expect two candidates and 254/264 coverage if all other ticks match. Record the actual measured outcome if timing differs.
- **Host fallback check** — `qnx_package_round_trip`, `missing_reply_detected`, `delayed_command_breaks_separation`. Show the generated guest input and QNX-specific analysis on valid and damaged synthetic logs. Keep synthetic fixtures separate from the verified guest runs.

### [x] 6 · Choose the route and commands together

- **Scope** — `api/core/routes.mjs`, `api/core/planner.mjs`, `api/tests/planner.test.mjs`, `web/compare.mjs`.
- Run the reference table from actual scenario data. Explain why slow cannot meet 12 and fast immediate loses tick 9. Show why holding Telemetry for one tick restores the missing distinction. Export the selected commands and send the package through Task 5 again when available.
- **Pass** — `planned_commands_respect_last_delivery`, `reject_unknown_route`, `joint_plan_beats_immediate`, `slow_only_needs_thirteen`, `solver_matches_exhaustive`. Move the Display result to tick 10. The old tick-9 command now violates delivery order and no 12-tick schedule fits both remaining services at or after tick 10. No hard-coded winner. Verify the planned and applied guarantees independently.

### [x] 7 · Explain the conflict and the cost of a repair

- **Scope** — `api/core/repairs.mjs`, `web/compare.mjs`, `api/tests/repairs.test.mjs`.
- At 11 ticks, show the lower bound and an actual colliding pair on the compressed schedule. Present cost columns, changed settings, winning ties and a replay button. Offer the separate extra-reading option when time is locked. Show why a single collision refutes that schedule and why the bound covers every order.
- **Pass** — `eleven_tick_conflict`, `one_tick_repair`, `extra_sample_repair`, `simplest_passing_baseline_wins`, `search_limit_unknown`. Verify each offered repair with all applicable losses. With an already passing baseline, recommend no change.

### [x] 8 · Compare releases and export a decision

- **Scope** — `web/release.mjs`, `scenarios/demo/`, `runs/demo/`, `docs/demo.md`, `api/tests/release.test.mjs`.
- Fix R1, R2, faults, loss at 9 and deadline 12 across the rows below. Record the changes to code policy, route and schedule separately. Keep the healthy control in a separate run. Never compare a zero-fault control against an injected run as evidence of improvement.

| Version | Policy | Expected evidence under the model |
|---|---|---|
| Previous | Slow, original graph, immediate off | Requests finish, 2 W, two possible fault pairs |
| Regression | Slow, new loop, no suppression | Pending R1, R2 outstanding, run incomplete, final power and guarantee unavailable |
| Suppression only | Slow, new loop, deduplicated, immediate off | Requests finish, 2 W, two possible pairs |
| Repaired test | Fast, new loop, deduplicated, planned off | Requests finish, 2 W, Cache + Display uniquely identified |

- **Pass** — `release_replay`, `identical_external_inputs`, `no_false_healthy`. Import the saved bundle without a network connection. Recompute and match each verdict. A diagnostic pass with persistent draw must still flag the load defect. Show incomplete coverage or unverified guest execution explicitly.

### [ ] 9 · Extend the model · electrical profiles complete, custom topology pending

- [x] Edit all six ratings and meter error in Power. Use integer milliwatts, repeatable bounded noise, public masked readings and closed intervals in the simulation, live stream, replay, energy projection and release decision. The [electrical tests](../api/tests/electrical.test.mjs) cover the 499/500 mW boundary, mixed loads, noisy samples and import validation.
- [x] Verify the [QNX flight recorder](guest.md#flight-recorder-evidence) against captured service startup and cleanup timestamps, delays and timeout traces.
- [ ] Load arbitrary renamed service graphs and search additional schedules for custom electrical profiles. The current comparator audits the existing schedules. The reference optimality proof applies only to equal loads with an exact meter.

- **Scope** — `web/config.mjs`, `scenarios/variants/`, `api/core/diagnosis.mjs`, `api/core/planner.mjs`, `api/tests/models.test.mjs`.
- Load renamed services, a changed graph, unequal powers, bounded error and another deadline from data. Validate positive powers, service references, numeric limits, unique IDs, route permissions and supported fault and loss budgets before replacing the active run.
- **Pass** — `renamed_graph`, `unequal_loads`, `overlapping_error_intervals`, `reject_invalid_config`. At ±500 mW two predictions 1 W apart touch and remain compatible. At ±499 mW they separate. An invalid file preserves the last good run. Do not advertise deferred settings.

## Recording plan

Aim for **2 minutes 55 seconds**. Keep the car, source label and simulated power visible. Capture actual operation and use legible captions. Judges may rely on the video alone.

| Time | What the viewer sees | Point to make |
|---|---|---|
| 0–15 s | Freeze on 0 pending, 6 acknowledgments, 2 W | A software shutdown can look complete while a load still draws power. |
| 15–35 s | Open Controls, boot QNX and inspect one recorded message. | Show the runner, six PIDs and actual timing. Clearly label meter simulation. |
| 35–55 s | Select Wakeup loop and inspect repeated History → Cache events. | The dispatcher stops at 32 with two items pending. |
| 55–75 s | Suppress duplicates, then inspect the fresh R2 result. | Required work completes and the residual draw remains. |
| 75–100 s | Let a judge choose two stuck loads. Use Cache and Display with tick 9 missing for the scripted example. | Two explanations survive the immediate strategy. |
| 100–125 s | Compare the three coverage scores, optimize, inspect tick 10 and reveal. | The planned test identifies Cache and Display while 2 W persists. |
| 125–145 s | Hide tick 10 on both planned and delayed runs. Inspect Display's applied time. | A single late command cuts coverage from 264 to 254 under the model. |
| 145–160 s | Show the failed decision and export its evidence. | A diagnostic success leaves a power defect to fix. |
| 160–175 s | Run the healthy control separately, then show the 11-tick constraint or fleet estimate. | Explain what the model guarantees and its limits. |

See the [recording script](demo.md) for the exact control sequence.

## Submission checklist

Use [Devpost's official requirements and judging criteria](https://qnx.devpost.com/rules). The four scored dimensions have equal weight. Make each verifiable in the first screen of the README and the video.

| Dimension | Concrete evidence |
|---|---|
| Technical implementation | Specific QNX source files and functions, build commands, matched IPC events, timing deviation and a repeatable test |
| Design | One coherent vehicle view, readable missing sample, reversible controls, accessible status text and a one-click replay |
| Potential impact | A release engineer can reproduce a wakeup regression, verify required deliveries and isolate two simulated defects. Explain why actual IPC timing matters to the result. |
| Innovation and AI creativity | Show the route and shutdown decision together, compare simpler choices, let the judge remove evidence and explain the proof. Describe the actual algorithm and any AI assistance accurately. |

- [ ] Confirm entrant eligibility, team authority, registration and **one** category. Automotive & Mobility is the proposed choice. Explain original work done during the event. Follow the current form and rules.
- [ ] Publish the authorized source on GitHub, GitLab or Bitbucket with a detectable open-source license, required original assets and dependency notices. Check the repository header for license detection. Exclude credentials, licensed SDK contents, private images and personal data.
- [ ] Include English setup, build, test, run and replay instructions with QNX version, target and toolchain. Point directly to the QNX implementation and evidence. State known limits and blocked checks. Verify a clean checkout with no local paths or undeclared dependencies.
- [ ] Record a working demonstration on the intended platform and keep it under three minutes. Use cleared visuals and audio. Upload publicly to YouTube. Check playback and the repository in a signed-out session.
- [ ] Complete the English project description, features, links, platform evidence and category. Enter the [published tutorial URL](bonus.md) in the dedicated bonus field. Prioritize the native IPC demonstration over extra content.
- [ ] Preserve the tested revision and evidence bundle. Obtain the authorized submission confirmation before the cutoff. Keep judging access free and available through 29 January 2027. Verify the final links again.

**Claims boundary.** Report simulated watts, logical ticks, observed guest timing and exhaustively checked cases with their assumptions. Make no claim of vehicle battery savings, production safety, universal optimality, worldwide novelty or guaranteed placement.
