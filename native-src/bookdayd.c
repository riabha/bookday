/* bookdayd: small helper for BookDay running directly on the Kindle.
   Answers the BookDay page on 127.0.0.1 only, opens books by number,
   brings BookDay back when a book closes, and draws the lock picture. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <time.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <sys/wait.h>
#include <netinet/in.h>
#include <arpa/inet.h>

#ifndef BASE
#define BASE "/mnt/us/bookday"
#endif
#ifndef PORT
#define PORT 8127
#endif
#define APP "app://com.bookday.app"
#define HOME "app://com.lab126.booklet.home"

static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }

static void note(const char *s) {
    FILE *f = fopen(BASE "/report.txt", "a");
    if (f) { fprintf(f, "%s\n", s); fclose(f); }
}

/* Runs a program without a shell. Returns its first line in out, if asked. */
static void run(char *const av[], char *out, int n) {
    int p[2]; if (out) out[0] = 0;
    if (pipe(p)) return;
    pid_t c = fork();
    if (c == 0) {
        int z = open("/dev/null", O_RDWR);
        dup2(z, 0); dup2(p[1], 1); dup2(z, 2);
        for (int i = 3; i < 64; i++) close(i);
        execvp(av[0], av); _exit(127);
    }
    close(p[1]);
    char b[256]; int k, got = 0;
    while (c > 0 && (k = read(p[0], b, sizeof b)) > 0)
        for (int i = 0; i < k; i++) if (out && got < n - 1) out[got++] = b[i];
    close(p[0]);
    if (out) { out[got] = 0; out[strcspn(out, "\r\n")] = 0; }
    if (c > 0) waitpid(c, 0, 0);
}

static void start(const char *uri) { char *a[] = { "lipc-set-prop", "com.lab126.appmgrd", "start", (char *)uri, 0 }; run(a, 0, 0); }
static void active(char *o, int n) { char *a[] = { "lipc-get-prop", "com.lab126.appmgrd", "activeApp", 0 }; run(a, o, n); }

/* Lock picture: waits for the Kindle to lock, lets it finish, then draws ours on top. */
static void lock_loop(void) {
    double last = 0;
    for (;;) {
        FILE *f = popen("lipc-wait-event -m -s 0 com.lab126.powerd goingToScreenSaver,outOfScreenSaver 2>/dev/null", "r");
        char l[256]; int any = 0;
        while (f && fgets(l, sizeof l, f)) {
            any = 1;
            if (!strstr(l, "goingToScreenSaver")) { note("woke"); continue; }
            if (now() - last < 3) continue;
            last = now();
            if (access("/var/tmp/koreader.sh", F_OK) == 0) continue; /* KOReader draws its own */
            if (access(BASE "/lock.png", R_OK)) continue;
            sleep(2);
            char *a[] = { "/var/local/bookday/fbink", "-q", "-c", "-f", "-g", "file=" BASE "/lock.png", 0 };
            char *b[] = { "/usr/sbin/eips", "-f", "-g", BASE "/lock.png", 0 };
            int fb = access(a[0], X_OK) == 0;
            run(fb ? a : b, 0, 0);
            note(fb ? "lock picture drawn" : "lock picture drawn (eips)");
        }
        if (f) pclose(f);
        if (!any) sleep(30);
    }
}

static int armed; static double armed_at; static int seen;

static int open_book(int n) {
    FILE *f = fopen(BASE "/books.txt", "r");
    char l[2048]; int i = 0, ok = 0;
    while (f && fgets(l, sizeof l, f)) if (++i == n) { ok = 1; break; }
    if (f) fclose(f);
    l[strcspn(l, "\r\n")] = 0;
    if (!ok || strncmp(l, "app://com.lab126.booklet.reader/mnt/us/", 39)) return 0;
    armed = 1; seen = 0; armed_at = now();
    start(l);
    return 1;
}

static void watch(void) {
    char a[128], m[256];
    active(a, sizeof a);
    if (strstr(a, "reader")) {
        if (!seen) { seen = 1; snprintf(m, sizeof m, "book open after %.1f s", now() - armed_at); note(m); }
    } else if (seen) {
        armed = 0;
        snprintf(m, sizeof m, "book closed, Kindle showed %s, returning to BookDay", a); note(m);
        if (!strstr(a, "bookday")) start(APP);
    } else if (now() - armed_at > 40) { armed = 0; snprintf(m, sizeof m, "book did not open, showing %s", a); note(m); }
}

static void answer(int c) {
    char q[2048], body[512] = "ok", r[900]; int n = 0, k;
    struct timeval tv = { 2, 0 }; setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
    while (n < (int)sizeof q - 1 && (k = read(c, q + n, sizeof q - 1 - n)) > 0) { n += k; q[n] = 0; if (strstr(q, "\r\n\r\n")) break; }
    q[n] = 0;
    int num = 0, go_home = 0, quit = 0; char m[160];
    if (sscanf(q, "GET /open/%d", &num) == 1) { if (num < 1) strcpy(body, "no"); }
    else if (!strncmp(q, "GET /home", 9)) go_home = 1;
    else if (!strncmp(q, "GET /quit", 9)) quit = 1;
    else if (!strncmp(q, "GET /state", 10)) {
        char b[32]; char *a[] = { "lipc-get-prop", "com.lab126.powerd", "battLevel", 0 }; run(a, b, sizeof b);
        snprintf(body, sizeof body, "{\"battery\":%d,\"time\":%ld}", atoi(b), (long)time(0));
    } else if (sscanf(q, "GET /note/%150[A-Za-z0-9_.-]", m) == 1) { char t[180]; snprintf(t, sizeof t, "page: %s", m); note(t); }
    else strcpy(body, "no");
    snprintf(r, sizeof r, "HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nContent-Length: %d\r\n\r\n%s", (int)strlen(body), body);
    if (write(c, r, strlen(r)) < 0) {}
    shutdown(c, SHUT_WR); close(c);
    if (num > 0 && !open_book(num)) note("book not found");
    if (go_home) start(HOME);
    if (quit) { kill(0, SIGTERM); exit(0); }
}

int main(void) {
    int s = socket(AF_INET, SOCK_STREAM, 0), one = 1;
    struct sockaddr_in a; memset(&a, 0, sizeof a);
    a.sin_family = AF_INET; a.sin_port = htons(PORT); a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    if (bind(s, (void *)&a, sizeof a) || listen(s, 8)) { fprintf(stderr, "already running\n"); return 3; }
#ifndef STAY
    if (fork()) return 0;
#endif
    setsid(); if (chdir("/")) {}
    signal(SIGPIPE, SIG_IGN); signal(SIGHUP, SIG_IGN);
    int z = open("/dev/null", O_RDWR); dup2(z, 0); dup2(z, 1); dup2(z, 2);
    if (fork() == 0) { close(s); lock_loop(); _exit(0); }
    note("helper started");
    for (;;) {
        struct pollfd p = { s, POLLIN, 0 };
        int k = poll(&p, 1, armed ? (seen ? 1500 : 500) : -1);
        if (k > 0) { int c = accept(s, 0, 0); if (c >= 0) answer(c); }
        else if (armed) watch();
    }
}
