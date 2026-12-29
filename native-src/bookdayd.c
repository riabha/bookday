/* bookdayd: small helper for BookDay running directly on the Kindle.
   Answers the BookDay page on 127.0.0.1 only, opens books by number,
   brings BookDay back when a book closes, and draws the lock picture. */
#define _GNU_SOURCE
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
#include <errno.h>
#include <strings.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <sys/mman.h>
#include <sys/prctl.h>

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

/* Every part says now and then that it is alive. The guard restarts a part that stops or gets stuck. */
static double *beat; static int me; /* 0 the part that answers the page, 1 the lock part */
#define CAME beat[2] /* when BookDay was last brought back */
#define WOKE beat[3] /* when the Kindle last woke up */
static void alive(void) { if (beat) beat[me] = now(); }
static long zone_now(void);
static void note(const char *s) {
    FILE *f = fopen(BASE "/report.txt", "a"); long t = zone_now() % 86400;
    if (f) { fprintf(f, "%02ld:%02ld:%02ld %s\n", t / 3600, t / 60 % 60, t % 60, s); fclose(f); }
}

static double patience = 6; /* seconds before a command counts as stuck */
/* Runs a program without a shell. Returns its first line in out, if asked. */
static int run(char *const av[], char *out, int n) {
    int st = -1;
    int p[2]; if (out) out[0] = 0;
    if (pipe(p)) return -1;
    pid_t c = fork();
    if (c == 0) {
        int z = open("/dev/null", O_RDWR);
        dup2(z, 0); dup2(p[1], 1); dup2(z, 2);
        for (int i = 3; i < 64; i++) close(i);
        execvp(av[0], av); _exit(127);
    }
    close(p[1]);
    char b[256]; int k, got = 0, late = 0; double limit = now() + patience;
    while (c > 0) {
        struct pollfd w = { p[0], POLLIN, 0 }; double left = limit - now();
        k = left > 0 ? poll(&w, 1, (int)(left * 1000) + 1) : 0;
        if (k < 0 && errno == EINTR) continue;
        if (k <= 0) { late = 1; break; }
        if ((k = read(p[0], b, sizeof b)) <= 0) break;
        for (int i = 0; i < k; i++) if (out && got < n - 1) out[got++] = b[i];
    }
    close(p[0]);
    if (out) { out[got] = 0; out[strcspn(out, "\r\n")] = 0; }
    if (c > 0) {
        while (!late && (k = waitpid(c, &st, WNOHANG)) == 0) { if (now() > limit) late = 1; else usleep(2000); }
        if (late) { char m[160]; kill(c, SIGKILL); waitpid(c, &st, 0); snprintf(m, sizeof m, "stopped a stuck command: %s %s %s", av[0], av[1] ? av[1] : "", av[1] && av[2] ? av[2] : ""); 
            char seen_it[80]; snprintf(seen_it, sizeof seen_it, "/tmp/bookday-stuck-%.40s", av[0] && av[1] && av[2] ? av[2] : av[0]); /* say it once, not each time */
            for (char *z = seen_it + 5; *z; z++) if (*z == '/') *z = '_';
            if (access(seen_it, F_OK)) { FILE *f = fopen(seen_it, "w"); if (f) fclose(f); note(m); }
            return -1; }
    }
    return WIFEXITED(st) ? WEXITSTATUS(st) : -1;
}

static void start(const char *uri) { char *a[] = { "lipc-set-prop", "com.lab126.appmgrd", "start", (char *)uri, 0 }; run(a, 0, 0); }
static void active(char *o, int n) { char *a[] = { "lipc-get-prop", "com.lab126.appmgrd", "activeApp", 0 }; run(a, o, n); }

#include "fullscreen.h"

/* Is BookDay's page still in memory? The Kindle may close it to save room. */
static int page_alive(void) {
    DIR *d = opendir("/proc"); struct dirent *e; int yes = 0;
    while (d && !yes && (e = readdir(d))) {
        char n[300], b[200]; int f, k;
        if (e->d_name[0] < '1' || e->d_name[0] > '9') continue;
        snprintf(n, sizeof n, "/proc/%s/cmdline", e->d_name);
        if ((f = open(n, O_RDONLY)) < 0) continue;
        k = read(f, b, sizeof b - 1); close(f); if (k <= 0) continue;
        for (int i = 0; i < k; i++) if (!b[i]) b[i] = ' ';
        b[k] = 0; yes = strstr(b, "mesquite") && strstr(b, "com.bookday.app");
    }
    if (d) closedir(d);
    return yes;
}
static long free_mb(void) {
    char l[120]; long k, sum = 0; FILE *f = fopen("/proc/meminfo", "r");
    while (f && fgets(l, sizeof l, f)) if (sscanf(l, "MemFree: %ld", &k) == 1 || sscanf(l, "Buffers: %ld", &k) == 1 || sscanf(l, "Cached: %ld", &k) == 1) sum += k;
    if (f) fclose(f);
    return sum / 1024;
}
/* The one place that brings BookDay back by itself. Asking the Kindle twice in a row makes it show
   "The selected application could not be started", so a second request soon after is left out. */
static void come_back(const char *why) {
    char m[300];
    if (CAME > 0 && now() - CAME < 25) { snprintf(m, sizeof m, "%s, BookDay is already on its way", why); note(m); return; }
    CAME = now(); snprintf(m, sizeof m, "%s, opening BookDay (page %s, %ld MB free)", why, page_alive() ? "in memory" : "was closed", free_mb()); note(m);
    start(APP);
}

