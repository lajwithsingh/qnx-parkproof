.PHONY: image
image: build/lab.ifs

build/ipc-lab: ipc.c Makefile
	mkdir -p build
	qcc -Vgcc_ntox86_64 -Wall -Wextra -O2 -o $@ $<

build/lab.ifs: lab.build build/ipc-lab
	cd build && mkifs ../lab.build lab.ifs
