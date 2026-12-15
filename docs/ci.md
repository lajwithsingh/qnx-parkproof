# ParkProof release gate

The [workflow](../.github/workflows/parkproof.yml) runs the [same Node command](../scripts/ci.mjs) as a developer. Hosted runs use saved QNX 8.0 / QEMU evidence and simulated meter data. A licensed machine can also boot a fresh guest. The gate checks this modeled experiment only.

## Run the demonstration

From the project root with Node 24, run each command separately. The second command deliberately returns a nonzero status.

```sh
node scripts/ci.mjs
node scripts/ci.mjs residual
```

Compare the summaries. Both runs have an empty work queue, six off acknowledgments and 264/264 single-loss coverage. The healthy candidate reads 0 W. Cache and Display still draw a combined 2 W in the residual case. The gate rejects that release even though the fault can be identified.

| Argument | Evidence | Expected outcome |
|---|---|---|
| `candidate` or no argument | [Current candidate](../runs/candidate.json) | PASS for the included healthy benchmark |
| `residual` | Planned shutdown with two stuck loads | FAIL |
| `late` | Delayed Display, tick 10 missing | FAIL |
| `loop` | Dispatch bound reached with work pending | FAIL |
| `timeout` | Missing Display reply | FAIL |
| `missing-final` | Healthy simulation over native IPC with tick 12 hidden | INCONCLUSIVE |
| `fresh` | Local QEMU execution of the planned benchmark | Depends on actual evidence |

Each run creates a unique directory under `build/ci/` and prints its path. Read `summary.md` or parse `decision.json`. Only a passing run adds `ParkProof.html` and `candidate.json`. Open that dashboard and select **Runs → Load run** to inspect the candidate. The dashboard starts on its usual fault demonstration. SHA-256 digests in the report identify the evidence and approved dashboard.

## What the gate checks

1. Rebuild the standalone dashboard in isolation. Verify the plan arithmetic and run all automated tests against the rebuilt dashboard. Missing or failing checks block approval.
2. Validate the candidate's embedded guest log against the current runner, generated route tables and scenario fingerprints. Reconstruct its messages, process lifecycle, actual off times, public samples, coverage and candidate faults. The [gate](../scripts/gate.mjs) uses the [same verdict function](../api/core/release.mjs) as the dashboard.
3. Require the planned 12-tick reference case with 100 ms ticks, six 1 W loads, exact readings and tick 9 missing. Require zero pending work, six on-time acknowledgments, no late deliveries, 0 W final draw, the healthy diagnosis alone and 264/264 coverage. Other valid models can be inspected in the dashboard or with [verify.mjs](../scripts/verify.mjs).
4. Return 0 for PASS, 1 for FAIL and 2 for INCONCLUSIVE. Both nonzero codes withhold the package. A missing, damaged or incompatible candidate cannot fall back to the healthy control. Fault fixtures have their own expected outcomes inside the test suite.

## Refresh the candidate on a licensed machine

Follow the [guest setup](guest.md) to build the private image. After changes to the native runner, routing or schedule, regenerate the matching benchmark traces and release comparison first. Then run the local gate.

```bash
source scripts/qemu-env.sh
source "$HOME/qnx800/qnxsdp-env.sh"
make -C guest image
node scripts/ci.mjs fresh
```

A fresh execution launches the private image in an isolated QEMU instance and applies the healthy host model with tick 9 missing. It never changes the checked-in candidate. For a reviewed update, replace `runs/candidate.json` with the passing run's `candidate.json`, rerun the default command and include the new evidence with the matching source. The comparison generator leaves this separate candidate untouched. Keep SDK contents, credentials, private images and `.parkproof/` out of source control.

## Enable hosted checks

On a GitHub repository containing this workflow, pushes, pull requests and merge groups run the default gate. Under **Actions → ParkProof CI → Run workflow**, select a fault case to demonstrate a blocked release. The workflow records the summary and archives the decision. A successful job also archives the approved package. No deployment or external release is performed.

After the first hosted run, configure **ParkProof release gate** as a [required status check](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) for the target branch to enforce it at merge time. Review changes to the workflow, tests and evidence. Fingerprints check compatibility. They cannot establish capture authenticity, freshness or physical vehicle behavior.