/* Starts one of BookDay's own scripts and does not wait for it. */
static void script(const char *name) {
    char line[300]; /* run a copy, because an update replaces the script itself */
    snprintf(line, sizeof line, "cp " BASE "/%s /tmp/bookday-job.sh && exec sh /tmp/bookday-job.sh", name);
    if (fork() == 0) {
        setsid();
        int z = open("/dev/null", O_RDWR); dup2(z, 0); dup2(z, 1); dup2(z, 2);
        for (int i = 3; i < 64; i++) close(i);
        execlp("sh", "sh", "-c", line, (char *)0); _exit(127);
    }
}

static long zone_now(void) {
    long zone = 0; FILE *f = fopen(BASE "/zone.txt", "r");
    if (f) { if (fscanf(f, "%ld", &zone) != 1) zone = 0; fclose(f); }
    return time(0) + zone;
}

/* The picture for the lock screen. The page draws lock-d<day number>.png for today and the next days.
   Without today's: a ready-made calendar if Calendar is chosen, then the newest one, then the general one. */
static const char *lock_file(void) {
    static char name[300]; long t = zone_now(), day = t / 86400, best = 0; char style[24] = "calendar";
    if (access(BASE "/lock-off", F_OK) == 0) return "/nonexistent";
    snprintf(name, sizeof name, BASE "/lock-d%ld.png", day);
    if (access(name, R_OK) == 0) return name;
    FILE *f = fopen(BASE "/lock-style.txt", "r"); if (f) { if (!fgets(style, sizeof style, f)) style[0] = 0; fclose(f); }
    if (!strncmp(style, "calendar", 8)) {
        struct tm g; time_t q = t; gmtime_r(&q, &g);
        snprintf(name, sizeof name, BASE "/lock/%04d%02d%02d.png", g.tm_year + 1900, g.tm_mon + 1, g.tm_mday);
        if (access(name, R_OK) == 0) return name;
    }
    DIR *d = opendir(BASE); struct dirent *e; long n;
    while (d && (e = readdir(d))) if (sscanf(e->d_name, "lock-d%ld.png", &n) == 1 && !strstr(e->d_name, ".new") && n > best) best = n;
    if (d) closedir(d);
    if (best) snprintf(name, sizeof name, BASE "/lock-d%ld.png", best); else snprintf(name, sizeof name, BASE "/lock.png");
    return name;
}

/* Removes drawn pictures: all of them, or only those of days gone by. */
static void lock_clear(long before) {
    DIR *d = opendir(BASE); struct dirent *e; long n; char p[300];
    while (d && (e = readdir(d))) if (sscanf(e->d_name, "lock-d%ld.png", &n) == 1 && n < before) { snprintf(p, sizeof p, BASE "/lock-d%ld.png", n); unlink(p); }
    if (d) closedir(d);
    unlink(BASE "/lock-day.png"); unlink(BASE "/lock-any.png");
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
        fprintf(o, "\",\"cover\":\"%s\",\"opened\":%ld,\"added\":%ld}", bk[i].cover, bk[i].opened, bk[i].time);
    }
    fprintf(o, "]");
}

static volatile int *locked; /* shared by the two processes */

/* Amazon's own lock screen parts. They are switched off while BookDay's is on, so they cannot
   paint over it, and switched on again when the person chooses Amazon's own. A restart of the
   Kindle also brings them back. */
static void amazon_lock(int on) {
    static const char *part[] = { "screensaver", "ad_screensaver" };
    char have[600]; char *g[] = { "lipc-get-prop", "com.lab126.blanket", "load", 0 };
    run(g, have, sizeof have);
    for (int i = 0; i < 2; i++) {
        int loaded = 0; size_t n = strlen(part[i]);
        for (char *p = have; (p = strstr(p, part[i])); p += n) if ((p == have || p[-1] == ' ' || p[-1] == '[') && (!p[n] || p[n] == ' ' || p[n] == ']')) loaded = 1;
        if (i == 1 && on) continue; /* offers are not brought back */
        if (loaded == on) continue;
        char *a[] = { "lipc-set-prop", "com.lab126.blanket", on ? "load" : "unload", (char *)part[i], 0 };
        int k = run(a, 0, 0); char m[160];
        snprintf(m, sizeof m, "Amazon lock part %s %s%s", part[i], on ? "on" : "off", k ? ", refused" : ""); note(m);
    }
}

/* ---- Pictures ----
   The Kindle's own drawing tool takes only plain grey PNG files of exactly the screen's size. It reads
   a colour picture as if it were grey, which stretches it to four times the width. So every picture
   is turned into a plain grey one first. */
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_PNM
#define STBI_NO_HDR
#define STBI_NO_LINEAR
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-function"
#pragma GCC diagnostic ignored "-Wsign-compare"
#include "stb_image.h"
#pragma GCC diagnostic pop
#define SW 1072
#define SH 1448

