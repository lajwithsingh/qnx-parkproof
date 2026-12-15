# ParkProof videos

Both narrated videos are ready for public release. They use the application’s cutaway artwork, animated explanations and captured test data. They include synthetic English narration and on-screen captions. No YouTube upload has been made.

## ParkProof | Finding hidden battery drain with QNX 8.0

[MP4](media/demo.mp4) · [English subtitles](media/demo.srt) · [Thumbnail](media/demo.jpg)

Six services confirm shutdown, but a parked EV still draws 2 W. Follow the messages, see ParkProof replace an unresponsive worker and use one shared power meter to isolate Cache and Display. A final healthy control shows how to verify the fix.

The QNX processes run in QEMU. Vehicle inputs, electrical loads and meter data are simulated. The demo uses recorded evidence and animated visualizations.

Download the project and run it locally at https://lajwithsingh.github.io/qnx-parkproof/

## How to run ParkProof locally | Offline demo and live QNX setup

[MP4](media/setup.mp4) · [English subtitles](media/setup.srt) · [Thumbnail](media/setup.jpg)

Download ParkProof and open the portable dashboard, then build and stream a live shutdown test on Linux. Follow the toolchain checks, start the server, inspect sensors and export a decision.

Download and commands at https://lajwithsingh.github.io/qnx-parkproof/#setup

Live mode requires your own licensed QNX SDP 8.0 installation with x86-64 support, Node.js 24, Bash, GNU Make and QEMU. Recorded mode works offline without the SDK.
