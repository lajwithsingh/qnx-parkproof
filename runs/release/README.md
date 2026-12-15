# ParkProof release evidence

Each row links to a complete masked replay. Open it in **Runs → Load run**. Validate a file from the project root with `node scripts/verify.mjs runs/release/planned-gap-9.json`. Rebuild this set with `node scripts/report.mjs`.

The release comparison keeps the same two simulated stuck loads and one missing reading. The timing experiment changes the missing tick for both rows. The healthy control reuses the planned IPC capture with zero simulated faults. Each timeout ends before a final meter verdict.

| Experiment | Gap | QNX run | Pending | ACKs | Sim. final | Causes | Coverage | Decision | Reasons |
|---|---:|---|---:|---:|---:|---:|---:|---|---|
| Release comparison | 9 | [baseline](baseline-gap-9.json) | 0 | 6 | 2 W | 2 | 244 / 264 | FAIL | Single-loss coverage incomplete, Residual simulated power |
| Release comparison | 9 | [loop](loop-gap-9.json) | 2 | 0 | — | — | — | FAIL | Unfinished delivery loop, Pending work, Missing off acknowledgments |
| Release comparison | 9 | [suppressed](suppressed-gap-9.json) | 0 | 6 | 2 W | 2 | 244 / 264 | FAIL | Single-loss coverage incomplete, Residual simulated power |
| Release comparison | 9 | [fast](fast-gap-9.json) | 0 | 6 | 2 W | 2 | 254 / 264 | FAIL | Single-loss coverage incomplete, Residual simulated power |
| Release comparison | 9 | [planned](planned-gap-9.json) | 0 | 6 | 2 W | 1 | 264 / 264 | FAIL | Residual simulated power |
| Timing stress | 10 | [planned](planned-gap-10.json) | 0 | 6 | 2 W | 1 | 264 / 264 | FAIL | Residual simulated power |
| Timing stress | 10 | [late](late-gap-10.json) | 0 | 6 | 2 W | 2 | 254 / 264 | FAIL | Late commands · Display, Single-loss coverage incomplete, Residual simulated power |
| Watchdog | 9 | [freeze](freeze-gap-9.json) | 2 | 0 | — | — | — | FAIL | Cache IPC timeout, Pending work, Missing off acknowledgments |
| Watchdog | 9 | [lost](lost-gap-9.json) | 1 | 4 | — | — | — | FAIL | Display IPC timeout, Pending work, Missing off acknowledgments |
| Healthy control | 9 | [planned](control-gap-9.json) | 0 | 6 | 0 W | 1 | 264 / 264 | PASS | All modeled checks passed |

Coverage counts uniquely distinguishable cases among 22 fault sets × 12 single losses under the six equal-load model. The guest reports message and command times. Power is computed on the host.

Runner fingerprint `68d6955450af56669d04473b07c2e1e35846272cf0311df3b2e2759d6df1556e`

Scenario fingerprint `ec8dc3afb6560c5d370726ed927ffbac7724f13f3214dac49c30989aec9121ed`