static uint32_t crc_of(uint32_t c, const unsigned char *p, size_t n) { while (n--) { c ^= *p++; for (int k = 0; k < 8; k++) c = c & 1 ? 0xedb88320u ^ c >> 1 : c >> 1; } return c; }
static void be32(unsigned char *p, uint32_t v) { p[0] = v >> 24; p[1] = v >> 16; p[2] = v >> 8; p[3] = v; }
static void chunk(FILE *f, const char *type, const unsigned char *d, size_t n) {
    unsigned char h[8], e[4]; be32(h, n); memcpy(h + 4, type, 4);
    be32(e, ~crc_of(crc_of(~0u, h + 4, 4), d, n)); fwrite(h, 1, 8, f); fwrite(d, 1, n, f); fwrite(e, 1, 4, f);
}
/* Writes 8-bit grey dots as a PNG, without packing them. */
static int write_png(const char *name, const unsigned char *g) {
    size_t raw = (size_t)SH * (SW + 1), room = raw + raw / 65535 * 5 + 16, n = 0; uint32_t a = 1, b = 0;
    unsigned char *line = malloc(raw), *z = malloc(room), h[13]; FILE *f = line && z ? fopen(name, "wb") : 0;
    if (!f) { free(line); free(z); return 0; }
    for (int y = 0; y < SH; y++) { line[y * (SW + 1)] = 0; memcpy(line + y * (SW + 1) + 1, g + y * SW, SW); }
    z[n++] = 0x78; z[n++] = 1;
    for (size_t i = 0; i < raw; i += 65535) { unsigned k = raw - i < 65535 ? raw - i : 65535; z[n++] = i + k >= raw; z[n++] = k; z[n++] = k >> 8; z[n++] = ~k; z[n++] = ~k >> 8; memcpy(z + n, line + i, k); n += k; }
    for (size_t i = 0; i < raw; i++) { a = (a + line[i]) % 65521; b = (b + a) % 65521; }
    be32(z + n, b << 16 | a); n += 4;
    be32(h, SW); be32(h + 4, SH); h[8] = 8; h[9] = h[10] = h[11] = h[12] = 0;
    fwrite("\x89PNG\r\n\x1a\n", 1, 8, f); chunk(f, "IHDR", h, 13); chunk(f, "IDAT", z, n); chunk(f, "IEND", h, 0);
    int ok = !ferror(f); ok = !fclose(f) && ok; free(line); free(z); return ok;
}
/* Any picture in, one of the screen's size in plain grey out. */
static int plain_grey(const char *in, const char *out) {
    int w, h, c, ok = 0; unsigned char *p = stbi_load(in, &w, &h, &c, 4), *g = p ? malloc(SW * SH) : 0;
    if (g) {
        for (int y = 0; y < SH; y++) {
            int y0 = (long long)y * h / SH, y1 = (long long)(y + 1) * h / SH; if (y1 <= y0) y1 = y0 + 1;
            for (int x = 0; x < SW; x++) {
                int x0 = (long long)x * w / SW, x1 = (long long)(x + 1) * w / SW, sum = 0, n = 0; if (x1 <= x0) x1 = x0 + 1;
                for (int j = y0; j < y1 && j < h; j++) for (int i = x0; i < x1 && i < w; i++) { unsigned char *q = p + ((long)j * w + i) * 4; int v = (q[0] * 77 + q[1] * 150 + q[2] * 29) >> 8; sum += (v * q[3] + 255 * (255 - q[3])) / 255; n++; }
                g[y * SW + x] = n ? sum / n : 255;
            }
        }
        ok = write_png(out, g);
    }
    static char last[340]; char m[400]; snprintf(m, sizeof m, "%s was %dx%d, %d colours, %s", strrchr(in, '/') + 1, p ? w : 0, p ? h : 0, p ? c : 0, ok ? "now plain grey" : "could not be read");
    if (strcmp(m, last)) { note(m); snprintf(last, sizeof last, "%.330s", m); }
    free(g); if (p) stbi_image_free(p); return ok;
}

#ifndef GREY
#define GREY "/tmp/bookday-lock.png"
#endif
/* Makes the grey copy once for each picture, before it is needed, so locking is quick. */
static const char *ready(const char *from) {
    static char was[340]; char is[340]; struct stat f;
    if (stat(from, &f)) return from;
    snprintf(is, sizeof is, "%.280s %ld %ld", from, (long)f.st_mtime, (long)f.st_size);
    if (!strcmp(is, was) && access(GREY, R_OK) == 0) return GREY;
    was[0] = 0; if (!plain_grey(from, GREY)) return from;
    strcpy(was, is); return GREY;
}
static int draw_lock(const char *from, int flash) {
    const char *pic = ready(from);
    static const char *tool[] = { "/var/local/bookday/fbink", BASE "/fbink", ROOT "/libkh/bin/fbink" };
    char arg[320];
    for (int fit = 1; fit >= 0; fit--) for (int i = 0; i < 3; i++) if (access(tool[i], X_OK) == 0) {
        snprintf(arg, sizeof arg, "file=%s%s", pic, fit ? ",w=-1,h=-1" : ""); /* -1: as wide and as high as the screen */
        char *a[] = { (char *)tool[i], "-q", "-g", arg, flash ? "-f" : 0, 0 };
        int k = run(a, 0, 0); if (k == 0) return i + 1 + (fit ? 0 : 10);
        static int told; if (told++ < 2) { char m[120]; snprintf(m, sizeof m, "fbink %d ended with %d", i + 1, k); note(m); }
    }
    char *b[] = { "/usr/sbin/eips", flash ? "-f" : "-g", flash ? "-g" : (char *)pic, flash ? (char *)pic : 0, 0 };
    return run(b, 0, 0) == 0 ? 9 : 0;
}

