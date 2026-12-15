# ParkProof | A parked EV that diagnoses itself during shutdown

## The idea

When an electric car finishes charging, how do we know its software has stopped generating unnecessary work and its electrical components have actually switched off?

ParkProof is a proposed engineering tool for automotive software teams. It would plan how a parked vehicle finishes its work, then use the resulting changes in power draw to identify components that stayed on. Signal Foundry is the diagnostic compiler inside ParkProof.

The goal is to let teams check a vehicle software update before release. The tool should show what kept a vehicle awake, what can be diagnosed from the available measurements, and the smallest change that satisfies both requirements.

## Why combine the two ideas?

A software service can acknowledge shutdown while its associated electrical load keeps drawing power. Several applications can also keep waking one another after their original work is complete. If the controller switches every load off at once, the shared meter may reveal a problem without identifying the component responsible.

The two engines share a decision. The route taken by the final message determines when each service can finish. The order in which loads switch off determines which failures the meter can distinguish. ParkProof would choose those two things together.

## What a developer provides and gets back

The developer describes the vehicle's services, permitted message routes, required deliveries, electrical loads, available measurements, uncertainty and shutdown deadline. The tool evaluates the proposed update against the previous release.

The output is a proposed delivery route and shutdown schedule, a diagnostic rule, a replayable explanation and a record of the constraints met. If several faults could explain the evidence, ParkProof should show the alternatives. If no allowed plan works, it should explain the conflict and evaluate a change such as another sample, more time or a different permitted route.

## How to demonstrate it without a real car

Use QNX 8 inside QEMU. No physical car, vehicle electronics or external sensors are required. QEMU emulates the computer. QNX runs the vehicle services. Our own software models the electrical loads, meter and vehicle events.

Start with six virtual services — Charge, Cache, AppSync, History, Display and Telemetry. Each has a simulated switchable load. These are illustrative components, not a replica of a production vehicle.

1. Finish charging. Show the final message moving between services on a vehicle diagram.
2. Introduce an update that creates a feedback loop. Highlight the messages that keep returning under the same request ID.
3. Suppress redundant forwarding. Send a new request from the driver's app and show that it still completes.
4. Make two virtual loads ignore their off commands. The software queue empties, yet the power trace remains above zero.
5. Let the planner choose a permitted route and shutdown sequence. Hide one meter reading. The diagnostic engine receives only the applied commands and shared meter trace. Reveal the injected failures separately to check its answer.
6. Tighten the deadline or restrict a route until diagnosis becomes impossible. Show two indistinguishable faults, then demonstrate the smallest verified change that restores diagnosis.

## What we should see at every development stage

| Stage | Visible result |
|---|---|
| 1. Virtual vehicle | Run, pause, step and reset a healthy shutdown. Watch six loads and one shared meter. |
| 2. Software activity | Follow individual request IDs, reproduce a wakeup loop and distinguish a genuine new request. |
| 3. Electrical diagnosis | Select stuck loads, remove a reading and watch the set of possible diagnoses shrink. |
| 4. Joint planning | Compare immediate shutdown, a different message route, more frequent sampling and a reordered shutdown. Show their costs and constraints. |
| 5. QNX execution | Run separate services inside QEMU, display real QNX message and timing traces, and compare intended commands with applied commands. |
| 6. Release comparison | Load a new configuration, show the regression, propose a repair and replay it against the same injected events. |

Keep the simulator visible from the first stage. Each milestone should have a runnable demonstration, an explicit pass condition and a saved result. Label browser simulations, QNX guest runs and future work separately.

## What makes it worth building

The strongest demonstration is a vehicle whose software says everything is off while the shared meter proves otherwise. A judge should be able to change the vehicle configuration, inject a failure and see why the system can or cannot identify it.

The reusable product is the planner. Different teams should be able to provide a new service graph and measurement constraints without rewriting the diagnostic logic. Compare it against simple duplicate suppression, immediate shutdown, direct telemetry and extra sampling. Prefer the simplest strategy that meets the requirements.

This is a concept brief. The proposed combination is a research direction. No claim of worldwide novelty, physical battery savings, automotive safety or first-place odds is established. A QEMU demonstration can test software behaviour under stated assumptions. It cannot measure a real vehicle's battery consumption.

