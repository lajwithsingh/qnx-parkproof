# ParkProof | Local quick start

Why can a parked vehicle still draw power when every service says it shut down?
ParkProof tests six software services and compares their shutdown timing with a simulated meter. The vehicle and electricity readings are illustrative. The recorded process data comes from QNX 8.0 running in QEMU.

## Open the dashboard without installing anything

Extract the ZIP and open ParkProof.html in a modern browser. This mode includes recorded QNX exchanges and local simulation. No server, SDK or account is needed.

1. In Sensors, open the driver door to wake Display. Close it again. Select Inject fault and choose Display to see a recorded timeout, worker replacement and retry.
2. Select Shutdown and Find the drain. In the default test all six services confirm, but 2 W remain. The meter reading at tick 9 is missing.
3. Choose Retest with a longer gap. Cache and Display are the only matching pair. The retest changes timing and leaves the faults in place.
4. Compare with a healthy EV or clear the stuck loads in Controls and repeat the optimized test. Expect 0 W. Open Runs to export the decision.
5. In Judge challenge, try identifying a hidden pair. The meter counts only the six modeled loads.

## Start fresh QNX guests on Linux

Use Bash, GNU Make, Node.js 24, qemu-system-x86_64 and a licensed QNX SDP 8.0 installation including the x86-64 target. The SDK and operating system images are not included. No npm install is needed.

Open Bash in the extracted ParkProof directory, alongside the scripts directory.

```bash
bash scripts/live.sh
```

For a custom location use `PARKPROOF_SDP=/path/to/qnx800 bash scripts/live.sh`.
Leave the terminal running. Open the exact loopback URL it prints. Select Shutdown and Go live. The server boots a local guest for the selected scenario. End the server with Ctrl+C.

If a tool is missing, adjust the SDK path and run the following in the same terminal.

```bash
source "$HOME/qnx800/qnxsdp-env.sh"
command -v qcc mkifs make node qemu-system-x86_64
node --version
```

Expect five paths and Node 24 or newer. With the server running, use a second terminal in the same folder to run `node scripts/check-live.mjs fast` for a fresh streaming check. Use `node scripts/offline.mjs` to rebuild the portable dashboard from source.

## Explore the source

- guest/runner.c implements native message passing, shutdown commands and deadlines.
- guest/sensors.c handles sensor requests, failure injection and worker recovery.
- api/core/diagnosis.mjs compares meter readings against candidate stuck loads.
- api/core/planner.mjs chooses a schedule that can tolerate one missing sample.
- web/view.mjs connects the vehicle view to recordings and the local server.
- tutorial/lab contains the small standalone C exercise for diagnosing IPC timeouts. Its README explains the three cases. Sample readings are in tutorial/trace-*.json.

Keep generated files under .parkproof private. Third-party font notices are in web/assets/din.