static char drawn[300]; static double again;
static double home_at; /* when to go to BookDay after waking somewhere else */
static void asleep(const char *why) {
    char m[400]; const char *pic = lock_file();
    if (*locked) return;
    *locked = 1; home_at = 0;
    if (access(pic, R_OK)) { note("locked, Amazon's own picture"); return; }
    usleep(100000); shield_up(SW, SH, 0xffffff); usleep(500000); snprintf(drawn, sizeof drawn, "%s", pic);
    int k = draw_lock(pic, 1);
    snprintf(m, sizeof m, "locked (%s), %s %s by %d, cover %s", why, strrchr(pic, '/') + 1, k ? "drawn" : "NOT drawn", k, shield ? "up" : "missing"); note(m);
    again = k ? now() + 2.5 : 0; /* once more, in case something painted late */
}
/* Just before the deep sleep: ask to be woken shortly after midnight, so the date stays right. */
static void plan_midnight(void) {
    char t[24]; long left = 86400 - zone_now() % 86400 + 90;
    if (access(BASE "/no-midnight", F_OK) == 0) return;
    snprintf(t, sizeof t, "%ld", left); char *a[] = { "lipc-set-prop", "-i", "com.lab126.powerd", "rtcWakeup", t, 0 };
    if (run(a, 0, 0)) note("no midnight wake");
}
static void new_day(void) {
    const char *pic = lock_file();
    if (!*locked || !strcmp(pic, drawn) || access(pic, R_OK)) return;
    snprintf(drawn, sizeof drawn, "%s", pic); note(draw_lock(pic, 1) ? "new day drawn" : "new day NOT drawn");
}
static void awake(void) {
    char a[128];
    if (!*locked) return;
    *locked = 0; WOKE = now(); active(a, sizeof a);
    /* An open book stays open. From anywhere else the Kindle wakes in BookDay. */
    if (access(BASE "/no-wake-home", F_OK) && a[0] && !strstr(a, "reader")) {
        if (strstr(a, "bookday")) {
            locked[1]++; /* the page sees this and turns to Home; the cover stays until it has */
            for (int i = 0; i < 32 && locked[2] != locked[1]; i++) usleep(50000);
        } else home_at = now() + 4; /* not at once: just after waking the Kindle is too busy to open an app */
    }
    char m[240]; again = 0; shield_down(); snprintf(m, sizeof m, "unlocked, Kindle shows %s", a); note(m);
}
static void go_home_now(void) {
    char a[128], b[128], m[200]; home_at = 0;
    if (*locked) return;
    active(a, sizeof a); usleep(700000); active(b, sizeof b);
    if (*locked || !b[0] || strcmp(a, b) || strstr(b, "reader") || strstr(b, "bookday")) return;
    locked[1]++; snprintf(m, sizeof m, "woke in %s", b); come_back(m);
}
/* Seconds until the lock part has something to do. */
static double until(void) { double w = 30; if (again && again - now() < w) w = again - now(); if (home_at && home_at - now() < w) w = home_at - now(); return w; }
static void due(void) {
    if (again && now() >= again) { again = 0; if (*locked) draw_lock(drawn, 0); }
    if (home_at && now() >= home_at) go_home_now();
}

/* Waits for the Kindle to lock and unlock. */
static void lock_loop(void) {
    static const char *how[] = { "lipc-wait-event -m -s 0", "lipc-wait-event -m" };
    int quick = 0;
    for (int turn = 0;; turn++) {
        char cmd[200], l[256]; int any = 0; double t = now(); alive();
        amazon_lock(access(BASE "/lock-off", F_OK) == 0);
        if (quick < 4) {
            snprintf(cmd, sizeof cmd, "%s com.lab126.powerd goingToScreenSaver,outOfScreenSaver,readyToSuspend,wakeupFromSuspend 2>&1", how[turn % 2]);
            FILE *f = popen(cmd, "r"); char b[512]; int have = 0, fd = f ? fileno(f) : -1;
            while (f) {
                alive();
                char *e = memchr(b, '\n', have);
                if (!e && have < (int)sizeof b - 1) {
                    struct pollfd p = { fd, POLLIN, 0 }; double w = until();
                    int k = poll(&p, 1, w > 0 ? (int)(w * 1000) + 1 : 0);
                    if (k > 0) { int g = read(fd, b + have, sizeof b - 1 - have); if (g <= 0) break; have += g; continue; }
                    if ((again && now() >= again) || (home_at && now() >= home_at)) due();
                    else if (!*locked && access(lock_file(), R_OK) == 0) ready(lock_file());
                    continue;
                }
                int n = e ? (int)(e - b) + 1 : have; int m = n < (int)sizeof l ? n : (int)sizeof l - 1;
                memcpy(l, b, m); l[m] = 0; memmove(b, b + n, have - n); have -= n;
                any = 1;
                if (strstr(l, "outOf")) awake();
                else if (strstr(l, "goingTo")) { if (*locked) { *locked = 0; shield_down(); note("the last unlock was missed"); } asleep("signal"); }
                else if (strstr(l, "readyTo")) { asleep("suspend signal"); plan_midnight(); }
                else if (strstr(l, "wakeupFrom")) { sleep(1); new_day(); }
                else { l[strcspn(l, "\r\n")] = 0; note(l); }
            }
            int st = f ? pclose(f) : -1;
            if (now() - t < 20) { quick++; snprintf(l, sizeof l, "lock signal ended early (%d)%s", st, any ? "" : ", nothing heard"); note(l); }
            else quick = 0;
            sleep(2);
        } else { /* the signals do not work here, so ask every few seconds */
            char w[64], *g[] = { "lipc-get-prop", "com.lab126.powerd", "state", 0 };
            run(g, w, sizeof w);
            if (strcasestr(w, "screensaver") || strcasestr(w, "suspend")) asleep(w); else awake();
            sleep(2); due();
        }
    }
}

