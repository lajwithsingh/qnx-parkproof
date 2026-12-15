/* ParkProof lab: one clean reply and two ways for MsgSend to time out.
 * One process per endpoint. Use only in the disposable QEMU guest. */
#include <errno.h>
#include <inttypes.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/neutrino.h>
#include <sys/utsname.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static uint64_t stamp(void) {
    struct timespec t;
    if (clock_gettime(CLOCK_MONOTONIC, &t) < 0) _exit(10);
    return (uint64_t)t.tv_sec * UINT64_C(1000000000) + t.tv_nsec;
}

static int client(pid_t server, int chid, uint64_t budget_ns) {
    int coid = ConnectAttach(0, server, chid, _NTO_SIDE_CHANNEL, 0);
    if (coid < 0) return 11;
    const uint32_t request = 42;
    uint32_t ack = 0;
    uint64_t start = stamp();
    /* Arm immediately before MsgSend. A separate kernel call can disarm it. */
    int flags = _NTO_TIMEOUT_SEND | _NTO_TIMEOUT_REPLY;
    if (TimerTimeout(CLOCK_MONOTONIC, flags, NULL, &budget_ns, NULL) < 0)
        return 12;
    long status = MsgSend(coid, &request, sizeof request, &ack, sizeof ack);
    int error = errno;
    uint64_t end = stamp();
    ConnectDetach(coid);

    const char *result;
    if (status == 0 && ack == request) result = "ack";
    else if (status == -1 && error == ETIMEDOUT) result = "timeout";
    else return 13;
    printf("{\"event\":\"%s\",\"client\":%ld,\"request\":%u,"
           "\"start\":\"%" PRIu64 "\",\"end\":\"%" PRIu64 "\"}\n",
           result, (long)getpid(), (unsigned)request, start, end);
    return fflush(stdout) != 0;
}

static int serve(int chid, pid_t child, int reply) {
    union { struct _pulse pulse; uint32_t request; } msg;
    struct _msg_info info;
    rcvid_t rcvid = MsgReceive(chid, &msg, sizeof msg, &info);
    uint64_t received = stamp();
    if (rcvid <= 0 || info.pid != child || info.srcmsglen != sizeof msg.request ||
        msg.request != 42) return 14;
    /* Record receipt independently. The client's reply buffer alone won't
     * tell us about this event if we deliberately withhold the reply. */
    printf("{\"event\":\"receive\",\"server\":%ld,\"client\":%ld,"
           "\"request\":%u,\"received\":\"%" PRIu64 "\"}\n",
           (long)getpid(), (long)child, (unsigned)msg.request, received);
    if (fflush(stdout)) return 15;
    if (reply && MsgReply(rcvid, 0, &msg.request, sizeof msg.request) < 0)
        return 16;
    return 0;
}

int main(void) {
    char input[48], mode[16], extra;
    unsigned ms;
    struct utsname os;
    alarm(12);  /* Independent backstop for the disposable guest. */
    puts("LAB_READY");
    fflush(stdout);
    if (!fgets(input, sizeof input, stdin) || uname(&os) < 0 ||
        sscanf(input, "%15s %u %c", mode, &ms, &extra) != 2 ||
        ms < 100 || ms > 3000) return 2;
    int reply = !strcmp(mode, "reply");
    int skip = !strcmp(mode, "no-receive");
    if (!reply && !skip && strcmp(mode, "no-reply")) return 3;

    int chid = ChannelCreate(0);
    if (chid < 0) return 4;
    pid_t server = getpid();
    printf("{\"event\":\"open\",\"mode\":\"%s\",\"budget\":%u,\"os\":\"%s\","
           "\"version\":\"%s\",\"server\":%ld}\n",
           mode, ms, os.sysname, os.release, (long)server);
    if (fflush(stdout)) return 5;
    pid_t child = fork();
    if (child < 0) return 6;
    if (child == 0) _exit(client(server, chid, (uint64_t)ms * 1000000));

    /* Keep the channel open until the sender returns in all three cases. */
    int rc = skip ? 0 : serve(chid, child, reply);
    if (rc) kill(child, SIGKILL);
    int status;
    if (waitpid(child, &status, 0) != child || !WIFEXITED(status) ||
        WEXITSTATUS(status) != 0 || rc) return 7;
    if (ChannelDestroy(chid) < 0) return 8;
    puts("{\"event\":\"closed\"}");
    return fflush(stdout) != 0;
}
