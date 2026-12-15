# ParkProof — a parked EV that diagnoses its own shutdown on QNX 8.0

> **Every service says "I'm off". The battery meter says 2 W is still flowing. Which ones lied?**
> ParkProof answers that question with real QNX 8.0 message passing, a shutdown planner and a diagnostic engine that only trusts the evidence.

| | |
|---|---|
| 🌐 **Live page (start here, no install)** | **https://lajwithsingh.github.io/qnx-parkproof/** |
| 🚗 **Interactive dashboard in the browser** | https://lajwithsingh.github.io/qnx-parkproof/ParkProof.html |
| 🎓 **Codelab (11 steps, ~45 min)** | **https://lajwithsingh.github.io/qnx-parkproof/tutorial/**: build a QNX 8.0 MsgSend/TimerTimeout lab in C, boot it in QEMU, diagnose real traces |
| 🎬 **Demo video (2:42)** | **https://youtu.be/L3O1DBvP2NU**: problem, solution and a live run on real QNX 8.0 guests |
| 🏁 **Hackathon category** | Automotive & Mobility (QNX Global Hackathon 2026) |
| 🧰 **Built with** | QNX SDP 8.0 · `qcc` (GCC 12.2, `gcc_ntox86_64`) · `mkifs` · QEMU x86-64 · Node.js 24 · three.js |
| 📄 **License** | [MIT](LICENSE) |

---

## 1. What ParkProof does and why it exists

### The problem

A modern car is a network of software services sitting on top of switchable electrical loads. When the car parks, every service is told to shut down. Two things routinely go wrong:

1. **Software keeps waking itself up.** A software update adds one extra forwarding route, and the same request bounces between services forever. The queue never drains and the car never sleeps.
2. **Software says "off" while the hardware stays on.** A service acknowledges its shutdown command, but its load (a display back-light, a modem, a cache SSD) keeps drawing power. 2 W for a 12-hour park is **24 Wh lost every night**, and the logs look perfect.

Teams usually have only **one shared battery meter**, sampled occasionally, and sometimes a reading is missing. If you switch everything off at once, the meter tells you *something* stayed on, but not *what*.

### The idea

ParkProof treats the **shutdown schedule as a diagnostic experiment**. The order and timing in which services are switched off decides which faults the single shared meter can tell apart. ParkProof:

| Step | What happens | Where it lives |
|---|---|---|
| 1. **Run** | Six independent service processes (Charge, Cache, AppSync, History, Display, Telemetry) run on **QNX 8.0** inside QEMU and talk with native `MsgSend` / `MsgReceive` / `MsgReply` IPC. | [`guest/runner.c`](guest/runner.c) |
| 2. **Record** | Every message is timestamped on the QNX monotonic clock (nanoseconds) and streamed to the host as NDJSON. | [`runs/guest/`](runs/guest/) |
| 3. **Validate** | The host replays an independent model and rejects any trace whose routing, order, PIDs, queue depths or trailer do not match. | [`api/core/guest.mjs`](api/core/guest.mjs) |
| 4. **Plan** | A planner chooses the message route and off-order so that, even with one meter reading missing, every possible stuck-load pair is distinguishable. | [`api/core/planner.mjs`](api/core/planner.mjs) |
| 5. **Diagnose** | A diagnosis engine that is *never shown the injected fault* checks all candidate fault sets against the meter and names the stuck loads, or honestly reports what is still ambiguous. | [`api/core/diagnosis.mjs`](api/core/diagnosis.mjs) |
| 6. **Gate the release** | A CI release gate re-derives the verdict from raw evidence and blocks the update if anything is still drawing power, late, looping or unanswered. | [`scripts/gate.mjs`](scripts/gate.mjs), [`.github/workflows/parkproof.yml`](.github/workflows/parkproof.yml) |

### Why QNX is the right foundation

