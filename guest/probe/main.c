/* One real Charge -> Cache transaction. No simulator or host IPC fallback. */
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

static const uint64_t limit_ns = UINT64_C(2000000000);
static const char request[] = "R1:charge_done";
struct reply { uint64_t received; uint32_t id; };

static uint64_t now(void) {
    struct timespec ts;
    if (clock_gettime(CLOCK_MONOTONIC, &ts) == -1) {
        perror("clock_gettime");
        _exit(1);
    }
    return (uint64_t)ts.tv_sec * UINT64_C(1000000000) + ts.tv_nsec;
}

static int client(pid_t server, int channel, int withhold) {
    int coid = ConnectAttach(0, server, channel, _NTO_SIDE_CHANNEL, 0);
    if (coid < 0) { perror("ConnectAttach"); return 1; }
    struct reply ack = {0};
    uint64_t sent = now();
    if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_SEND | _NTO_TIMEOUT_REPLY,
                     NULL, &limit_ns, NULL) < 0) {
        perror("TimerTimeout send");
        return 1;
    }
    int status = MsgSend(coid, request, sizeof request, &ack, sizeof ack);
    int error = errno;
    uint64_t ended = now();
    ConnectDetach(coid);
    if (withhold ? (status != -1 || error != ETIMEDOUT)
                 : (status != 0 || ack.id != 1 || ack.received < sent || ack.received > ended)) {
        fprintf(stderr, "Unexpected IPC result %d (errno %d)\n", status, error);
        return 1;
    }
    printf("{\"event\":\"%s\",\"request\":\"R1\",\"client\":%ld,"
           "\"server\":%ld,\"sent_ns\":\"%" PRIu64 "\",\"end_ns\":\"%" PRIu64 "\"}\n",
           withhold ? "timeout" : "reply", (long)getpid(), (long)server, sent, ended);
    return fflush(stdout) != 0;
}

int main(int argc, char **argv) {
    int withhold = argc == 2 && strcmp(argv[1], "--withhold-reply") == 0;
    if (argc != 1 && !withhold) {
        fprintf(stderr, "Usage: parkproof-probe [--withhold-reply]\n");
        return 2;
    }
    struct utsname os;
    if (uname(&os) < 0) { perror("uname"); return 1; }
    /* Deliberately omit _NTO_CHF_UNBLOCK so a blocked sender can time out. */
    int channel = ChannelCreate(0);
    if (channel == -1) { perror("ChannelCreate"); return 1; }
    pid_t server = getpid();
    pid_t child = fork();
    if (child == -1) { perror("fork"); return 1; }
    if (child == 0) _exit(client(server, channel, withhold));

    union { struct _pulse pulse; char data[64]; } msg;
    struct _msg_info info;
    int ok = 0, status;
    alarm(8);
    if (TimerTimeout(CLOCK_MONOTONIC, _NTO_TIMEOUT_RECEIVE, NULL, &limit_ns, NULL) < 0) {
        perror("TimerTimeout receive");
        goto done;
    }
    rcvid_t rcvid = MsgReceive(channel, &msg, sizeof msg, &info);
    struct reply ack = {now(), 1};
    if (rcvid < 0) { perror("MsgReceive"); goto done; }
    if (!rcvid || info.pid != child || info.srcmsglen != sizeof request ||
        memcmp(msg.data, request, sizeof request)) {
        fprintf(stderr, "Unexpected message or sender\n");
        goto done;
    }
    printf("{\"event\":\"receive\",\"request\":\"R1\",\"os\":\"%s\","
           "\"release\":\"%s\",\"arch\":\"%s\",\"client\":%ld,\"server\":%ld,"
           "\"received_ns\":\"%" PRIu64 "\"}\n", os.sysname, os.release, os.machine,
           (long)child, (long)server, ack.received);
    if (fflush(stdout) != 0) goto done;
    if (!withhold && MsgReply(rcvid, 0, &ack, sizeof ack) == -1) {
        perror("MsgReply");
        goto done;
    }
    ok = 1;
done:
    if (!ok) kill(child, SIGKILL);
    if (waitpid(child, &status, 0) != child || !WIFEXITED(status) || WEXITSTATUS(status)) ok = 0;
    ChannelDestroy(channel);
    return ok ? 0 : 1;
}
