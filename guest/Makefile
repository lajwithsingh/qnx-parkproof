QCC ?= qcc
TARGET ?= gcc_ntox86_64
OUT ?= ../.parkproof/guest

.PHONY: probe
probe: $(OUT)/parkproof-probe

$(OUT)/parkproof-probe: probe/main.c Makefile
	@command -v $(QCC) >/dev/null || { echo "Source qnxsdp-env.sh from QNX SDP 8.0 first" >&2; exit 1; }
	mkdir -p $(OUT)
	$(QCC) -V$(TARGET) -Wall -Wextra -O2 -o $@ $<

.PHONY: image
image: $(OUT)/parkproof.ifs

$(OUT)/routes.h: ../scripts/pack.mjs ../scenarios/demo/vehicle.mjs ../api/core/*.mjs runner.c
	mkdir -p $(OUT)
	cd .. && node scripts/pack.mjs "$(abspath $@)"

$(OUT)/parkproof-runner: runner.c $(OUT)/routes.h Makefile
	$(QCC) -V$(TARGET) -Wall -Wextra -O2 -I$(OUT) -o $@ $<

$(OUT)/parkproof.ifs: parkproof.build $(OUT)/parkproof-probe $(OUT)/parkproof-runner
	cd $(OUT) && mkifs $(abspath $<) parkproof.ifs

.PHONY: sensors
sensors: $(OUT)/sensors.ifs

$(OUT)/sensors.ifs: sensors.c parkproof.build Makefile
	mkdir -p $(OUT)
	$(QCC) -V$(TARGET) -Wall -Wextra -O2 -o $(OUT)/parkproof-sensors $<
	sed -e '/parkproof-probe/d' -e 's/parkproof-runner/parkproof-sensors/g' parkproof.build > $(OUT)/sensors.build
	cd $(OUT) && mkifs sensors.build sensors.ifs