static int armed; static double armed_at; static int seen;
static char reading[1024]; static double read_for, last_look;

/* Adds the time just read to reading.txt: when, seconds, file. */
static void save_reading(void) {
    if (access(BASE "/no-count", F_OK) == 0) read_for = 0;
    if (read_for >= 20 && reading[0]) {
        FILE *f = fopen(BASE "/reading.txt", "a");
        if (f) { fprintf(f, "%ld\t%d\t%s\n", (long)time(0), (int)read_for, strrchr(reading, '/') + 1); fclose(f); read_for = 0; }
    }
}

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
    save_reading(); read_for = 0; snprintf(reading, sizeof reading, "%s", p);
    armed = 1; seen = 0; armed_at = now();
    start(u);
    FILE *f = fopen(BASE "/opened.txt", "a");
    if (f) { fprintf(f, "%ld\t%s\n", (long)time(0), p); fclose(f); }
    return 1;
}

static void watch(void) {
    char a[128], m[256];
    double t = now();
    if (seen) { if (*locked) save_reading(); else if (t - last_look < 30) read_for += t - last_look; }
    last_look = t;
    if (read_for >= 300) save_reading(); /* so a flat battery loses little */
    active(a, sizeof a);
    if (strstr(a, "reader")) {
        if (!seen) { seen = 1; snprintf(m, sizeof m, "book open after %.1f s", now() - armed_at); note(m); }
    } else if (seen) {
        /* While the Kindle sleeps or has just woken, its answer can be wrong for a moment. */
        if (*locked || !a[0]) return;
        if (WOKE > 0 && now() - WOKE < 12) { char b[128]; sleep(2); active(b, sizeof b); if (*locked || !b[0] || strstr(b, "reader")) return; snprintf(a, sizeof a, "%s", b); }
        armed = 0; save_reading();
        snprintf(m, sizeof m, "book closed, Kindle showed %s", a);
        if (!strstr(a, "bookday") && access(BASE "/no-return", F_OK)) come_back(m); else note(m);
    } else if (now() - armed_at > 40) { armed = 0; snprintf(m, sizeof m, "book did not open, showing %s", a); note(m); }
}

static void send_file(FILE *o, const char *name, long most) {
    FILE *f = fopen(name, "r"); char b[4096]; size_t k; if (!f) return;
    fseek(f, 0, SEEK_END); long z = ftell(f); fseek(f, z > most ? z - most : 0, SEEK_SET);
    while ((k = fread(b, 1, sizeof b, f)) > 0) fwrite(b, 1, k, o);
    fclose(f);
}

/* Writes beside the old file and then swaps, so a half-written file is never used. */
static int put_file(const char *name, const void *data, size_t n) {
    char t[220]; snprintf(t, sizeof t, "%s.new", name);
    FILE *f = fopen(t, "wb"); if (!f) return 0;
    int ok = fwrite(data, 1, n, f) == n; ok = !fclose(f) && ok;
    if (ok) ok = !rename(t, name);
    if (!ok) unlink(t);
    return ok;
}

static size_t unbase64(char *s) {
    unsigned v = 0; int bits = 0; size_t n = 0;
    for (unsigned char *c = (unsigned char *)s; *c && *c != '='; c++) {
        int d = *c >= 'A' && *c <= 'Z' ? *c - 'A' : *c >= 'a' && *c <= 'z' ? *c - 'a' + 26 : *c >= '0' && *c <= '9' ? *c - '0' + 52 : *c == '+' ? 62 : *c == '/' ? 63 : -1;
        if (d < 0) continue;
        v = v << 6 | d; bits += 6;
        if (bits >= 8) { bits -= 8; s[n++] = v >> bits & 255; }
    }
    return n;
}

/* Gets something from the internet for the page. If the page asks by itself while Wi-Fi is still
   coming back, the Kindle opens its list of Wi-Fi networks. Only BookDay's own addresses are allowed. */
static int fetch(const char *url, char *to, int room) {
    static const char *mine[] = { "https://api.open-meteo.com/", "https://geocoding-api.open-meteo.com/", "https://raw.githubusercontent.com/riabha/bookday/" };
    char w[40], *g[] = { "lipc-get-prop", "com.lab126.wifid", "cmState", 0 }; int ok = 0;
    for (int i = 0; i < 3; i++) if (!strncmp(url, mine[i], strlen(mine[i]))) ok = 1;
    for (const char *c = url; *c; c++) if (*c <= ' ' || *c > '~') ok = 0;
    if (!ok) return 0;
    patience = 3; run(g, w, sizeof w);
    if (strcmp(w, "CONNECTED")) return -1;
    snprintf(to, room, "/tmp/bookday-net-%d", (int)getpid());
    char *a[] = { "curl", "-fsSL", "--connect-timeout", "8", "--max-time", "20", "-o", to, (char *)url, 0 };
    patience = 22; int k = run(a, 0, 0);
    if (k) { char m[80]; unlink(to); snprintf(m, sizeof m, "internet request ended with %d", k); note(m); return 0; }
    return 1;
}

