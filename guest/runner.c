/* Single-dispatcher IPC keeps cycles in the work queue, outside MsgSend. */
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

typedef struct { int tick, request, kind, from, to; } Work;
typedef struct { int mask, from, kind, to, tick, next; } Rule;
#include "routes.h"
enum { BASE, LOOP, SUPPRESS, FAST, PLAN, LATE, FREEZE, LOST };
static const char *modes[]={"baseline","loop","suppressed","fast","planned","late","freeze","lost"};
enum { SERVICES=6, MAX_WORK=32, CAP=64 };
#define COUNT(a) (sizeof(a)/sizeof((a)[0]))
/* Interactive demonstrations use a slower guest clock schedule. The
 * original measurement mode keeps its 100 ms ticks and buffered I/O. */
static uint64_t tick_ns=UINT64_C(100000000);
static int live;
typedef struct { Work work; int off; uint64_t delay_until; } Command;
typedef struct { uint64_t received, applied; int repeated, suppressed, n; Work next[16]; } Result;
typedef struct { uint64_t entered; int channel; } Hello;
typedef struct { pid_t pid; int coid; uint64_t entered, ready, reaped; } Process;
static Process service[SERVICES];
static Work queue[CAP];
static int pending, mode, seq;
static uint64_t origin;

static uint64_t now(void) {
    struct timespec ts;
    if(clock_gettime(CLOCK_MONOTONIC,&ts)<0) _exit(10);
    return (uint64_t)ts.tv_sec*1000000000+ts.tv_nsec;
}
static void until(uint64_t ns) {
    struct timespec ts={ns/1000000000,ns%1000000000};
    int err;
    do { err=clock_nanosleep(CLOCK_MONOTONIC,TIMER_ABSTIME,&ts,NULL); } while(err==EINTR);
    if(err) _exit(11);
}
static int timer(int flags, uint64_t allowance) {
    const uint64_t timeout=UINT64_C(1000000000)+allowance;
    return TimerTimeout(CLOCK_MONOTONIC,flags,NULL,&timeout,NULL);
}
static int send_msg(int coid, const void *msg, size_t len, void *reply, size_t size, uint64_t allowance) {
    if(timer(_NTO_TIMEOUT_SEND|_NTO_TIMEOUT_REPLY,allowance)<0) return -1;
    return MsgSend(coid,msg,len,reply,size);
}
static void handler(int id,pid_t parent,int startup) {
    Hello hello={.entered=now()};
    int channel=hello.channel=ChannelCreate(0);
    int coid=ConnectAttach(0,parent,startup,_NTO_SIDE_CHANNEL,0);
    if(channel<0 || coid<0 || send_msg(coid,&hello,sizeof hello,NULL,0,0)!=0) _exit(2);
    ConnectDetach(coid);
    int seen[2][4]={{0}}, off=0;
    int routes=(mode>=FAST?2:1)|(mode==BASE?0:4);
    for(;;) {
        Command cmd;
        struct _msg_info info;
        rcvid_t r=MsgReceive(channel,&cmd,sizeof cmd,&info);
        if(r<=0 || info.pid!=parent || info.srcmsglen!=sizeof cmd) _exit(3);
        Work w=cmd.work;
        if(w.to!=id || off || w.kind<0 || w.kind>=4 || w.request<0 || w.request>=2) _exit(4);
        Result result={.received=now()};
        if(cmd.off) {
            if(cmd.delay_until) until(cmd.delay_until);
            off=1;
            result.applied=now();
            if(mode==LOST && id==4) { for(;;) pause(); }
        } else {
            if(mode==FREEZE && id==1) { for(;;) pause(); }
            result.repeated=seen[w.request][w.kind];
            seen[w.request][w.kind]=1;
            result.suppressed=result.repeated && mode!=LOOP;
            for(size_t i=0;i<COUNT(rules) && !result.suppressed;i++) {
                Rule e=rules[i];
                if((routes&e.mask) && e.from==id && e.kind==w.kind)
                    result.next[result.n++]=(Work){e.tick>w.tick?e.tick:w.tick,w.request,e.next,id,e.to};
            }
        }
        if(MsgReply(r,0,&result,sizeof result)<0) _exit(5);
    }
}
static int launch(void) {
    int startup=ChannelCreate(0);
    pid_t parent=getpid();
    if(startup<0) return -1;
    for(int i=0;i<SERVICES;i++) {
        pid_t child=fork();
        if(child<0) return -1;
        if(child==0) { handler(i,parent,startup); _exit(6); }
        service[i].pid=child;
        struct _msg_info info;
        union { struct _pulse pulse; Hello hello; } ready;
        if(timer(_NTO_TIMEOUT_RECEIVE,0)<0) return -1;
        rcvid_t r=MsgReceive(startup,&ready,sizeof ready,&info);
        if(r<=0 || info.pid!=child || info.srcmsglen!=sizeof(Hello)) return -1;
        service[i].coid=ConnectAttach(0,child,ready.hello.channel,_NTO_SIDE_CHANNEL,0);
        if(service[i].coid<0 || MsgReply(r,0,NULL,0)<0) return -1;
        service[i].entered=ready.hello.entered;
        service[i].ready=now();
    }
    return ChannelDestroy(startup);
}
static int cleanup(void) {
    int failed=0;
    for(int i=0;i<SERVICES;i++) {
        pid_t pid=service[i].pid;
        if(pid<=0) continue;
        if(service[i].coid>0) ConnectDetach(service[i].coid);
        kill(pid,SIGKILL);
        int status;
        pid_t done;
        do { done=waitpid(pid,&status,0); } while(done<0 && errno==EINTR);
        if(done!=pid || !WIFSIGNALED(status) || WTERMSIG(status)!=SIGKILL) failed=1;
        service[i].reaped=now();
    }
    return failed;
}
/* Preserve insertion order for same-tick follow-ups. */
static int enqueue(Work w) {
    if(pending==CAP) return -1;
    int i=pending++;
    while(i && queue[i-1].tick>w.tick) { queue[i]=queue[i-1]; i--; }
    queue[i]=w;
    return 0;
}
static int dispatch(Command cmd) {
    Work w=cmd.work;
    Process p=service[w.to];
    Result result={0};
    uint64_t sent=now();
    /* Only the deliberately delayed command may wait past its target instant. */
    uint64_t allowance=cmd.delay_until>sent?cmd.delay_until-sent:0;
    int rc=send_msg(p.coid,&cmd,sizeof cmd,&result,sizeof result,allowance);
    int error=errno;
    uint64_t end=now();
    if(rc!=0 && (rc!=-1 || error!=ETIMEDOUT)) return -1;
    if(!rc && !cmd.off) {
        pending--;
        memmove(queue,queue+1,pending*sizeof(Work));
        for(int j=0;j<result.n;j++) if(enqueue(result.next[j])<0) return -1;
    }
    printf("{\"seq\":%d,\"event\":\"%s\",\"due\":%d,\"pid\":%ld,\"to\":%d,"
           "\"sent\":\"%" PRIu64 "\",\"end\":\"%" PRIu64 "\",\"depth\":%d",
           ++seq,cmd.off?"off":"work",w.tick,(long)p.pid,w.to,sent,end,pending);
    if(!cmd.off) printf(",\"request\":%d,\"kind\":%d,\"from\":%d",w.request,w.kind,w.from);
    if(rc) printf(",\"timeout\":true");
    else {
        printf(",\"received\":\"%" PRIu64 "\"",result.received);
        if(cmd.off) printf(",\"applied\":\"%" PRIu64 "\"",result.applied);
        else printf(",\"repeat\":%d,\"skip\":%d",result.repeated,result.suppressed);
    }
    puts("}");
    if(live && fflush(stdout)) return -1;
    return rc?1:0;
}
static const char *execute(void) {
    const int *schedule=off_ticks[mode<FAST?0:mode==FAST?1:2];
    for(size_t i=0;i<COUNT(inputs);i++) if(enqueue(inputs[i])) return "error";
    int work=0;
    for(int t=1;t<=12;t++) {
        until(origin+(t-1)*tick_ns);
        while(pending && queue[0].tick<=t) {
            if(work++>=MAX_WORK) return "limit";
            int rc=dispatch((Command){.work=queue[0]});
            if(rc) return rc>0?"timeout":"error";
            if(live && pending && queue[0].tick<=t) until(now()+UINT64_C(370000000));
        }
        for(int i=0;i<SERVICES;i++) if(schedule[i]==t) {
            Command cmd={.off=1,.work={.tick=t,.to=i}};
            if(mode==LATE && i==4) cmd.delay_until=origin+9*tick_ns;
            int rc=dispatch(cmd);
            if(rc) return rc>0?"timeout":"error";
        }
        if(live) {
            until(origin+t*tick_ns);
            printf("PP_TICK %d\n",t);
            if(fflush(stdout)) return "error";
        }
    }
    if(!live) until(origin+12*tick_ns);
    return pending?"incomplete":"complete";
}
int main(void) {
    char choice[32];
    struct utsname os;
    /* Flush individual events only in interactive mode. */
    static char logbuf[32768];
    setvbuf(stdout,logbuf,_IOFBF,sizeof logbuf);
    alarm(15);
    puts("PP_READY");
    fflush(stdout);
    if(!fgets(choice,sizeof choice,stdin) || uname(&os)<0) return 1;
    choice[strcspn(choice,"\r\n")]=0;
    if(!strcmp(choice,"probe") || !strcmp(choice,"timeout")) {
        execl("/proc/boot/parkproof-probe","parkproof-probe",
              !strcmp(choice,"timeout")?"--withhold-reply":NULL,(char *)NULL);
        return 2;
    }
    if(!strncmp(choice,"live:",5)) {
        live=1;
        tick_ns=UINT64_C(1400000000);
        alarm(30);
    }
    const char *name=live?choice+5:choice;
    for(mode=0;mode<(int)COUNT(modes);mode++) if(!strcmp(name,modes[mode])) break;
    if(mode==(int)COUNT(modes)) return 3;
    const uint64_t launch_start=now();
    if(launch()<0) { perror("launch"); cleanup(); return 4; }
    origin=now();
    printf("{\"schema\":2,\"os\":\"%s\",\"release\":\"%s\",\"mode\":\"%s\","
           "\"build\":\"%s\",\"model\":\"%s\",\"origin\":\"%" PRIu64 "\","
           "\"width\":\"%" PRIu64 "\",\"runner\":%ld,\"pids\":[",
           os.sysname,os.release,name,BUILD,MODEL,origin,tick_ns,(long)getpid());
    for(int i=0;i<SERVICES;i++) printf("%s%ld",i?",":"",(long)service[i].pid);
    printf("],\"launch\":\"%" PRIu64 "\",\"startup\":[",launch_start);
    for(int i=0;i<SERVICES;i++)
        printf("%s[\"%" PRIu64 "\",\"%" PRIu64 "\"]",i?",":"",service[i].entered,service[i].ready);
    puts("]}");
    if(live && fflush(stdout)) { cleanup(); return 5; }
    const char *status=execute();
    const uint64_t end=now();
    if(cleanup()) return 6;
    printf("{\"status\":\"%s\",\"count\":%d,\"pending\":%d,\"end\":\"%" PRIu64 "\",\"reaped\":[",
           status,seq,pending,end);
    for(int i=0;i<SERVICES;i++) printf("%s\"%" PRIu64 "\"",i?",":"",service[i].reaped);
    puts("]}");
    return fflush(stdout)!=0;
}