| QNX property | How ParkProof depends on it |
|---|---|
| Synchronous message passing (`MsgSend` blocks until `MsgReply`) | A reply *is* the acknowledgement. There is no hidden queue between "sent" and "applied", so every timestamp means something. |
| `TimerTimeout` on send **and** reply | A frozen worker is detected in exactly one second, and the runner can tell "never received" from "received but never replied". |
| Process isolation + microkernel | Each service is its own process with its own channel. A failed worker is replaced by a new PID, and recovery is verified on identical inputs. |
| Deterministic, monotonic clock | Delivery order and lateness are measured on the guest, not guessed by the host. |
| Tiny boot image (`mkifs`) | The whole experiment boots from a 20 MB IFS with no disk, no network and no SSH in under a few seconds of QEMU time. |

### What is real and what is simulated

| Real (measured on QNX 8.0) | Simulated (clearly labeled in the UI) |
|---|---|
| Six QNX processes, channels, PIDs | The car body, sensors and wiring |
| `MsgSend` / `MsgReceive` / `MsgReply` exchanges | Electrical loads (illustrative constant draws, integer mW) |
| Send, receive, apply and return timestamps in ns | The shared power meter and its tolerance |
| Timeouts, frozen workers, worker replacement | Which loads are stuck (injected, hidden from the diagnosis) |

ParkProof does **not** claim to measure a real vehicle battery. It tests software behaviour under stated assumptions, which is exactly what you want *before* a release reaches a car.

---

## 2. Quick start

### Path A — zero install (judges: start here, ~3 minutes)

