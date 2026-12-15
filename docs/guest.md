# Build and run ParkProof on QNX

Tested 15 December 2026 on x86-64 Ubuntu 26.04, Node 24.24.0, QEMU 10.2.1 with software emulation, and a QNX 8 SDK installed in `~/qnx800`. The target reports **QNX 8.0.0** via `uname`. The x86-64 cross-compiler uses GCC 12.2.0. These are local observations. The guest version string alone does not identify the installed SDK patch set.

## Prerequisites

Use a licensed QNX 8.0 development installation with x86-64 support. Follow the [QNX installation guide](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.quickstart/topic/install_host.html) if needed. On the host, use Bash, GNU Make, Node 24 and `qemu-system-x86_64`. No guest network, KVM, SSH credentials, separate OS download or full disk image is required for this experiment. The optional [host check](../scripts/check-qemu.sh) also tests FAT, ISO and QCOW2 and requires additional tools listed in that script.

## One-command live demo

From the repository root, run `bash scripts/live.sh` with the prerequisites above installed. The script uses the active QNX environment or loads `~/qnx800/qnxsdp-env.sh`. For a different installation use `PARKPROOF_SDP=/path/to/qnx800 bash scripts/live.sh`. It builds both private images and starts a loopback server. If the default port is busy, use the alternative URL printed in the terminal.

Open the URL, click the driver door switch and look for the QNX PID and reply time. For shutdown traffic choose **Shutdown → Go live**. Stop the server with Ctrl+C. To explore without installing the SDK, download and open `ParkProof.html` locally. That path uses simulations and saved guest traces.

## Rebuild and capture

From the project root in Bash, change the SDK path if necessary.

```bash
source scripts/qemu-env.sh
source "$HOME/qnx800/qnxsdp-env.sh"
command -v make qcc mkifs qemu-system-x86_64
make -C guest image sensors
node scripts/qemu.mjs probe
node scripts/qemu.mjs timeout
node scripts/qemu.mjs planned
```

The [Makefile](../guest/Makefile) builds the [probe](../guest/probe/main.c), [runner](../guest/runner.c) and minimal [boot image](../guest/parkproof.build) using `qcc -Vgcc_ntox86_64` and `mkifs`. [pack.mjs](../scripts/pack.mjs) converts the scenario graph and planner schedules into C tables. The guest receives no stuck-load answer or hidden meter value. The build fingerprint covers the runner source and generated routing tables. The scenario fingerprint covers the JSON model. Keep all compiler products, SDK files, images and licenses private. Build outputs live under ignored `.parkproof/guest/`.

[The launcher](../scripts/qemu.mjs) boots one disposable VM per test. It uses QEMU TCG with `-cpu max`, 512 MiB RAM, `-nic none`, serial stdio and the multiboot IFS as the kernel. At the ready marker it writes a fixed case name, collects newline-delimited JSON and terminates QEMU after the end marker. The host watchdog is 22 seconds for benchmarks and 36 seconds for interactive runs. Firmware diagnostics may include ACPI and PCID warnings. The determining evidence is a validated, complete sequence of guest records. Timestamps measure time inside this emulated system.

**Regenerating evidence replaces matching local recordings.** Preserve any earlier captures you want to compare before rerunning. After changing the graph, guest runner or schedules, rebuild the image, regenerate all recordings, rerun tests and repackage.

```bash
node scripts/qemu.mjs all
node scripts/report.mjs
node scripts/offline.mjs
node --test --test-isolation=none api/tests/acceptance/parkproof.test.mjs api/tests/*.test.mjs
node scripts/verify-plan.mjs
node scripts/dev.mjs
```

## Run a live demonstration

