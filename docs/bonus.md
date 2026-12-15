# Devpost · Best Codelab / Tutorial

Use the following public link in the dedicated codelab field of the eligible ParkProof submission. See the [official rules, sections 4 and 6](https://qnx.devpost.com/rules).

https://lajwithsingh.github.io/qnx-parkproof/tutorial/

**ParkProof — diagnose EV shutdown faults with QNX 8.0**

Watch the application demonstration and follow the local setup guide. Download the source and run the portable dashboard without installation, then use QEMU with your licensed QNX SDP 8.0 toolchain to generate new evidence. Explore process recovery, trace the remaining 2 W of simulated power draw and verify a healthy control. The ZIP includes a small standalone C exercise demonstrating two different IPC timeout causes.

## Evidence for the main entry

ParkProof applies this idea to a six-service shutdown test. Its QNX runner uses MsgSend with a timeout covering both send and reply. Each service timestamps receipt and replies with follow-up work. In the runner’s missing-reply case, the caller cannot infer whether a load switched off. The release gate preserves that uncertainty. The tutorial uses an independent server log to make the two waiting states observable.

## Submission status

- [x] Created the lesson during the submission period and rebuilt the extracted source kit on 15 December 2026.
- [x] Confirmed unauthenticated access and compared the hosted ZIP digest to the tested download.
- [ ] Enter the public URL in the tutorial field and verify the saved Devpost draft.
- [ ] Confirm the eligible main entry, submit with entrant authorization and retain confirmation.