1. Open the **[live page](https://lajwithsingh.github.io/qnx-parkproof/)** and press **Open the dashboard**.
   (Offline alternative: download [`ParkProof.html`](ParkProof.html) and double-click it. It is one self-contained file with all eight QNX recordings embedded.)
2. **Sensors → driver door.** Open the door: a message flies to the Display service on QNX and the reply wakes a 10.8 W load. Close it again.
3. **Inject fault → Display.** Display's process stops answering. After exactly 1 s the timeout fires, ParkProof spawns a new worker (new PID) and verifies all six replies on the same inputs.
4. **Shutdown → Replay.** All six services confirm "off", the queue is empty… and the meter still shows **2 W**.
5. **Find the drain.** One meter reading (tick 9) is missing, so two answers remain: Cache is certain, the second load is Display *or* Telemetry.
6. **Retest with a longer gap.** The planner moves Telemetry's off command one tick later. Now only **Cache + Display** match. The release stays blocked.
7. **Judge challenge.** Two hidden loads are stuck and one random reading is missing. Can you beat the diagnosis engine?

### Path B — run the source dashboard locally (Node 24, no npm install)

```bash
git clone https://github.com/lajwithsingh/qnx-parkproof.git
cd qnx-parkproof
node scripts/dev.mjs            # serves http://127.0.0.1:4173
```

There are no dependencies to install. The server uses only Node's standard library and three.js is vendored in [`web/vendor/`](web/vendor/).

### Path C — live QNX 8.0 in QEMU (the full experience)

**Tested configuration**

| Item | Version used |
|---|---|
| QNX | **QNX SDP 8.0** (QNX Everywhere, free non-commercial licence), target reports `QNX 8.0.0` |
| Target | **QEMU x86-64** (`qemu-system-x86_64` 10.2.1, TCG, `-cpu max`, 512 MiB, `-nic none`) |
| Toolchain | `qcc -Vgcc_ntox86_64` (GCC 12.2.0), `mkifs` |
| Host | Ubuntu 26.04 x86-64, Bash, GNU Make, Node.js 24 |

**1. Install prerequisites**

```bash
sudo apt install qemu-system-x86 make
# Node.js 24: https://nodejs.org/   (no npm packages needed)
# QNX SDP 8.0 with the x86-64 target: https://www.qnx.com/products/everywhere/
```

**2. Load the QNX environment and check the tools**

```bash
source ~/qnx800/qnxsdp-env.sh
command -v qcc mkifs make node qemu-system-x86_64
```

**3. One command: build the QNX images and start the live server**

```bash
bash scripts/live.sh
# custom SDK location:
PARKPROOF_SDP=/path/to/qnx800 bash scripts/live.sh
```

`live.sh` runs `make -C guest image sensors` (cross-compiles the runner, probe and sensor bus with `qcc`, packs them into bootable IFS images with `mkifs`) and then starts `scripts/dev.mjs`. Open the printed URL, click the driver door and you will see a **real QNX PID and a measured round-trip time in microseconds**. Choose **Shutdown → Go live** to boot a fresh guest and stream all six services live.

**4. Rebuild and capture evidence by hand**

```bash
source scripts/qemu-env.sh
source "$HOME/qnx800/qnxsdp-env.sh"
make -C guest image sensors      # -> .parkproof/guest/parkproof.ifs, sensors.ifs
node scripts/qemu.mjs probe      # two-process IPC smoke test
node scripts/qemu.mjs planned    # boot QNX, run the planned shutdown, save NDJSON
node scripts/qemu.mjs all        # regenerate every recorded scenario
node scripts/report.mjs          # release comparison report
node scripts/offline.mjs         # re-embed recordings into ParkProof.html
```

Build products, SDK files and boot images stay in the ignored `.parkproof/` directory. No QNX binaries are committed to this repository.

**5. Test**

```bash
node --test --test-isolation=none api/tests/acceptance/parkproof.test.mjs api/tests/*.test.mjs
node scripts/ci.mjs candidate     # same release gate that GitHub Actions runs
node scripts/check-live.mjs       # verify all eight live cases against the QNX image
```

---

## 3. Architecture

### 3.1 System overview

```mermaid
flowchart LR
  subgraph Browser["Browser — dashboard (web/)"]
    UI["3D cutaway car<br/>three.js"]
    REC["Flight recorder<br/>& replay"]
    DIAG["Diagnosis view<br/>& judge challenge"]
  end

  subgraph Host["Linux host — Node.js 24 (no npm deps)"]
    DEV["scripts/dev.mjs<br/>loopback HTTP server"]
    QEMU_L["scripts/qemu.mjs<br/>disposable VM launcher"]
    CORE["api/core/*<br/>validator · planner · diagnosis · release gate"]
  end

  subgraph VM["QEMU x86-64 — QNX 8.0 guest (IFS boot, no disk, no network)"]
    RUN["parkproof-runner<br/>(dispatcher)"]
    S1["Charge"]:::svc
    S2["Cache"]:::svc
    S3["AppSync"]:::svc
    S4["History"]:::svc
    S5["Display"]:::svc
    S6["Telemetry"]:::svc
  end

  UI -- "fetch / streaming HTTP" --> DEV
  DEV --> CORE
  DEV --> QEMU_L
  QEMU_L -- "serial stdio: case name in,<br/>NDJSON records out" --> RUN
  RUN -- "MsgSend + TimerTimeout" --> S1 & S2 & S3 & S4 & S5 & S6
  S1 & S2 & S3 & S4 & S5 & S6 -- "MsgReply (follow-up work / off ACK)" --> RUN
  CORE -- "validated events" --> REC
  CORE -- "masked meter evidence" --> DIAG

  classDef svc fill:#0f3b33,stroke:#18e3ad,color:#fff;
```

### 3.2 Inside the QNX guest

```mermaid
sequenceDiagram
  autonumber
  participant H as Host (qemu.mjs)
  participant R as parkproof-runner
  participant C as Cache (pid N)
  participant D as Display (pid M)
  H->>R: "planned\n" over serial
  R->>R: fork() 6 services, ChannelCreate / ConnectAttach
  R-->>H: header {pids, build hash, ready ts}
  loop every tick (100 ms benchmark / 1.4 s interactive)
    R->>C: MsgSend(work R1) + TimerTimeout(1 s)
    C->>C: MsgReceive · clock_gettime(recv)
    C-->>R: MsgReply(follow-up → Display)
    R-->>H: {"ev":"work","send":…,"recv":…,"ret":…}
    R->>D: MsgSend(off) 
    D-->>R: MsgReply(off ACK, applied ts)
    R-->>H: {"ev":"off",…} + tick boundary
  end
  R->>R: waitpid() all six
  R-->>H: trailer {dispatched, pending:0, exit ts} + PP_END
```

### 3.3 Repository map

| Path | Language | Role |
|---|---|---|
| [`guest/runner.c`](guest/runner.c) | C (QNX) | Shutdown runner. Forks six services, dispatches work with `MsgSend` + `TimerTimeout`, records ns timestamps, emits NDJSON. |
| [`guest/sensors.c`](guest/sensors.c) | C (QNX) | Interactive sensor bus: eight virtual inputs, six services, fault injection and worker replacement. |
| [`guest/probe/main.c`](guest/probe/main.c) | C (QNX) | Minimal two-process IPC probe (reply and timeout cases). |
| [`guest/parkproof.build`](guest/parkproof.build) | mkifs buildfile | 20 MB bootable image: `procnto-smp-instr`, serial driver, runner. |
| [`guest/Makefile`](guest/Makefile) | Make | `qcc -Vgcc_ntox86_64` builds + `mkifs` images. |
| [`scripts/pack.mjs`](scripts/pack.mjs) | Node | Compiles the scenario graph and planner schedule into C routing tables (`routes.h`). |
| [`scripts/qemu.mjs`](scripts/qemu.mjs) | Node | Boots one disposable QEMU VM per test, drives it over serial, collects NDJSON, enforces a watchdog. |
| [`scripts/dev.mjs`](scripts/dev.mjs) | Node | Loopback server: static dashboard + live streaming endpoints. |
| [`api/core/`](api/core/) | Node (ESM) | Validator, simulator, planner, diagnosis, electrical model, recovery check, benchmark, release decision. Shared by host and browser. |
| [`web/`](web/) | Browser ESM | Dashboard: 3D cutaway, replay, flight recorder, power view, judge challenge. |
| [`scenarios/demo/vehicle.mjs`](scenarios/demo/vehicle.mjs) | Node | The service graph, routes, loads and deadlines. Swap this to model a different vehicle. |
| [`runs/`](runs/) | NDJSON / JSON | Recorded QNX evidence for every scenario. |
| [`api/tests/`](api/tests/) | `node --test` | 15 unit suites + an acceptance test. |
| [`tutorial/`](tutorial/) | HTML + C | Codelab: QNX IPC timeouts, with a runnable lab in [`tutorial/lab/ipc.c`](tutorial/lab/ipc.c). |
| [`ParkProof.html`](ParkProof.html) | HTML | Single-file offline build of the dashboard with all recordings embedded. |

### 3.4 Data flow from raw QNX evidence to a release verdict

```mermaid
flowchart TD
  A["QNX NDJSON trace<br/>(runs/guest/*.ndjson)"] --> B{"Validator<br/>api/core/guest.mjs"}
  B -- "model / order / PID / trailer mismatch" --> X["Rejected<br/>(never replayed)"]
  B -- "valid" --> C["Flight recorder<br/>api/core/flight.mjs"]
  C --> D["Electrical model<br/>api/core/electrical.mjs"]
  D --> E["Masked meter trace<br/>(one reading hidden)"]
  E --> F["Diagnosis<br/>api/core/diagnosis.mjs<br/>(no access to injected faults)"]
  F --> G{"Release gate<br/>api/core/release.mjs"}
  G -- "loads stuck, late, looping or timed out" --> H["BLOCK + evidence"]
  G -- "healthy, 0 pending, 6 timely ACKs, coverage met" --> I["PASS"]
  F -- "ambiguous" --> P["Planner<br/>api/core/planner.mjs<br/>propose longer gap / extra sample"]
  P --> A
```

### 3.5 Scenarios recorded on QNX

| Scenario | What it shows | Expected verdict |
|---|---|---|
| `baseline` | Original route, healthy services | Completes |
| `loop` | Update adds an extra edge; R1 bounces, 32 dispatches, 2 items left pending | Blocked — wake-up loop |
| `suppressed` | Duplicate R1 acknowledged without forwarding; new request R2 still reaches Telemetry | Loop fixed |
| `fast` | Immediate shutdown, Telemetry off at tick 10 | 2 W left, ambiguous diagnosis |
| `planned` | Planner moves Telemetry off to tick 11 | Cache + Display identified |
| `late` | Display receives off at tick 9 but applies it at tick 10 | Blocked — late command |
| `freeze` | Cache stalls during R1, 1 s watchdog fires | Blocked — no final power verdict |
| `lost` | Display withholds its off reply | Blocked — physical outcome unknown |

### 3.6 Diagnosis guarantees

| Electrical preset | Rated total | Meter error | Guaranteed diagnoses (planned capture) |
|---|---:|---:|---:|
| Reference | 6 W | Exact | 264 / 264 single-missing-reading cases |
| Mixed loads | 18 W | ±100 mW | 264 / 264 |

The planner reasons over 22 candidate stuck-load sets. With the immediate schedule a missing reading at tick 9 leaves Display and Telemetry indistinguishable. The planned schedule separates every pair even when any single reading is lost.

---

## 4. Evidence of QNX use (for reviewers)

| Evidence | File / function |
|---|---|
| Native QNX IPC: `ChannelCreate`, `ConnectAttach`, `MsgSend`, `MsgReceive`, `MsgReply` | [`guest/runner.c`](guest/runner.c) (`dispatch`, `handler`), [`guest/sensors.c`](guest/sensors.c) |
| Kernel timeouts on send and reply: `TimerTimeout` | [`guest/runner.c`](guest/runner.c), [`tutorial/lab/ipc.c`](tutorial/lab/ipc.c) |
| QNX cross-compiler `qcc -Vgcc_ntox86_64` | [`guest/Makefile`](guest/Makefile) |
| QNX image buildfile for `mkifs` (`procnto-smp-instr`, `devc-ser8250`) | [`guest/parkproof.build`](guest/parkproof.build) |
| Recorded QNX 8.0 traces with real PIDs and ns timestamps | [`runs/guest/`](runs/guest/), [`runs/probe/`](runs/probe/), [`runs/recovery.json`](runs/recovery.json) |
| QEMU host preflight and launcher | [`scripts/check-qemu.sh`](scripts/check-qemu.sh), [`scripts/qemu.mjs`](scripts/qemu.mjs), [`runs/preflight/qemu-host.txt`](runs/preflight/qemu-host.txt) |
| Benchmark over repeated fresh QNX boots | [`runs/benchmark/planned.json`](runs/benchmark/planned.json), [`scripts/benchmark.mjs`](scripts/benchmark.mjs) |

---

## 5. Codelab / tutorial

The **[ParkProof codelab](https://lajwithsingh.github.io/qnx-parkproof/tutorial/)** teaches one QNX concept that every real-time developer needs: *a `MsgSend` timeout can mean two very different things*. The server may never have received the message, or it received it and never replied. You build [`tutorial/lab/ipc.c`](tutorial/lab/ipc.c) with `qcc`, boot it in QEMU with [`tutorial/lab/lab.build`](tutorial/lab/lab.build) and use an independent server log to tell the two cases apart. Then you see how ParkProof uses the same idea to refuse a release when a shutdown reply is missing. See [`tutorial/START-HERE.md`](tutorial/START-HERE.md).

---

## 6. Further documentation

| Document | Contents |
|---|---|
| [docs/dashboard-guide.md](docs/dashboard-guide.md) | Every dashboard feature: sensors, fault injection, replay, flight recorder, benchmark, electrical profiles, judge challenge |
| [docs/guest.md](docs/guest.md) | Building and running the QNX guest, trace format, validation rules |
| [docs/ci.md](docs/ci.md) | The GitHub Actions release gate |
| [docs/demo.md](docs/demo.md) | Demo script |
| [runs/release/README.md](runs/release/README.md) | Release comparison results |

## 7. Limitations

* QEMU uses software emulation (TCG). Timings describe this emulated workload, not production hardware.
* Electrical loads and the meter are illustrative models. ParkProof does not measure a real battery.
* A missing reply leaves the physical outcome unknown. ParkProof reports that honestly instead of guessing.
* The QNX SDP and generated images are licensed and are not redistributed here. Build them locally with your own QNX Everywhere licence.

## License

[MIT](LICENSE) © 2026 Lajwith Singh. three.js is included under its own [MIT licence](web/vendor/three-LICENSE.txt).
