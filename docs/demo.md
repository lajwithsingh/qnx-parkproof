# ParkProof demo · 2 minutes 55 seconds

Use [the local dashboard](http://127.0.0.1:4173/) after [building the guest](guest.md). Set playback to 2×. Start on the immediate shutdown with Cache and Display stuck and tick 9 hidden. The [evidence table](../runs/release/README.md) provides offline fallbacks. When using a recording, say so on screen. Label electrical values as simulated throughout. Resolve permissions for third-party branding and artwork before publishing.

| Time | Action | Narration |
|---|---|---|
| 0–15 s | Hold on the two metric cards, then choose Find the drain. | “Zero pending messages. Six shutdown acknowledgments. Why does the meter still show two watts? Two different faults fit the readings we have.” |
| 15–35 s | Choose Go live. Follow the packet and PID labels, then show the committed trace. | “This button boots an isolated QNX guest. One runner sends work to six separate processes. These timestamps come from QNX. The car and power meter are simulated.” |
| 35–55 s | Select Wakeup loop, open Messages and inspect a repeated R1. | “One new route sends the same request back to Cache. Our watchdog limits the loop to 32 dispatches. Two items are still waiting.” |
| 55–75 s | Select Suppression only. Inspect R2 at Telemetry. | “We suppress repeated work with the same request, message kind and recipient. A fresh request still reaches Telemetry. We have fixed the loop, but two watts remain.” |
| 75–100 s | Choose Immediate shutdown. Show the gap in Power, then the two candidates in Diagnosis. | “The diagnostic engine gets the applied commands and one shared meter. Without tick nine, either Display or Telemetry could be the second load that stayed on.” |
| 100–125 s | Choose Retest with a longer gap. Inspect step 10, then choose Compare with a healthy EV. | “The planner changes when Telemetry switches off. The reading at tick ten now separates the two possibilities. The evidence identifies Cache and Display. We checked every single lost reading across 22 possible fault sets.” |
| 125–145 s | Set the hidden reading to tick 10. Compare Optimized shutdown with Delay Display by one tick. Inspect Display's planned and actual time. | “When Display applies the command one tick late, coverage falls from 264 to 254 cases. Measuring actual command time changes the answer.” |
| 145–160 s | Open Runs and export the decision. | “We block release. The timing promise failed, and the simulated load defect remains.” |
| 160–175 s | Select Optimized shutdown, clear the loads in Configure and show the separate healthy verdict. | “Here is our healthy control. The same checks pass with all six commands on time, full coverage and zero final draw. The team can rerun each decision from one file.” |

For a live challenge, choose **Judge challenge → Start live challenge**. Watch the native routes, then use the off ticks and masked power readings to pick two loads. Select **Submit diagnosis** and compare the pick with the engine and injected answer. **View on car** highlights the two loads. The offline equivalent is **Use QNX recording**. Try Freeze Cache and Withhold Display ACK to see how the two missing replies differ. A timeout leaves final power unknown.

For the 11-tick proof, select Browser simulation, set the deadline to 11, then choose Compare repairs in Diagnosis. This branch is a host experiment. The native 12-tick cases use a fixed build-time configuration.

For a terminal demonstration of **release blocking**, run `node scripts/ci.mjs residual` and show the decision summary. The test suite passes and the release still fails with 2 W and 264/264 coverage. Follow with `node scripts/ci.mjs` to show the separate healthy control and approved package. Both commands use recorded evidence. See the [CI guide](ci.md) for a fresh QEMU run.

### Optional judge experiments

- Enable **Controls → Auto-repair after live shutdown**, choose **Wakeup loop**, then **Stream live QNX**. Watch for RETEST. Compare two pending items with zero, inspect delivery of R2 and show that the 2 W simulated fault still blocks release. Undo restores the failed run.
- Choose **Power → Edit model → Noisy meter**. Show the 201 mW shortfall and simulate ±299 mW. Open **Why this limit?** for the limiting pair and missing tick.
- Open **Runs → QNX benchmark**. Show the recorded percentiles and the slowest event. Choose three boots for a short fresh batch. Identify QEMU and the 100 ms clock on screen.