/* What the page sends to be kept: its settings, or a finished lock picture. */
static int keep(const char *q, char *data, long n) {
    if (!strncmp(q, "POST /save ", 11)) return n > 1 && n < 65536 && data[0] == '{' && put_file(BASE "/settings.json", data, n);
    if (!strncmp(q, "POST /zone ", 11)) { long z = atol(data); char t[32]; if (labs(z) > 60000) return 0; return put_file(BASE "/zone.txt", t, sprintf(t, "%ld\n", z)); }
    if (!strncmp(q, "POST /lock/", 11)) {
        long day; char name[200];
        if (!strncmp(q + 11, "off ", 4)) { int ok = put_file(BASE "/lock-off", "off\n", 4); amazon_lock(1); return ok; }
        if (!strncmp(q + 11, "style ", 6)) { unlink(BASE "/lock-off"); amazon_lock(0); lock_clear(0x7fffffff); return n < 20 && put_file(BASE "/lock-style.txt", data, n); }
        if (sscanf(q + 11, "png/%ld ", &day) == 1 && day > 0) {
            size_t k = unbase64(data); snprintf(name, sizeof name, BASE "/lock-d%ld.png", day);
            lock_clear(zone_now() / 86400);
            if (k > 100) { unsigned char *u = (unsigned char *)data; char t[90]; snprintf(t, sizeof t, "picture is %d by %d", u[18] << 8 | u[19], u[22] << 8 | u[23]); note(t); }
            return k > 100 && !memcmp(data, "\x89PNG\r\n\x1a\n", 8) && put_file(name, data, k);
        }
        if (sscanf(q + 11, "grey/%ld ", &day) == 1 && day > 0) { /* plain grey dots, 1072 by 1448 */
            const char *top = "P5\n1072 1448\n255\n"; size_t k = unbase64(data), t = strlen(top); snprintf(name, sizeof name, BASE "/lock-d%ld.png", day);
            if (k != 1072 * 1448) return 0;
            memmove(data + t, data, k); memcpy(data, top, t); /* base64 is a third longer, so there is room */
            return put_file(name, data, k + t);
        }
        return 0;
    }
    return 0;
}

/* Keeps the Kindle on for the dashboard. The page asks again every minute. If it stops asking, this ends by itself. */
/* Dashboards and the timer stay on by telling the Kindle now and then that somebody touched it.
   "preventScreenSaver" is never used: with it the Kindle ignores its own power button. */
static double awake_until, touched;
static void keep_awake(int on) {
    awake_until = on ? now() + 200 : 0;
    if (!on || *locked || now() - touched < 100) return;
    char *a[] = { "lipc-set-prop", "-i", "com.lab126.powerd", "touchScreenSaverTimeout", "1", 0 };
    touched = now(); run(a, 0, 0);
}

