# ParkProof developer guide

[Open the public guide](https://lajwithsingh.github.io/qnx-parkproof/) or open [index.html](index.html) with its adjacent media folder and ZIP. The single page includes a narrated [application demonstration](media/demo.mp4), [setup video](media/setup.mp4), the [full runnable source ZIP](ParkProof.zip), and instructions for Linux and QEMU.

See [START-HERE.md](START-HERE.md) for the exact instructions distributed inside the ZIP. The recorded dashboard works without a license. Live tests need your own licensed QNX SDP 8.0 installation with x86-64 support.

## Publishing

Edit [page.html](page.html) and run `node scripts/tutorial.mjs` with Node 24 and Info-ZIP. The generator rebuilds ParkProof.html in a temporary folder, copies only runtime dependencies and selected examples, and embeds the ZIP digest into the guide. Deploy index.html, ParkProof.zip and only media/demo.mp4, media/setup.mp4, media/setup.jpg, and media/vehicle.png. Keep the SDK, host utilities, guest images and .parkproof directory private.

The video files include English narration and visible captions. [YouTube release notes](YOUTUBE.md) include descriptions and subtitle files. Video links on the home page point directly to the site’s own MP4s.

## Optional offline developer exercise

The previous interactive exercise remains available [locally](exercise.html), separate from the main page. Run `node scripts/exercise.mjs` after editing exercise-template.html or the [two-process example](lab/README.md). The [1,000 ms](trace-1000.json) and [250 ms](trace-250.json) recordings came from QNX 8.0.0 under QEMU. Run `node --test --test-isolation=none api/tests/tutorial.test.mjs` to check the guide and exercise.
