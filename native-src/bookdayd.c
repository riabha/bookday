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
#include <dirent.h>
#include <strings.h>
#include <sys/stat.h>

#ifndef BASE
#define BASE "/mnt/us/bookday"
#endif
#ifndef PORT
#define PORT 8127
#endif
#ifndef ROOT
#define ROOT "/mnt/us"
#endif
#define APP "app://com.bookday.app"
#define STATUS "/tmp/bookday-status"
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

/* Starts one of BookDay's own scripts and does not wait for it. */
static void script(const char *name) {
    char path[200]; snprintf(path, sizeof path, BASE "/%s", name);
    if (fork() == 0) {
        setsid();
        int z = open("/dev/null", O_RDWR); dup2(z, 0); dup2(z, 1); dup2(z, 2);
        for (int i = 3; i < 64; i++) close(i);
        execlp("sh", "sh", path, (char *)0); _exit(127);
    }
}

/* Today's lock picture, or the general one. The day follows the zone in BASE/zone.txt (seconds). */
static const char *lock_file(void) {
    static char name[200]; long zone = 0;
    FILE *f = fopen(BASE "/zone.txt", "r"); if (f) { if (fscanf(f, "%ld", &zone) != 1) zone = 0; fclose(f); }
    time_t t = time(0) + zone; struct tm g; gmtime_r(&t, &g);
    snprintf(name, sizeof name, BASE "/lock/%04d%02d%02d.png", g.tm_year + 1900, g.tm_mon + 1, g.tm_mday);
    if (access(name, R_OK)) snprintf(name, sizeof name, BASE "/lock.png");
    return name;
}

/* ---- The bookshelf ---- */
struct book { char *path; long time, opened; char cover[80]; };
static struct book *bk; static int nb, cap;

static int kind(const char *n) {
    const char *e = strrchr(n, '.'); if (!e) return 0;
    return !strcasecmp(e, ".kfx") ? 2 : (!strcasecmp(e, ".azw3") || !strcasecmp(e, ".mobi") || !strcasecmp(e, ".prc") || !strcasecmp(e, ".pdf"));
}

static void scan(const char *dir, int depth) {
    DIR *d = opendir(dir); struct dirent *e; struct stat st; char p[1024];
    while (d && (e = readdir(d))) {
        int l = strlen(e->d_name);
        if (e->d_name[0] == '.' || strpbrk(e->d_name, "\r\n\t") || !strcmp(e->d_name, "dictionaries")) continue;
        if (snprintf(p, sizeof p, "%s/%s", dir, e->d_name) >= (int)sizeof p || stat(p, &st)) continue;
        if (S_ISDIR(st.st_mode)) { if (depth && !(l > 4 && !strcmp(e->d_name + l - 4, ".sdr"))) scan(p, depth - 1); continue; }
        if (!kind(e->d_name)) continue;
        if (nb == cap) { cap = cap ? cap * 2 : 128; bk = realloc(bk, cap * sizeof *bk); if (!bk) exit(1); }
        memset(&bk[nb], 0, sizeof *bk); bk[nb].path = strdup(p); bk[nb++].time = st.st_mtime;
    }
    if (d) closedir(d);
}

/* Amazon saves a small cover at the same moment as the book. */
static void covers(void) {
    DIR *d = opendir(ROOT "/system/thumbnails"); struct dirent *e; struct stat st; char p[400];
    long *gap = malloc((nb + 1) * sizeof *gap);
    for (int i = 0; i < nb; i++) gap[i] = 5;
    while (d && (e = readdir(d))) {
        const char *n = e->d_name;
        if (strncmp(n, "thumbnail_", 10) || strlen(n) != 20 || strcmp(n + 16, ".jpg")) continue;
        snprintf(p, sizeof p, ROOT "/system/thumbnails/%s", n);
        if (stat(p, &st)) continue;
        for (int i = 0; i < nb; i++) {
            long g = labs((long)st.st_mtime - bk[i].time);
            if (kind(bk[i].path) == 2 && g < gap[i]) { gap[i] = g; snprintf(bk[i].cover, sizeof bk[i].cover, "%.20s", n); }
        }
    }
    if (d) closedir(d);
    free(gap);
}

static int order(const void *x, const void *y) {
    const struct book *a = x, *b = y;
    if (a->opened != b->opened) return a->opened < b->opened ? 1 : -1;
    if (a->time != b->time) return a->time < b->time ? 1 : -1;
    return strcmp(a->path, b->path);
}

