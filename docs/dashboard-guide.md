# ParkProof dashboard guide

The complete feature-by-feature reference for the ParkProof dashboard. Start with the [project README](../README.md) for the overview, architecture and setup.

ParkProof runs six independent service processes on **QNX 8.0 in x86-64 QEMU**. Inspect real message timings, reproduce a shutdown regression and find stuck loads from one simulated power meter. The physical vehicle and all electricity readings are illustrative.

[Native C runner](../guest/runner.c) · [Build and run on QNX](guest.md) · [Recorded IPC](../runs/guest/) · [Release comparison](../runs/release/README.md) · [Demo guide](demo.md) · [CI release gate](ci.md)

**Open [ParkProof.html](../ParkProof.html) in a modern browser** for the standalone version. The standalone file includes interactive simulations and recorded QNX evidence. Download it from the repository and open it locally. No server or QNX account is needed for this path.

**Live QNX on Linux** requires a licensed QNX SDP 8.0 installation for x86-64, QEMU, GNU Make, Bash and Node 24. From the project root, run `bash scripts/live.sh`. Open the printed local URL and click the driver door switch for a measured QNX reply. Choose **Shutdown → Go live** to stream a fresh shutdown test. See [setup instructions](guest.md) for a custom SDK path.

To serve the source dashboard without building images, use Node 24. No package installation is required.

```sh
node scripts/dev.mjs
```