At [the local dashboard](http://127.0.0.1:4173/), choose **Go live**, **Controls → Stream live QNX**, or **Judge challenge → Start live challenge**. The loopback server accepts one same-origin run at a time. It starts a fresh VM and selects the requested guest mode through serial input. Access the dashboard via the exact loopback URL. The standalone file uses the same challenge logic with a recorded guest.

The guest flushes each IPC result immediately after it returns, followed by a boundary marker as each tick closes. The browser validates each prefix against the model and renders only received events. Each animated signal path represents a logical delivery via the runner. The arrow takes 350 ms for legibility. The 1.4-second interactive ticks include a 370 ms interval between consecutive same-tick work items. The Display stress case grants its deliberately scheduled delay plus one second for the reply. A frozen Cache and a missing Display ACK retain the original one-second timeout. Use the 100 ms benchmark for timing comparisons.

The final trailer and server verification are both required to promote a live run to a replay. Pause, speed and scrub controls return after capture. Cancelling the request terminates its guest. A failed stream leaves the previous recording intact. Only a regular live run updates that scenario in page memory. A blind round uses a separate temporary capture to keep its answer out of the workspace and export controls.

Verify all eight live cases directly against the private image with `node scripts/check-live.mjs`. To exercise the late case alone, use `node scripts/check-live.mjs late`. This check validates the live event sequence, counts meter boundaries and measures delivery arrival before the VM finishes. It leaves benchmark files untouched.

## How to read the traces

| Case | Expected evidence |
|---|---|
| [probe](../runs/probe/probe.ndjson), [timeout](../runs/probe/timeout.ndjson) | Distinct client/server PIDs and R1, followed by a reply or two-second timeout |
| [baseline](../runs/guest/baseline.ndjson), [loop](../runs/guest/loop.ndjson) | Original route completes. With the extra edge and no suppression, 32 dispatches leave two items pending. |
| [suppressed](../runs/guest/suppressed.ndjson) | Duplicate R1 is acknowledged without forwarding and R2 reaches Telemetry. |
| [fast](../runs/guest/fast.ndjson), [planned](../runs/guest/planned.ndjson) | Telemetry off moves from tick 10 to 11. Each trace records 11 deliveries and six commands. |
| [late](../runs/guest/late.ndjson) | Display receives its off request at tick 9 and waits until tick 10 to apply it. |
| [freeze](../runs/guest/freeze.ndjson), [lost](../runs/guest/lost.ndjson) | Cache stalls during R1 or Display withholds its off reply. The one-second watchdog interrupts the run. |

Each service gets a separate process and channel. In `handler` it receives a command via `MsgReceive` and returns follow-up work via `MsgReply`. The runner's `dispatch` uses `MsgSend` and arms `TimerTimeout` for both send and reply. Arrows represent logical forwarding through the runner. The event PID identifies the actual recipient. The header lists the six PIDs in Charge, Cache, AppSync, History, Display, Telemetry order. The log stores monotonic nanoseconds as decimal strings. For an off command, `applied` is measured at the service, and `end` is measured after the sender returns.

[Validation](../api/core/guest.mjs) checks the model and build, process identities, routing, sequence, timing, queue depths and trailer before replay. The event schedule is compared with an independently executed host model. Timing deviations remain visible. Hashes identify compatible inputs and do not authenticate the logger. A missing reply leaves the physical outcome unknown. The timeout and loop cases have no final power verdict.

## Flight recorder evidence

Use **Messages** on a recording or **Recorder** while streaming. In [runner.c](../guest/runner.c), the schema 2 header records launch, each child's first timestamp in the handler, and the runner's readiness timestamp after each handshake. The trailer records dispatch completion and the six timestamps taken after successful waitpid calls during cleanup. These observations bound process lifetimes. They do not measure kernel scheduling or the exact instant of process death. A failed cleanup invalidates the capture.

The [recorder](../api/core/flight.mjs) merges those observations with IPC exchanges and simulated meter boundaries. The monotonic clock origin follows startup. Work goes in its receive tick, off commands in their application tick and missing replies in their scheduled tick. Check **Delay Display by one tick** to see send, receive, application and return times separately. **Freeze Cache** shows the sender's timeout alone. **Messages → Event table** opens the full tick log. Live mode preserves the final recorded values only after validation. Old runner fingerprints require their matching dashboard build.

The power model belongs to the host. Replaying raw NDJSON applies the current settings. Exported JSON retains the electrical profile and masked observations. A release can pass within meter tolerance if only the healthy candidate remains, all modeled losses are covered and the other checks pass. Readings below tolerance alone do not certify shutdown. See [electrical profiles](../README.md#electrical-profiles).

## Use the release check

```bash
node scripts/verify.mjs runs/guest/planned.ndjson none 9
node scripts/verify.mjs runs/guest/planned.ndjson Cache,Display 9
node scripts/verify.mjs runs/guest/late.ndjson Cache,Display 10
node scripts/verify.mjs runs/guest/planned.ndjson none 12
```

Each command writes a JSON decision. Exit codes are **0 PASS**, **1 FAIL**, **2 INCONCLUSIVE**. The examples return 0, 1, 1 and 2. A raw trace accepts up to two comma-separated simulated loads and one hidden tick. Use `none` to clear either. With no overrides, the defaults are Cache and Display with tick 9 hidden, or tick 10 for the delay case. A masked JSON run exported by the dashboard already contains the public samples and can be passed as the sole argument. A browser-only simulation cannot certify a native pass. A pass concerns this test model only.

## Interactive sensor guest

With the SDK environment loaded, run `make -C guest sensors`, then `node scripts/check-sensors.mjs` and `node scripts/dev.mjs`. Select **Sensors**. The first change boots the private sensor image. The server reuses this isolated QEMU guest for subsequent inputs until 60 seconds of inactivity or another shutdown experiment. Each sample includes all eight virtual readings, so actions in another tab do not supply any part of the input. Samples run sequentially.

The [sensor runner](../guest/sensors.c) dispatches each sample to six child processes using QNX message passing. Each service returns a bit mask of active inputs, a modeled draw and a monotonic receive timestamp. Each service contributes power once, even when two inputs activate it. The display follows a selected sensor request and shows the returning packet after verification. Times measure the native IPC round trip inside QEMU. The simulation uses illustrative thresholds and nominal loads. There is no connection to a physical vehicle.

| Virtual input | Wake condition | Service | Simulated draw |
|---|---|---|---:|
| Charge port or battery temperature | Plugged in or ≥45 °C | Charge | 1.8 W |
| Key fob | Nearby | Cache | 0.8 W |
| Phone | Syncing | AppSync | 2.4 W |
| Tailgate | Open | History | 0.6 W |
| Driver door or seat | Open or occupied | Display | 10.8 W |
| Rear tire pressure | Below 30 psi | Telemetry | 1.6 W |

The server verifies replies against the exact input, sample number, process roster, timing order, causes and wattages. The browser retains the last verified values on error. [Sample native response](../runs/sensors.json). The independent sensor image preserves compatibility with existing shutdown traces. The offline version computes sensor responses locally and omits native process IDs and timings.

### On-car service recovery

Rebuild the sensor image after changing `guest/sensors.c`. Run `node scripts/check-recovery.mjs` to test all six workers. The optional `--record` flag replaces the six default-input recordings in `runs/recovery.json`. Rebuild the standalone package with `node scripts/offline.mjs` to embed the updated recordings.

**Sensors → Inject fault** posts a service index and all eight input readings to the loopback server. The sensor supervisor first checks the six workers, then sends the selected child a probe that withholds its reply. The supervisor sets a one-second QNX IPC timeout. Only after `ETIMEDOUT` does it terminate and reap its own unresponsive child, create a replacement and repeat the same snapshot. The other five workers stay alive. The server restricts the selector to the six lab indices. The client never supplies a PID.

The host and dashboard verify the event sequence, timestamps, input values, runner identity, changed service PID, five unchanged peer PIDs and the wake reasons and draw for all six replies. A truncated stream or missing commit leaves the result unverified. The animation paces these records for readability. The repair is limited to the stalled lab worker. It cannot repair a physical component.