static void answer(int c) {
    static char q[8192]; char body[512] = "ok", r[900], m[160]; char got_file[64] = ""; int n = 0, k, num = 0, go_home = 0; const char *job = 0, *file = 0, *h;
    struct timeval tv = { 3, 0 }; setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv); setsockopt(c, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof tv);
    q[0] = 0; char *end = 0;
    while (n < (int)sizeof q - 1 && !end && (k = read(c, q + n, sizeof q - 1 - n)) > 0) { n += k; q[n] = 0; end = strstr(q, "\r\n\r\n"); }
    if (!end) { close(c); return; }
    end += 4;
    /* Only BookDay's own page may ask. A web site in the browser would send its address here. */
    h = strcasestr(q, "\r\nOrigin:");
    if (h && h < end) { h += 9; while (*h == ' ') h++; if (strncmp(h, "null", 4) && strncmp(h, "file:", 5)) { close(c); return; } }
    /* Questions for the Kindle itself can be slow. Each gets a process of its own, so books and pages never wait for them. */
    static const char *slow[] = { "state", "light/", "wifi/", "sync", "sleep?", "clean", "app/", "trylock", "grab/" }; int apart = 0;
    for (unsigned i = 0; i < sizeof slow / sizeof *slow; i++) if (!strncmp(q, "GET /", 5) && !strncmp(q + 5, slow[i], strlen(slow[i]))) apart = 1;
    if (!strncmp(q, "POST /fetch ", 12)) apart = 1;
    if (apart) {
        pid_t kid = fork();
        if (kid > 0) { close(c); return; }
        if (kid == 0) { alarm(60); patience = !strncmp(q, "GET /state", 10) ? 2 : 6; }
        else apart = 0;
    }
    if (!strncmp(q, "POST ", 5)) {
        h = strcasestr(q, "\r\nContent-Length:");
        long want = h && h < end ? atol(h + 17) : 0, got = q + n - end; char *d = want > 0 && want <= 6000000 ? malloc(want + 1) : 0;
        int ok = 0;
        if (d) {
            if (got > want) got = want;
            memcpy(d, end, got);
            while (got < want && (k = read(c, d + got, want - got)) > 0) got += k;
            d[got] = 0;
            if (!strncmp(q, "POST /fetch ", 12)) { ok = got == want && apart ? fetch(d, got_file, sizeof got_file) : 0; if (ok > 0) file = got_file; }
            else ok = got == want && keep(q, d, got);
            free(d);
        }
        strcpy(body, ok < 0 ? "offline" : ok ? "ok" : "no");
    } else if (sscanf(q, "GET /open/%d", &num) == 1) { if (num < 1) strcpy(body, "no"); }
    else if (!strncmp(q, "GET /home", 9)) go_home = 1;
    else if (!strncmp(q, "GET /update", 11)) job = "update.sh";
    else if (!strncmp(q, "GET /status", 11)) {
        FILE *f = fopen(STATUS, "r"); body[0] = 0;
        if (f) { if (!fgets(body, 200, f)) body[0] = 0; fclose(f); }
    } else if (!strncmp(q, "GET /light/", 11) && q[11] >= '0' && q[11] <= '9') {
        int v = atoi(q + 11); char t[12]; snprintf(t, sizeof t, "%d", v > 24 ? 24 : v);
        char *a[] = { "lipc-set-prop", "-i", "com.lab126.powerd", "flIntensity", t, 0 }; run(a, 0, 0);
    } else if (!strncmp(q, "GET /wifi/", 10) && (q[10] == '0' || q[10] == '1')) {
        char t[2] = { q[10], 0 }, *a[] = { "lipc-set-prop", "-i", "com.lab126.cmd", "wirelessEnable", t, 0 }; run(a, 0, 0);
    } else if (!strncmp(q, "GET /sync", 9)) { /* the same as Sync in Amazon's own menu */
        char *a[] = { "lipc-set-prop", "-i", "com.lab126.todo", "scheduleToDo", "1", 0 }, *b[] = { "lipc-set-prop", "com.lab126.quickactions", "syncAndCheck", "1", 0 };
        int x = run(a, 0, 0), y = x ? run(b, 0, 0) : 0; char t[80]; snprintf(t, sizeof t, "sync: direct %d, menu %d", x, y); note(t); if (y) strcpy(body, "no");
        else if (fork() == 0) { alarm(0); /* note what the Kindle shows in the next half minute */
            char was[128], is[128], n[300]; close(c); active(was, sizeof was);
            for (int i = 0; i < 15; i++) { sleep(2); active(is, sizeof is); if (strcmp(is, was)) { snprintf(n, sizeof n, "after sync: %s became %s", was, is); note(n); strcpy(was, is); } }
            _exit(0);
        }
    } else if (!strncmp(q, "GET /sleep?", 11)) {
        char *a[] = { "lipc-set-prop", "-i", "com.lab126.powerd", "powerButton", "1", 0 }; run(a, 0, 0);
    } else if (!strncmp(q, "GET /clean", 10) && *locked) { strcpy(body, "no"); /* never wipe the lock picture */
    } else if (!strncmp(q, "GET /clean", 10)) {
        char *a[] = { "/var/local/bookday/fbink", "-q", "-f", "-s", 0 };
        if (run(a, 0, 0)) { shield_up(SW, SH, 0); usleep(450000); shield_down(); } /* one black blink removes the shadows */
    } else if (sscanf(q, "GET /app/%20[a-z]", m) == 1) {
        static const char *app[][2] = { { "settings", "app://com.lab126.booklet.settings" }, { "store", "app://com.lab126.store" }, { "browser", "app://com.lab126.browser" } };
        strcpy(body, "no");
        for (int i = 0; i < 3; i++) if (!strcmp(m, app[i][0])) { start(app[i][1]); strcpy(body, "ok"); }
    } else if (!strncmp(q, "GET /return/", 12)) { if (q[12] == '0') put_file(BASE "/no-return", "1\n", 2); else unlink(BASE "/no-return"); }
    else if (!strncmp(q, "GET /restart-kindle", 19)) { char *a[] = { "reboot", 0 }; note("restarting the Kindle"); run(a, 0, 0); }
    else if (sscanf(q, "GET /grab/%d", &k) == 1 && k > 0) {
        char name[200]; snprintf(name, sizeof name, BASE "/lock-d%d.png", k);
        if (!grab_screen(name, 1072, 1448)) strcpy(body, "no");
    } else if (!strncmp(q, "GET /midnight/", 14)) { if (q[14] == '0') put_file(BASE "/no-midnight", "1\n", 2); else unlink(BASE "/no-midnight"); }
    else if (!strncmp(q, "GET /forget/reading", 19)) unlink(BASE "/reading.txt");
    else if (!strncmp(q, "GET /forget/opened", 18)) unlink(BASE "/opened.txt");
    else if (!strncmp(q, "GET /count/", 11)) { if (q[11] == '0') put_file(BASE "/no-count", "1\n", 2); else unlink(BASE "/no-count"); }
    else if (!strncmp(q, "GET /awake/", 11)) keep_awake(q[11] == '1');
    else if (!strncmp(q, "GET /trylock", 12)) { const char *pic = lock_file(); if (access(pic, R_OK)) strcpy(body, "no"); else { int k = draw_lock(pic, 1); char t[80]; snprintf(t, sizeof t, "try picture by %d", k); note(t); if (!k) strcpy(body, "no"); } }
    else if (!strncmp(q, "GET /full/", 10)) { if (q[10] == '0') put_file(FULL_OFF, "off\n", 4); else unlink(FULL_OFF); }
    else if (!strncmp(q, "GET /wakehome/", 14)) { if (q[14] == '0') put_file(BASE "/no-wake-home", "1\n", 2); else unlink(BASE "/no-wake-home"); }
    else if (sscanf(q, "GET /turned/%d", &k) == 1) locked[2] = k;
    else if (!strncmp(q, "GET /naps", 9)) snprintf(body, sizeof body, "%d", locked[1]);
    else if (!strncmp(q, "GET /state", 10)) {
        char b[32], l[32], w[40], *f[] = { "lipc-get-prop", "com.lab126.wifid", "cmState", 0 }, on[16], *g[] = { "lipc-get-prop", "com.lab126.cmd", "wirelessEnable", 0 }; char *a[] = { "lipc-get-prop", "com.lab126.powerd", "battLevel", 0 }, *e[] = { "lipc-get-prop", "com.lab126.powerd", "flIntensity", 0 };
        run(a, b, sizeof b); run(e, l, sizeof l); run(f, w, sizeof w); run(g, on, sizeof on);
        char fw[80] = "", *z; FILE *vf = fopen("/etc/prettyversion.txt", "r"); if (vf) { if (!fgets(fw, sizeof fw, vf)) fw[0] = 0; fclose(vf); } for (z = fw; *z; z++) if (*z == '"' || *z == '\\' || *z < 32) *z = ' ';
        struct statvfs v; long fr = 0, al = 0; if (!statvfs(ROOT, &v)) { fr = (long)((double)v.f_bavail * v.f_frsize / 1048576); al = (long)((double)v.f_blocks * v.f_frsize / 1048576); }
        snprintf(body, sizeof body, "{\"battery\":%d,\"time\":%ld,\"light\":%d,\"wifi\":%d,\"free\":%ld,\"all\":%ld,\"firmware\":\"%s\"}", b[0] ? atoi(b) : -1, (long)time(0), l[0] ? atoi(l) : -1, !strcmp(w, "CONNECTED") ? 2 : atoi(on) > 0, fr, al, fw);
    } else if (sscanf(q, "GET /note/%150[A-Za-z0-9_.-]", m) == 1) { char t[180]; snprintf(t, sizeof t, "page: %s", m); note(t); }
    else if (!strncmp(q, "GET /books", 10)) file = "";
    else if (!strncmp(q, "GET /settings", 13)) file = BASE "/settings.json";
    else if (!strncmp(q, "GET /reading", 12)) file = BASE "/reading.txt";
    else if (!strncmp(q, "GET /clippings", 14)) file = ROOT "/documents/My Clippings.txt";
    else if (!strncmp(q, "GET /report", 11)) file = BASE "/report.txt";
    else strcpy(body, "no");
    if (file) {
        FILE *o = fdopen(c, "w"); if (!o) { close(c); return; }
        fprintf(o, "HTTP/1.0 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\n\r\n");
        if (file[0]) send_file(o, file, 400000); else send_books(o);
        fclose(o); if (got_file[0]) unlink(got_file);
        if (apart) _exit(0);
        return;
    }
    snprintf(r, sizeof r, "HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nContent-Length: %d\r\n\r\n%s", (int)strlen(body), body);
    if (write(c, r, strlen(r)) < 0) {}
    shutdown(c, SHUT_WR); close(c);
    if (apart) _exit(0);
    if (num > 0 && !open_book(num)) note("book not found");
    if (go_home) start(HOME);
    if (job) { FILE *f = fopen(STATUS, "w"); if (f) { fputs("working", f); fclose(f); } script(job); }
}

