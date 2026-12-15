/* Virtual vehicle inputs arrive over the guest serial console. Each worker
 * decides its own wake reasons and modeled power over synchronous QNX IPC. */
#include <sys/neutrino.h>
#include <sys/utsname.h>
#include <sys/wait.h>
#include <inttypes.h>
#include <signal.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>

enum { CHARGE, CACHE, SYNC, HISTORY, DISPLAY, TELEMETRY, COUNT };
enum { CABLE, DOOR, SEAT, HATCH, KEY, PHONE, TEMP, PSI, INPUTS };
typedef struct { int v[INPUTS], withhold; } Sample;
typedef struct { uint64_t received; int reasons, mw; } Reply;
static pid_t workers[COUNT];
static int links[COUNT];

static uint64_t now(void) {
    struct timespec t;
    if(clock_gettime(CLOCK_MONOTONIC,&t)) _exit(20);
    return (uint64_t)t.tv_sec*1000000000+t.tv_nsec;
}
static int send_request(int coid, const void *data, size_t len, void *out, size_t size) {
    const uint64_t timeout=UINT64_C(1000000000);
    if(TimerTimeout(CLOCK_MONOTONIC,_NTO_TIMEOUT_SEND|_NTO_TIMEOUT_REPLY,NULL,&timeout,NULL))return -1;
    return MsgSend(coid,data,len,out,size);
}
static void worker(int id,pid_t parent,int startup) {
    int channel=ChannelCreate(0),link=ConnectAttach(0,parent,startup,_NTO_SIDE_CHANNEL,0);
    if(channel<0||link<0||send_request(link,&channel,sizeof channel,NULL,0))_exit(1);
    ConnectDetach(link);
    for(;;){
        Sample s;
        struct _msg_info info;
        rcvid_t rc=MsgReceive(channel,&s,sizeof s,&info);
        if(rc<=0||info.pid!=parent||info.srcmsglen!=sizeof s)_exit(2);
        /* A lab-only command makes one worker stop replying. The supervisor
         * must observe a real MsgSend timeout before replacing this child. */
        if(s.withhold)for(;;)pause();
        Reply r={.received=now()};
        switch(id){
            case CHARGE:
                if(s.v[CABLE])r.reasons|=1<<CABLE;
                if(s.v[TEMP]>=45)r.reasons|=1<<TEMP;
                break;
            case CACHE: if(s.v[KEY])r.reasons=1<<KEY; break;
            case SYNC: if(s.v[PHONE])r.reasons=1<<PHONE; break;
            case HISTORY: if(s.v[HATCH])r.reasons=1<<HATCH; break;
            case DISPLAY:
                if(s.v[DOOR])r.reasons|=1<<DOOR;
                if(s.v[SEAT])r.reasons|=1<<SEAT;
                break;
            case TELEMETRY: if(s.v[PSI]<30)r.reasons=1<<PSI; break;
        }
        const int mw[]={1800,800,2400,600,10800,1600};
        if(r.reasons)r.mw=mw[id];
        if(MsgReply(rc,0,&r,sizeof r))_exit(3);
    }
}
static int start(int first,int end){
    int startup=ChannelCreate(0);
    if(startup<0)return -1;
    pid_t parent=getpid();
    for(int i=first;i<end;i++){
        pid_t child=fork();
        if(child<0)return -1;
        if(!child){worker(i,parent,startup);_exit(4);}
        workers[i]=child;
        union {struct _pulse pulse;int channel;} m;
        struct _msg_info info;
        rcvid_t rc=MsgReceive(startup,&m,sizeof m,&info);
        if(rc<=0||info.pid!=child||info.srcmsglen!=sizeof(int))return -1;
        links[i]=ConnectAttach(0,child,m.channel,_NTO_SIDE_CHANNEL,0);
        if(links[i]<0||MsgReply(rc,0,NULL,0))return -1;
    }
    return ChannelDestroy(startup);
}
static int sample(int seq,Sample *s,const struct utsname *os){
    printf("{\"os\":\"%s\",\"release\":\"%s\",\"seq\":%d,\"runner\":%ld,\"input\":[",os->sysname,os->release,seq,(long)getpid());
    for(int i=0;i<INPUTS;i++)printf("%s%d",i?",":"",s->v[i]);
    printf("],\"replies\":[");
    int total=0;
    for(int i=0;i<COUNT;i++){
        Reply r;
        uint64_t sent=now();
        if(send_request(links[i],s,sizeof *s,&r,sizeof r))return -1;
        uint64_t end=now();
        total+=r.mw;
        printf("%s{\"service\":%d,\"pid\":%ld,\"reasons\":%d,\"mw\":%d,"
            "\"sent\":\"%" PRIu64 "\",\"received\":\"%" PRIu64 "\",\"end\":\"%" PRIu64 "\"}",
            i?",":"",i,(long)workers[i],r.reasons,r.mw,sent,r.received,end);
    }
    printf("],\"totalMw\":%d}\n",total);
    return fflush(stdout);
}
static int recover(int seq,int id,Sample *s,const struct utsname *os){
    if(sample(seq,s,os))return -1;
    Sample probe=*s;
    probe.withhold=1;
    Reply unused;
    pid_t old=workers[id];
    uint64_t sent=now();
    if(send_request(links[id],&probe,sizeof probe,&unused,sizeof unused)!=-1||errno!=ETIMEDOUT)return -1;
    uint64_t end=now();
    printf("{\"event\":\"timeout\",\"seq\":%d,\"service\":%d,\"pid\":%ld,"
           "\"error\":\"ETIMEDOUT\",\"sent\":\"%" PRIu64 "\",\"end\":\"%" PRIu64 "\"}\n",
           seq,id,(long)old,sent,end);
    if(fflush(stdout))return -1;
    int status;
    if(kill(old,SIGKILL)||waitpid(old,&status,0)!=old||!WIFSIGNALED(status)||
       WTERMSIG(status)!=SIGKILL||ConnectDetach(links[id]))return -1;
    if(start(id,id+1))return -1;
    printf("{\"event\":\"restarted\",\"seq\":%d,\"service\":%d,\"pid\":%ld,"
           "\"ready\":\"%" PRIu64 "\"}\n",seq,id,(long)workers[id],now());
    if(fflush(stdout))return -1;
    return sample(seq,s,os);
}
int main(void){
    struct utsname os;
    alarm(10);
    if(uname(&os)||start(0,COUNT))return 1;
    puts("SENSORS_READY");
    fflush(stdout);
    char line[80];
    for(;;){
        alarm(80);
        if(!fgets(line,sizeof line,stdin))break;
        alarm(5);
        Sample s={0};
        int seq,*v=s.v,id=-1;
        const char *values=line;
        if(line[0]=='F'){
            id=line[1]-'0';
            if(id<0||id>=COUNT||line[2]!=' ')return 2;
            values=line+3;
        }
        char extra;
        if(sscanf(values,"%d %d %d %d %d %d %d %d %d %c",&seq,&v[0],&v[1],&v[2],&v[3],&v[4],&v[5],&v[6],&v[7],&extra)!=9||seq<1)break;
        for(int i=0;i<TEMP;i++)if(v[i]<0||v[i]>1)return 2;
        if(v[TEMP]<0||v[TEMP]>70||v[PSI]<10||v[PSI]>50)return 3;
        if(id>=0?recover(seq,id,&s,&os):sample(seq,&s,&os))return 4;
    }
    for(int i=0;i<COUNT;i++){
        ConnectDetach(links[i]);
        kill(workers[i],SIGKILL);
        waitpid(workers[i],NULL,0);
    }
    return 0;
}
