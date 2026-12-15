# The missing reply

ParkProof developer lab for QNX SDP 8.0, x86-64 QEMU and a Linux host.
Use a licensed installation with x86-64 tools and target files, Bash, GNU Make, Node.js 24 and qemu-system-x86_64. Adjust the SDK path as needed.

```bash
source "$HOME/qnx800/qnxsdp-env.sh"
command -v qcc mkifs make qemu-system-x86_64 node
make image
node run.mjs
node run.mjs 250
```

Run these from the extracted folder containing ipc.c. The image is built locally. Keep build/ private. Each run boots three disposable guests using TCG, a serial console and no network. The host checks the sequence before saving build/trace-1000.json or build/trace-250.json. A repeat with the same budget replaces that file.

* reply — Charge sends 42, Cache receives it and echoes it back.
* no-receive — Cache keeps the channel open and never calls MsgReceive. Charge times out waiting to send.
* no-reply — Cache logs the request but withholds MsgReply. Charge times out waiting for a reply.

The client's clock starts before TimerTimeout and ends after MsgSend. The receipt comes from the server. Compare only within a guest boot. Logging, scheduling and emulation affect elapsed time. This lab exercises QNX IPC using a synthetic request. It is not a vehicle benchmark.

Files include ipc.c, the target program, lab.build, the boot recipe, Makefile, the cross-build commands, run.mjs, the QEMU driver, and check.mjs, the evidence checks. No npm dependencies. The fail-safe timers are independent of the client budget. If a check fails, inspect the last serial lines and verify the SDK target and QEMU executable.

QNX reference for the one-shot timeout and channel flag exception:
https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/t/timertimeout.html