Open [the dashboard](http://127.0.0.1:4173). Choose **Shutdown → Go live** to stream the selected scenario from a fresh guest after building the [private image](guest.md). The standalone file includes all eight recordings and supports the blind challenge offline. Select a service on the cutaway to inspect its deliveries and shutdown acknowledgment. Switching themes preserves the 3D view.

Select **Replay** to follow the shutdown in order. Arrows travel from the sender to the receiver using the selected delivery log. R1 is green in both themes. Violet identifies the new R2 request, and orange marks repeated deliveries. The queue updates on arrival. Commands and power readings appear after all messages for a tick have arrived.

Use **Pause**, **Next step**, the speed selector or the slider to control playback. The arrows beside the message counter pause on one delivery at a time. Choose a route under **Messages** to inspect it on the car. These animations deliberately slow down simulated events. They do not measure latency.

## First visit

The dashboard opens on **Sensors**. Drag the cutaway to rotate, use **Top** for a floor plan, or **3D** to reset. The arrow keys and Home work when the diagram has focus. Use the vehicle selector to switch between a sedan and an SUV. The silver modules between the axles form the battery pack. The orange cables show the high-voltage circuit. The drawing omits seats and interior trim. The occupancy input is shown as a pressure mat, and the door and hatch inputs are switches. The blue harness illustrates software messages. It is separate from the high-voltage wiring. Radio inputs enter via virtual receivers. Hover over hardware to identify it, or use Tab to preview an input. Click a service to read the current snapshot without changing any reading.

Eight virtual inputs respond to clicks on the parts themselves. Select the door switch on the car or use the sensor selector and **Open door**. Display wakes and adds 10.8 W of simulated draw. Occupy the seat, then close the door. Display stays awake until both inputs clear. Choose the battery or rear tire to adjust temperature or pressure with a slider. Amber marks active inputs.

**Inject fault** changes the targets to six QNX services. Pick the center display or another highlighted component. Watch a missing reply trigger a one-second timeout. ParkProof replaces the unresponsive worker and verifies all six responses on the same inputs. Compare the old and new PIDs, then choose **Save trace** or **Back to sensors**. The local server performs the test in the private QNX guest. The standalone version uses [six QNX recordings](../runs/recovery.json) with default inputs. This demonstrates process recovery. A stuck electrical load is a separate shutdown experiment.

A blue arrow carries the selected sensor reading to its service. A green arrow returns with the service’s wake state and modeled power. The live view shows the measured QNX IPC round trip in microseconds. The app slows both arrows for readability and waits for a verified snapshot before showing a QNX reply. Selecting another input replaces the animation. Reduced motion keeps the on-car result visible without moving the arrow. **Reset all** clears the inputs.

On the local server with the [sensor image](guest.md#interactive-sensor-guest), each change sends all eight readings to QNX. Choose the reply time to inspect all six process IDs, active inputs, modeled watts and send-to-reply times. **Test stuck outputs** is available with one or two systems awake. It starts a separate test that simulates those systems remaining powered after their wake inputs clear. The standalone file labels the sensor response as a local simulation.

Select **Shutdown** for the original experiment. It shows a parked EV that still draws 2 W after all six systems reply. Choose **Replay** to watch the meter as each system gets its shutdown command. **Find the drain** opens the guided diagnosis. Solid amber labels show systems that must still be on. Dashed outlines mark uncertain ones.

Choose **Retest with a longer gap** to let the meter distinguish Display from Telemetry. The retest changes the shutdown timing and keeps the simulated power faults. **Compare with a healthy EV** shows the expected readings for the same schedule with all systems working. **Technical details** keeps the evidence and coverage counts available. Other scenarios use their own results.

## QNX developer tutorial

[Open the ParkProof home page](https://lajwithsingh.github.io/qnx-parkproof/) for the narrated application demo, setup walkthrough, [full source download](../tutorial/ParkProof.zip) and instructions for running locally. The downloadable dashboard includes QNX recordings. Follow the [setup guide](../tutorial/START-HERE.md) to run fresh guests.

## Blind judge challenge

Choose **Judge challenge → Start live challenge** for a fresh QNX run or **Use QNX recording** for a round without a guest. Two of the six simulated loads stay on and one random meter reading is missing. Compare the 12 readings with the actual off ticks. Each healthy load reduces the total by 1 W. Pick two services, then **Submit diagnosis** to compare your answer with ParkProof and the injected pair. **View on car** marks the two loads, **Next challenge** starts another round and **Exit challenge** restores the previous run. The score lasts until page reload. Configuration, comparisons, answers and exports stay locked during the challenge. The challenge hides answers in the interface. Anyone with access to the local JavaScript runtime can inspect the underlying model.

## Streaming and timing

Open **Controls → Stream live QNX** or select **Go live** in the header. The server starts an isolated guest and forwards each completed IPC event over a streaming HTTP response. The car animates the logical route, shows the recipient PID and updates the simulated meter at guest tick boundaries. The 350 ms packet animation illustrates direction. Use the recorded monotonic timestamps to inspect latency.

A complete live round takes about 17 seconds. The interactive schedule uses 1.4 s ticks and spaces same-tick work by 370 ms. The saved benchmark and command-line captures keep the 100 ms schedule. **Stop run** cancels the guest and restores the preceding replay. After a verified run, scrub and export it from **Runs**. Reload the page to restore the original recordings.

## Automatic analysis and repair

Open **Diagnosis** at the end of a run. ParkProof identifies unsuppressed re-entry, missed replies, late work, late off commands, timing gaps, meter uncertainty and common stuck loads. It uses the masked evidence. **Auto-repair** retests a policy change without clearing faults or moving the hidden reading. Enable **Controls → Auto-repair after live shutdown** to start one follow-up guest automatically on a repairable live run. **Stop run** cancels the retest. Offline, the button compares two saved QNX captures. The 11-tick browser experiment can use an extra acquisition.

The comparison requires matching execution conditions, compatible fault explanations, zero pending work, six timely off acknowledgments, suppression of the R1 duplicate, delivery of R2 to Telemetry and the predicted coverage. Use **Undo repair** or **Export comparison** to review the evidence. Timeout and late-command scenarios stay visible for investigation. A confirmed simulated stuck load continues to block release. **Runs → Export decision** includes findings and the sensor analysis.

## QNX performance benchmark

Open **Runs → QNX benchmark** for the recorded batch or launch 3–20 fresh QEMU boots per scenario. The benchmark uses only validated 100 ms captures from a single build, scenario and QNX release. It rejects duplicate traces, timeouts and partial batches. A failed or cancelled experiment preserves the previous report. Export includes the raw traces and statistics in nanoseconds. The viewer converts IPC to microseconds and startup and shutdown to milliseconds.

Run `node scripts/benchmark.mjs planned 20` to replace [the planned batch](../runs/benchmark/planned.json) after validation, then `node scripts/offline.mjs` to embed it. The CLI also accepts `fast`, `baseline` or `suppressed` and 2–100 boots. Each scenario has its own file. Reload the dashboard to read a new planned batch.

Round trips measure sender return minus send on the guest monotonic clock. Work and off calls are grouped separately and by recipient. The combined distribution pools all calls with nearest-rank percentiles and population standard deviation. A late event is a delivery received or command applied after its due tick. Host load and emulation affect timing. Shutdown includes scheduled waits. The observations apply to this emulated workload only.

## QNX flight recorder

Choose **Messages** on a QNX recording or **Go live → Recorder** during a new run. Each row is a service PID, the runner, or the simulated meter. The first and last columns show startup and cleanup. Select a cell to inspect it, then select it again to cycle through activity in the same tick. Filter by service or event and use the arrows to step. On a replay, selecting work pauses the packet on the car. Selecting another event seeks to its tick. The event table remains available.

The recorder groups work by receive tick and commands by application tick. The event list orders IPC by send time. All timestamps are milliseconds relative to the guest clock origin after startup. Negative values show service startup. **Apply** is the service timestamp and **Return** is when the runner resumed after the reply. Off ACK and process exit are separate. A timeout has no receiver timestamp. Live data is provisional until the entire capture validates. Export through **Runs → Export run** to preserve the original native log and the public meter data.

## Electrical profiles

In **Power → Edit model**, select a preset or edit the six ratings (0.001–100 W each) and meter tolerance (0–10,000 mW). Changes are local to the current session. A stopped service drops its full rated load unless that load is stuck. The meter adds a repeatable bounded offset per acquisition, clipped at zero. All calculations use integer milliwatts. These are illustrative constant draws with an absolute error bound. They do not model vehicle transients, battery chemistry or a calibrated sensor.

| Preset | Rated total | Meter error | Guaranteed diagnoses on planned capture |
|---|---:|---:|---:|
| Reference | 6 W | Exact | 264 / 264 |
| Mixed loads | 18 W | ±100 mW | 264 / 264 |
| Noisy meter | 18 W | ±500 mW | 36 / 264 |

**Try it.** Keep Cache and Display stuck and hide tick 9. Switch from Mixed loads to Noisy meter. Diagnosis can still identify this pair while Compare shows the loss of guaranteed coverage. A 600 mW History load and an 800 mW Cache load can each disappear inside the wider error intervals. The diagnostic engine sees only ratings, error bounds, applied commands and public readings. It accepts all matching fault sets. The audit tests disjoint prediction intervals for every pair under every single loss. Touching intervals overlap. A nonzero reading near zero does not, on its own, prove a fault.

The original schedule remains a fixed candidate when the electrical profile changes. Its equal-load optimality proof and the blind challenge use the reference model only. The simulated meter does not change native routing. Custom profiles travel with exported runs and are checked during import. QNX exports are build-specific. The new lifecycle records require matching runner and capture versions.

**Power → Sensor accuracy** computes the largest whole-milliwatt absolute error that preserves every diagnosis after any one acquisition disappears. For each pair, remove its most distinct reading and find the strongest remaining separation. The smallest such difference across pairs must be strictly greater than twice the error. The advisor checks coverage at the limit and one milliwatt above it. The planned mixed profile permits ±299 mW. **Simulate ±299 mW** reruns the noisy model at that bound. A timing gap with zero separation requires a different schedule or another reading.

## Try the experiment

1. The initial view shows a completed run with tick 9 hidden. All six services acknowledged shutdown, the queue drained and two simulated watts remain. The meter supports two explanations.
2. Choose **Find the drain** and select **Retest with a longer gap**. Telemetry now shuts down at 11. The reading at tick 10 identifies the stuck pair even with tick 9 missing. Reveal the injected loads to check the diagnosis.
3. In **Controls**, switch the execution source to **Browser simulation** and set the deadline to **11 ticks**, then open **Diagnosis** to compare the verified repairs. Try an extra independent reading at tick 9.
4. Return to **QNX** in Controls. In **Compare**, open **Wakeup loop**. Check the repeated R1 deliveries in the event log. Suppress duplicates to let the fresh R2 request finish.
5. Select **Optimized shutdown**. Under **Controls → Configure**, clear both faults for a healthy shutdown. Open **Runs** for the release decision. Reset to tick zero and step forward through the trace.

Under **Runs**, export saves the complete masked run. Load an [example JSON run](../runs/demo/) for read-only playback. The diagnostic algorithm sees applied commands and available meter readings. Injections stay out of exported runs. Coverage counts guaranteed diagnoses among 22 fault sets and every single-sample loss under the selected electrical profile.

## Automatic release check

Run `node scripts/ci.mjs` with Node 24. It builds the dashboard, checks the plan and test suite and replays [the release candidate](../runs/candidate.json) against the current runner and scenario. Only a passing run produces an approved package. Run `node scripts/ci.mjs residual` to see the gate block a 2 W defect despite complete diagnosis coverage.

The [GitHub Actions workflow](../.github/workflows/parkproof.yml) runs on recorded evidence. Use `node scripts/ci.mjs fresh` on a licensed machine with the private guest image to exercise QEMU directly. See [CI setup and the failure demonstrations](ci.md).

## Verify and package

```sh
node scripts/report.mjs
node scripts/offline.mjs
node --test --test-isolation=none api/tests/acceptance/parkproof.test.mjs api/tests/*.test.mjs
node docs/verify-plan.mjs
```

The second command rebuilds the standalone file from the current sources. The [hardware](../web/drivetrain.mjs) and [transparent body](../web/shell.mjs) use the same [coordinates](../web/wireframe.mjs) in metres. The [WebGL rotation view](../web/rotation.mjs) and [software renderer](../web/paint.mjs) share geometry, materials and component IDs. Both run locally. The software renderer also adds contact shading after rotation. The [camera and controller](../web/cutaway.mjs) project sensor inputs, service endpoints and message paths together.

The [scenario](../scenarios/demo/vehicle.mjs) defines routing and delivery requirements. [Host delivery](../api/core/messages.mjs), [meter simulation](../api/core/simulator.mjs), [diagnosis](../api/core/diagnosis.mjs) and [planning](../api/core/planner.mjs) are separate. The [guest adapter](../api/core/guest.mjs) validates NDJSON and derives command ticks from guest time. Use `node scripts/verify.mjs runs/guest/planned.ndjson none 9` to check a healthy control or replace `none` with `Cache,Display` to demonstrate a blocked release. See the [implementation plan](implementation-plan.md) and [guest setup](guest.md).

## Design and dependencies

The original cutaways use published dimensions for the [XPeng P7](https://www.xpeng.com/ae/p7.html) and [WM Motor W6](https://www.chinamobil.ru/eng/com/wm-motor/weltmeister-evolve/?view=props). The [P7 rescue sheet](https://euroncaprescuesheets.blob.core.windows.net/rescuesheets/XPENG/XPENG_P7__Sedan_2023_4d_Electric_EN.pdf) illustrates the floor pack. The diagram places the charge port at the [P7’s right rear](https://s7abe6bda7f063e33.jimcontent.com/download/version/1699353150/module/13386421649/name/XPeng%20P7%20Owner%27s%20Manual.pdf#page=18) or the [W6’s right front fast-charge inlet](https://www.sohu.com/a/518071607_269032). Interior geometry, electronics and software associations are schematic. Both vehicles run the same ParkProof test. The services and power ratings are specific to this demo.

The earlier [Mustang Mach-E artwork and attribution](../web/assets/mach-e/CREDITS.md) and [Three.js license](../web/vendor/three-LICENSE.txt) remain in the source tree. The dashboard and standalone build no longer load those assets.

The dashboard draws on VoltAgent's [Tesla](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/tesla/DESIGN.md) and [SpaceX](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/spacex/DESIGN.md) design references. These references concern interface styling only.

- [D-DIN by Datto](https://github.com/amcchord/datto-d-din) is included with its [copyright notice](../web/assets/din/COPYING.txt) and [SIL Open Font License](../web/assets/din/OFL-1.1.txt).
