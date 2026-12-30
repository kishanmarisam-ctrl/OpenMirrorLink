// Windows-only additions to the GPL UxPlay build. Log text and Annex B
// access units must never share a pipe. Zero length ends a sender session.
#include <io.h>
#include <fcntl.h>
#include <mutex>
#include <cstdio>
#include <cstdint>
#include <cstdlib>

static int ml_output = -1;
static std::mutex ml_lock;

static void ml_init() {
    ml_output = _dup(_fileno(stdout));
    if (ml_output < 0 || _setmode(ml_output, _O_BINARY) < 0 ||
        _dup2(_fileno(stderr), _fileno(stdout)) < 0) std::exit(71);
    setvbuf(stderr, nullptr, _IONBF, 0);
    setvbuf(stdout, nullptr, _IONBF, 0);
}

static void ml_write(const unsigned char *p, unsigned int n) {
    while (n) {
        int count = _write(ml_output, p, n);
        if (count <= 0) std::_Exit(72);
        p += count;
        n -= count;
    }
}

static void ml_frame(const unsigned char *data, unsigned int n) {
    if (n > 16000000) std::_Exit(73);
    std::lock_guard<std::mutex> guard(ml_lock);
    const unsigned char size[] = {
        (unsigned char)(n >> 24), (unsigned char)(n >> 16),
        (unsigned char)(n >> 8), (unsigned char)n
    };
    ml_write(size, sizeof(size));
    ml_write(data, n);
}