static void serve(int s) {
    { char *a[] = { "lipc-set-prop", "-i", "com.lab126.powerd", "preventScreenSaver", "0", 0 }; run(a, 0, 0); } /* an older BookDay may have left it on */
    double looked = 0; /* the page asks every second, so looking at the book has a clock of its own */
    for (;;) {
        alive(); while (waitpid(-1, 0, WNOHANG) > 0) {}
        double left = armed ? looked + (seen ? 2 : 0.5) - now() : 30;
        struct pollfd p = { s, POLLIN, 0 };
        int k = poll(&p, 1, left > 0 ? (int)(left * 1000) + 1 : 0);
        if (awake_until > 0 && now() > awake_until) awake_until = 0;
        if (k > 0) { int c = accept(s, 0, 0); if (c >= 0) answer(c); }
        if (armed && now() - looked >= (seen ? 2 : 0.5)) { watch(); looked = now(); }
    }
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
    locked = mmap(0, 3 * sizeof(int), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (locked == MAP_FAILED) return 1;
    *locked = 0;
    beat = mmap(0, 4 * sizeof(double), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (beat == MAP_FAILED) return 1;
    note("helper started");
    static const char *name[] = { "answering", "lock", "full screen" }; pid_t part[3] = { 0, 0, 0 }, gone; double last[3] = { 0, 0, 0 };
    for (;;) { /* the guard */
        while ((gone = waitpid(-1, 0, WNOHANG)) > 0) for (int i = 0; i < 3; i++) if (gone == part[i]) part[i] = 0;
        for (int i = 0; i < 3; i++) {
            if (part[i] && i < 2 && now() - beat[i] > 90) { char m[80]; snprintf(m, sizeof m, "the %s part was stuck", name[i]); note(m); kill(part[i], SIGKILL); waitpid(part[i], 0, 0); part[i] = 0; }
            if (part[i] || (last[i] && now() - last[i] < 2)) continue;
            if (last[i]) { char m[80]; snprintf(m, sizeof m, "starting the %s part again", name[i]); note(m); }
            if (i == 1) *locked = 0;
            if (i < 2) beat[i] = now();
            last[i] = now();
            if ((part[i] = fork()) == 0) {
                prctl(PR_SET_PDEATHSIG, SIGKILL); me = i;
                if (i == 0) serve(s);
                close(s); if (i == 1) lock_loop(); else { beat = 0; full_loop(); }
                _exit(0);
            }
            if (part[i] < 0) part[i] = 0;
        }
        sleep(2);
    }
}
