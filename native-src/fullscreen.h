/* Full screen for BookDay. The Kindle's window manager reads flags from a window's title:
   PC:TS shows Amazon's two bars, PC:N shows none. The web view always asks for PC:TS, so this
   changes the title of BookDay's own window and does so again whenever it is renamed.
   Plain X11 messages over the local socket, no libraries. */
#include <stdint.h>
#include <sys/un.h>
#include <errno.h>

#ifndef XSOCK
#define XSOCK "/tmp/.X11-unix/X0"
#endif
#define TAG "ID:com.bookday.app"
#define FULL_OFF BASE "/fullscreen-off"

static int xs = -1; static uint32_t xbase, xroot, a_net, a_utf8, xwin; static int xgone;

static int xread(void *p, int n) { char *c = p; while (n > 0) { int k = read(xs, c, n); if (k < 0 && errno == EINTR) continue; if (k <= 0) return 0; c += k; n -= k; } return 1; }
static int xsend(const void *p, int n) { const char *c = p; while (n > 0) { int k = write(xs, c, n); if (k < 0 && errno == EINTR) continue; if (k <= 0) return 0; c += k; n -= k; } return 1; }
static void xevent(const unsigned char *e) { uint32_t w; memcpy(&w, e + 8, 4); if ((e[0] & 127) == 17 && w == xwin) xgone = 1; }

/* Waits for the answer to the last request. Returns extra bytes in *data (free it), or 0 on an error. */
static int xreply(unsigned char h[32], unsigned char **data) {
    *data = 0;
    for (;;) {
        if (!xread(h, 32)) return -1;
        if (h[0] == 0) return 0;
        if (h[0] != 1) { xevent(h); continue; }
        uint32_t n; memcpy(&n, h + 4, 4);
        if (n > 1u << 21) return -1;
        *data = malloc(n * 4 + 1); if (!*data) return -1;
        if (!xread(*data, n * 4)) { free(*data); *data = 0; return -1; }
        (*data)[n * 4] = 0; return 1;
    }
}
static uint32_t xatom(const char *s) {
    unsigned char r[40] = { 16, 0 }, h[32], *d; uint16_t n = strlen(s), l = 2 + (n + 3) / 4; uint32_t a = 0;
    memcpy(r + 2, &l, 2); memcpy(r + 4, &n, 2); memcpy(r + 8, s, n);
    if (xsend(r, l * 4) && xreply(h, &d) == 1) { memcpy(&a, h + 8, 4); free(d); }
    return a;
}
static int xwatch(uint32_t w, uint32_t mask) { uint32_t r[4] = { 2 | 4 << 16, w, 1 << 11, mask }; return xsend(r, 16); }

static int xconnect(void) {
    struct sockaddr_un a = { .sun_family = AF_UNIX }; strcpy(a.sun_path, XSOCK);
    unsigned char hello[12] = { 'l', 0, 11, 0 }, h[8], *d; uint16_t n, v; 
    xs = socket(AF_UNIX, SOCK_STREAM, 0);
    if (xs < 0 || connect(xs, (void *)&a, sizeof a) || !xsend(hello, 12) || !xread(h, 8) || h[0] != 1) return 0;
    memcpy(&n, h + 6, 2); d = malloc(n * 4); if (!d || !xread(d, n * 4)) return 0;
    memcpy(&xbase, d + 4, 4); memcpy(&v, d + 16, 2); memcpy(&xroot, d + 32 + (v + 3) / 4 * 4 + d[21] * 8, 4); free(d);
    a_net = xatom("_NET_WM_NAME"); a_utf8 = xatom("UTF8_STRING");
    return a_net && xwatch(xroot, 1 << 19); /* tells when windows appear */
}

/* Puts the wanted flag in one title property. Returns 1 when the window is BookDay's. */
static int xtitle(uint32_t w, uint32_t prop) {
    uint32_t r[6] = { 20 | 6 << 16, w, prop, 0, 0, 256 }, len, type; unsigned char h[32], *d; int mine = 0;
    if (!xsend(r, 24) || xreply(h, &d) != 1) return 0;
    memcpy(&type, h + 8, 4); memcpy(&len, h + 16, 4);
    if (h[1] == 8 && len < 1000 && strstr((char *)d, TAG)) {
        int full = access(FULL_OFF, F_OK) != 0; char *p, out[1100]; mine = 1; d[len] = 0;
        const char *from = full ? "PC:TS" : "PC:N", *to = full ? "PC:N" : "PC:TS";
        if ((p = strstr((char *)d, from))) {
            snprintf(out, sizeof out, "%.*s%s%s", (int)(p - (char *)d), (char *)d, to, p + strlen(from));
            uint32_t n = strlen(out), c[6] = { 18 | (6 + (n + 3) / 4) << 16, w, prop, type, 8, n };
            xsend(c, 24); char pad[1104] = { 0 }; memcpy(pad, out, n); xsend(pad, (n + 3) / 4 * 4);
        }
    }
    free(d); return mine;
}
static uint32_t xfind(uint32_t w, int depth) {
    uint32_t r[2] = { 15 | 2 << 16, w }, *k, got = 0; uint16_t n; unsigned char h[32], *d;
    if (!xsend(r, 8) || xreply(h, &d) != 1) return 0;
    memcpy(&n, h + 16, 2); k = (void *)d;
    for (int i = 0; i < n && !got; i++) { int m = xtitle(k[i], 39); if (a_net) m |= xtitle(k[i], a_net); if (m) got = k[i]; else if (depth) got = xfind(k[i], depth - 1); }
    free(d); return got;
}

