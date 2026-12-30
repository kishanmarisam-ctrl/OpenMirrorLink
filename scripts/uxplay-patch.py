"""Apply the checked Windows headless adapter to the pinned upstream tarball."""
from pathlib import Path
from shutil import copyfile

root = Path("vendor/ux")
copyfile(Path(__file__).with_name("uxplay-pipe.h"), root / "uxplay-pipe.h")


def replace(source, marker, value):
    if source.count(marker) != 1:
        raise RuntimeError(f"Unexpected UxPlay source near {marker}")
    return source.replace(marker, value)


path = root / "uxplay.cpp"
s = path.read_text(encoding="utf-8")
s = replace(s, '#include <vector>', '#include <vector>\n#include "uxplay-pipe.h"')
s = replace(s, '    std::vector<char> server_hw_addr;', '''    const bool embedded = getenv("ML_RECEIVER") != nullptr;
    if (embedded) {
        SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX);
        ml_init();
    }
    std::vector<char> server_hw_addr;''')
# CREATE_NO_WINDOW processes do not have a console control handler.
s = replace(s, 'if (!SetConsoleCtrlHandler(CtrlHandler, TRUE))',
            'if (!embedded && !SetConsoleCtrlHandler(CtrlHandler, TRUE))')
s = replace(s, '    if (rcfile) {', '    if (embedded) config_file.clear(); else if (rcfile) {')
s = replace(s, '\n    parse_arguments (argc, argv);', '''\n    parse_arguments (argc, argv);
    if (embedded) {
        // Disable playback without -vs 0, which also clamps maxFPS to 1.
        use_video = use_audio = false;
        const char *code = getenv("ML_RECEIVER_PIN");
        if (!code || strlen(code) != 4 || strspn(code, "0123456789") != 4 || !atoi(code)) return 74;
        pin_pw = 1;
        setup_legacy_pairing = true;
        pin = 10000 + atoi(code);
    }''')
s = replace(s, 'if (!gstreamer_init())', 'if (!embedded && !gstreamer_init())')
s = replace(s, '    int margin = 10;', '''    if (ml_output >= 0) {
        if (!pin || strcmp(getenv("ML_RECEIVER_PIN"), pin)) std::_Exit(74);
        fprintf(stderr, "ML_PIN_REQUEST\\n");
        return;
    }
    int margin = 10;''')
s = replace(s, '    open_connections--;', '''    open_connections--;
    if (ml_output >= 0 && !open_connections) ml_frame(nullptr, 0);''')
s = replace(s, '    if (dump_video) {\n        dump_video_to_file(data->data, data->data_len);', '''    if (ml_output >= 0) {
        if (data->is_h265) std::_Exit(75);
        if (data->data_len > 0 && data->data[0] == 0)
            ml_frame(data->data, data->data_len);
        return;
    }
    if (dump_video) {
        dump_video_to_file(data->data, data->data_len);''')
s = replace(s, '    raop_start_httpd(raop, &raop_port);', '''    if (raop_start_httpd(raop, &raop_port) <= 0 || !raop_port) {
        fprintf(stderr, "ML_LISTEN_FAILED\\n");
        return -1;
    }''')
s = replace(s, '    reconnect:\n    compression_type', '''    if (embedded) fprintf(stderr, "\\nML_READY %u\\n", (unsigned)airplay_port);
    reconnect:
    compression_type''')
s = replace(s, '    if (register_dnssd()) {', '''    if (register_dnssd()) {
        if (embedded) fprintf(stderr, "ML_DISCOVERY_FAILED\\n");''')
path.write_text(s, encoding="utf-8")

path = root / "lib/mdnsd/mdnsd.c"
s = path.read_text(encoding="utf-8")
s = replace(s, '    ULONG buflen = 15000;', '''    const char *selected = getenv("ML_RECEIVER_IPV4");
    if (selected && inet_pton(AF_INET, selected, &addr) == 1) return addr;
    ULONG buflen = 15000;''')
s = replace(s, '    unsigned char ttl = 255;\n    unsigned char loop = 1;', '''    // Winsock expects DWORDs for these options.
    unsigned int ttl = 255;
    unsigned int loop = 1;''')
s = replace(s, '    mdnsd->sock_fd6 = mdns_open_socket6(mdnsd->ipv6_scope_id);',
            '''    if (getenv("ML_RECEIVER_IPV4") && mdnsd->sock_fd4 < 0) {
        MUTEX_UNLOCK(mdnsd->mutex);
        return error4;
    }
    mdnsd->sock_fd6 = mdns_open_socket6(mdnsd->ipv6_scope_id);''')
path.write_text(s, encoding="utf-8")