static void load_books(void) {
    for (int i = 0; i < nb; i++) free(bk[i].path);
    nb = 0;
    scan(ROOT "/documents", 2); covers();
    FILE *f = fopen(BASE "/opened.txt", "r"); char l[1200];
    while (f && fgets(l, sizeof l, f)) {
        char *t = strchr(l, '\t'); if (!t) continue;
        t[strcspn(t, "\r\n")] = 0;
        for (int i = 0; i < nb; i++) if (!strcmp(bk[i].path, t + 1) && atol(l) > bk[i].opened) bk[i].opened = atol(l);
    }
    if (f) fclose(f);
    qsort(bk, nb, sizeof *bk, order);
}

static void send_books(FILE *o) {
    load_books();
    fprintf(o, "[");
    for (int i = 0; i < nb; i++) {
        fprintf(o, "%s{\"n\":%d,\"file\":\"", i ? ",\n" : "", i + 1);
        for (const unsigned char *c = (void *)strrchr(bk[i].path, '/') + 1; *c; c++)
            if (*c < 32 || *c == '"' || *c == '\\') fprintf(o, "\\u%04x", *c); else fputc(*c, o);
        fprintf(o, "\",\"cover\":\"%s\"}", bk[i].cover);
    }
    fprintf(o, "]");
}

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
            const char *pic = lock_file(); char arg[220];
            if (access(pic, R_OK)) continue;
            snprintf(arg, sizeof arg, "file=%s", pic);
            sleep(2);
            char *a[] = { "/var/local/bookday/fbink", "-q", "-c", "-f", "-g", arg, 0 };
            char *b[] = { "/usr/sbin/eips", "-f", "-g", (char *)pic, 0 };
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
    char u[3300]; int k;
    if (!nb) load_books();
    if (n < 1 || n > nb) return 0;
    const char *p = bk[n - 1].path;
    k = snprintf(u, sizeof u, "app://com.lab126.booklet.reader");
    for (const unsigned char *c = (void *)p; *c && k < (int)sizeof u - 4; c++)
        if ((*c >= '0' && *c <= '9') || (*c >= 'A' && *c <= 'Z') || (*c >= 'a' && *c <= 'z') || strchr("-._~/", *c)) u[k++] = *c;
        else k += sprintf(u + k, "%%%02X", *c);
    u[k] = 0;
    armed = 1; seen = 0; armed_at = now();
    start(u);
    FILE *f = fopen(BASE "/opened.txt", "a");
    if (f) { fprintf(f, "%ld\t%s\n", (long)time(0), p); fclose(f); }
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
    int num = 0, go_home = 0; const char *job = 0; char m[160];
    if (sscanf(q, "GET /open/%d", &num) == 1) { if (num < 1) strcpy(body, "no"); }
    else if (!strncmp(q, "GET /home", 9)) go_home = 1;
    else if (!strncmp(q, "GET /update", 11)) job = "update.sh";
    else if (!strncmp(q, "GET /remove-koreader", 20)) job = "remove-koreader.sh";
    else if (!strncmp(q, "GET /status", 11)) {
        FILE *f = fopen(STATUS, "r"); body[0] = 0;
        if (f) { if (!fgets(body, 200, f)) body[0] = 0; fclose(f); }
    } else if (!strncmp(q, "GET /books", 10)) {
        FILE *o = fdopen(c, "w"); if (!o) { close(c); return; }
        fprintf(o, "HTTP/1.0 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\n\r\n");
        send_books(o); fclose(o); return;
    }
    else if (!strncmp(q, "GET /state", 10)) {
        char b[32]; char *a[] = { "lipc-get-prop", "com.lab126.powerd", "battLevel", 0 }; run(a, b, sizeof b);
        snprintf(body, sizeof body, "{\"battery\":%d,\"time\":%ld,\"koreader\":%d}", atoi(b), (long)time(0), access(ROOT "/koreader", F_OK) == 0);
    } else if (sscanf(q, "GET /note/%150[A-Za-z0-9_.-]", m) == 1) { char t[180]; snprintf(t, sizeof t, "page: %s", m); note(t); }
    else strcpy(body, "no");
    snprintf(r, sizeof r, "HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nContent-Length: %d\r\n\r\n%s", (int)strlen(body), body);
    if (write(c, r, strlen(r)) < 0) {}
    shutdown(c, SHUT_WR); close(c);
    if (num > 0 && !open_book(num)) note("book not found");
    if (go_home) start(HOME);
    if (job) { FILE *f = fopen(STATUS, "w"); if (f) { fputs("working", f); fclose(f); } script(job); }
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
        while (waitpid(-1, 0, WNOHANG) > 0) {}
        struct pollfd p = { s, POLLIN, 0 };
        int k = poll(&p, 1, armed ? (seen ? 1500 : 500) : -1);
        if (k > 0) { int c = accept(s, 0, 0); if (c >= 0) answer(c); }
        else if (armed) watch();
    }
}