static void full_loop(void) {
    for (;;) {
        if (xs >= 0) close(xs);
        if (!xconnect()) { sleep(20); continue; }
        xwin = 0;
        for (;;) {
            unsigned char e[32]; struct pollfd p = { xs, POLLIN, 0 }; int k;
            if (!xwin && (xwin = xfind(xroot, 2))) { xgone = 0; if (!xwatch(xwin, 1 << 22 | 1 << 17)) break; xtitle(xwin, 39); xtitle(xwin, a_net); note("full screen window found"); }
            k = poll(&p, 1, xwin ? 60000 : 15000); /* the long wait also notices the on/off setting */
            if (k > 0) { if (!xread(e, 32)) break; xevent(e); while (poll(&p, 1, 40) > 0) { if (!xread(e, 32)) goto again; xevent(e); } }
            if (xgone) { xwin = 0; xgone = 0; continue; }
            if (xwin) { xtitle(xwin, 39); xtitle(xwin, a_net); }
        }
again:  sleep(1);
    }
}

/* A plain white window above everything while the Kindle is locked. It keeps the bars and other
   apps from painting over the lock picture, and catches stray taps. Uses its own connection. */
static uint32_t shield;
static void shield_up(int w, int h, uint32_t colour) {
    uint32_t id;
    if (xs >= 0) close(xs);
    if (!xconnect()) { xs = -1; shield = 0; return; }
    id = xbase | 1;
    uint32_t c[10] = { 1 | 10 << 16, id, xroot, 0, (uint32_t)w | (uint32_t)h << 16, 0 | 1 << 16, 0, 1 << 1 | 1 << 9, colour, 1 };
    uint32_t m[2] = { 8 | 2 << 16, id }, r[4] = { 12 | 4 << 16, id, 1 << 6, 0 }, f[1] = { 43 | 1 << 16 };
    unsigned char a[32], *d;
    if (xsend(c, 40) && xsend(m, 8) && xsend(r, 16) && xsend(f, 4) && xreply(a, &d) >= 0) { free(d); shield = id; } /* the last request waits until it is done */
}
static void shield_down(void) {
    if (!shield) return;
    uint32_t r[2] = { 4 | 2 << 16, shield }, f[1] = { 43 | 1 << 16 }; unsigned char a[32], *d;
    if (xsend(r, 8) && xsend(f, 4) && xreply(a, &d) >= 0) free(d);
    close(xs); xs = -1; shield = 0;
}

/* Copies what is on the screen into a grey picture (PGM). Used when the page cannot hand over its drawing. */
static int grab_screen(const char *file, int w, int h) {
    unsigned char a[32], *d; int ok = 0;
    if (xs >= 0) close(xs);
    if (!xconnect()) { xs = -1; return 0; }
    uint32_t r[5] = { 73 | 2 << 8 | 5 << 16, xroot, 0, (uint32_t)w | (uint32_t)h << 16, 0xffffffff }, n;
    if (xsend(r, 20) && xreply(a, &d) == 1) {
        memcpy(&n, a + 4, 4); long line = (long)n * 4 / h; int bytes = line / w; char t[220];
        snprintf(t, sizeof t, "%s.new", file); FILE *f = bytes >= 1 ? fopen(t, "wb") : 0;
        if (f) {
            fprintf(f, "P5\n%d %d\n255\n", w, h);
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                unsigned char *p = d + y * line + x * bytes; int v = p[0];
                if (bytes == 2) { int q = p[0] | p[1] << 8; v = (q >> 5 & 63) * 255 / 63; } else if (bytes >= 3) v = (p[0] + 2 * p[1] + p[2]) / 4;
                fputc(v, f);
            }
            ok = !ferror(f); ok = !fclose(f) && ok; if (ok) ok = !rename(t, file); else unlink(t);
        }
        free(d);
    }
    close(xs); xs = -1; return ok;
}
