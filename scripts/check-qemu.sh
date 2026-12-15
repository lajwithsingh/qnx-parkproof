#!/usr/bin/env bash
# Offline x86 QEMU host check. No QNX code, guest image or root access needed.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/qemu-env.sh"
for program in qemu-system-x86_64 qemu-img qemu-io as ld ssh scp make mformat mcopy genisoimage isoinfo; do
    command -v "$program" >/dev/null || { echo "Missing $program" >&2; exit 1; }
done
qemu-system-x86_64 --version | head -1
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
cd "$work"
export TMPDIR="$work"

# Confirm that both removable media formats preserve a file.
printf 'ParkProof transfer test\n' > test.txt
mformat -C -f 1440 -i test.img ::
mcopy -i test.img test.txt ::TEST.TXT
mcopy -i test.img ::TEST.TXT - | cmp test.txt -
genisoimage -quiet -o test.iso test.txt
isoinfo -i test.iso -x '/TEST.TXT;1' | cmp test.txt -
echo 'PASS  FAT and ISO round trips'

# Boot an original 512-byte test sector in SeaBIOS. Write OK to the QEMU
# debug console, then signal completion with isa-debug-exit value 16.
cat > probe.s <<'ASM'
.code16
.global _start
_start:
    movb $79, %al
    outb %al, $0xe9
    movb $75, %al
    outb %al, $0xe9
    movb $16, %al
    outb %al, $0xf4
    hlt
.org 510
.word 0xaa55
ASM
as --32 -o probe.o probe.s
ld -m elf_i386 --oformat binary -Ttext 0x7c00 -o probe.raw probe.o
truncate -s 8M probe.raw
qemu-img convert -f raw -O qcow2 probe.raw probe.qcow2
qemu-img check -q probe.qcow2
qemu-io -f qcow2 -c 'read 0 512' probe.qcow2 >/dev/null
echo 'PASS  QCOW2 conversion, integrity and read'
status=0
timeout 15s qemu-system-x86_64 -machine pc,accel=tcg -m 128M \
    -display none -monitor none -serial none -no-reboot \
    -drive file=probe.qcow2,format=qcow2,if=ide,snapshot=on \
    -boot order=c -nic user,model=e1000,restrict=on \
    -debugcon file:marker -device isa-debug-exit,iobase=0xf4,iosize=1 || status=$?
if [[ "$status" != 33 || ! -f marker || "$(cat marker)" != OK ]]; then
    echo "Boot probe failed, exit $status" >&2
    exit 1
fi
echo 'PASS  TCG x86 boot with a restricted user-mode NIC'
if [[ -r /dev/kvm && -w /dev/kvm ]]; then
    echo 'KVM device present. This check used TCG.'
else
    echo 'KVM unavailable. Use software emulation.'
fi
for program in qcc mkifs mkqnximage; do
    command -v "$program" || echo "QNX tool absent from PATH — $program"
done
echo 'Host check complete. QNX boot and compilation require separate checks.'
