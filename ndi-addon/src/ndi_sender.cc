/*
 * Jefinity NDI sender: native Node.js addon.
 * Broadcasts a picture as an NDI source, visible in vMix, OBS and other NDI software.
 *
 * The NDI library is found and loaded when the app runs, so this file builds without
 * the NDI SDK. The library itself comes from the free NDI runtime, NDI Tools or SDK.
 * The declarations below follow NDI's public C interface (Processing.NDI.*.h).
 *
 *   libraryPath()                                  -> string ('' when not installed)
 *   createSender(name, width, height, fpsN, fpsD)  -> true | throws
 *   sendBGRA(buffer)                               -> true | throws
 *   connections()                                  -> number of receivers
 *   destroySender()                                -> undefined
 *   isReady()                                      -> boolean
 */
#include <napi.h>
#include <cstdint>
#include <cstdlib>
#include <string>
#include <vector>
#ifdef _WIN32
#include <windows.h>
#else
#include <dlfcn.h>
#endif

namespace {
struct SendCreate { const char* name; const char* groups; bool clockVideo; bool clockAudio; };
struct VideoFrame {
    int xres, yres; uint32_t fourCC; int frameRateN, frameRateD; float aspect; int format;
    int64_t timecode; uint8_t* data; int stride; const char* metadata; int64_t timestamp;
};
struct Library {
    void* handle = nullptr; std::string path;
    bool (*initialize)() = nullptr;
    void (*destroy)() = nullptr;
    void* (*sendCreate)(const SendCreate*) = nullptr;
    void (*sendDestroy)(void*) = nullptr;
    void (*sendVideo)(void*, const VideoFrame*) = nullptr;
    int (*connections)(void*, uint32_t) = nullptr;
} lib;
void* sender = nullptr;
bool initialized = false;
int width = 0, height = 0, fpsN = 30000, fpsD = 1000;

template <typename F> bool find(void* h, const char* name, F& out) {
#ifdef _WIN32
    out = reinterpret_cast<F>(GetProcAddress(static_cast<HMODULE>(h), name));
#else
    out = reinterpret_cast<F>(dlsym(h, name));
#endif
    return out != nullptr;
}
bool load() {
    if (lib.handle) return true;
    std::vector<std::string> paths;
#ifdef _WIN32
    const char* file = "\\Processing.NDI.Lib.x64.dll";
#elif defined(__APPLE__)
    const char* file = "/libndi.dylib";
#else
    const char* file = "/libndi.so.6";
#endif
    for (const char* v : {"NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5"})
        if (const char* dir = std::getenv(v)) paths.push_back(std::string(dir) + file);
#ifdef _WIN32
    paths.push_back("Processing.NDI.Lib.x64.dll");
#elif defined(__APPLE__)
    paths.push_back("/usr/local/lib/libndi.dylib");
    paths.push_back("/Library/NDI SDK for Apple/lib/macOS/libndi.dylib");
#else
    paths.push_back("libndi.so.6"); paths.push_back("libndi.so.5");
#endif
    for (const auto& p : paths) {
#ifdef _WIN32
        void* h = LoadLibraryA(p.c_str());
#else
        void* h = dlopen(p.c_str(), RTLD_LOCAL | RTLD_LAZY);
#endif
        if (!h) continue;
        Library l; l.handle = h; l.path = p;
        if (find(h, "NDIlib_initialize", l.initialize) && find(h, "NDIlib_destroy", l.destroy) &&
            find(h, "NDIlib_send_create", l.sendCreate) && find(h, "NDIlib_send_destroy", l.sendDestroy) &&
            find(h, "NDIlib_send_send_video_v2", l.sendVideo) &&
            find(h, "NDIlib_send_get_no_connections", l.connections)) { lib = l; return true; }
    }
    return false;
}
Napi::Value fail(Napi::Env env, const char* message) {
    Napi::Error::New(env, message).ThrowAsJavaScriptException();
    return env.Null();
}
void closeSender() { if (sender) { lib.sendDestroy(sender); sender = nullptr; } }

Napi::Value LibraryPath(const Napi::CallbackInfo& info) {
    return Napi::String::New(info.Env(), load() ? lib.path : "");
}
Napi::Value CreateSender(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() < 5) return fail(env, "createSender(name, width, height, fpsN, fpsD)");
    if (!load()) return fail(env, "The NDI runtime is not installed");
    if (!initialized && !(initialized = lib.initialize())) return fail(env, "NDI could not start on this computer");
    std::string name = info[0].As<Napi::String>().Utf8Value();
    width = info[1].As<Napi::Number>().Int32Value(); height = info[2].As<Napi::Number>().Int32Value();
    fpsN = info[3].As<Napi::Number>().Int32Value(); fpsD = info[4].As<Napi::Number>().Int32Value();
    closeSender();
    // The app sets its own pace; letting NDI do it would block the app's main thread.
    SendCreate settings = { name.c_str(), nullptr, false, false };
    sender = lib.sendCreate(&settings);
    if (!sender) return fail(env, "NDI could not create the source (is the name already in use?)");
    return Napi::Boolean::New(env, true);
}
Napi::Value SendBGRA(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() < 1 || !info[0].IsBuffer()) return fail(env, "sendBGRA(buffer)");
    if (!sender) return fail(env, "Call createSender() first");
    auto buffer = info[0].As<Napi::Buffer<uint8_t>>();
    if (buffer.Length() < static_cast<size_t>(width) * height * 4) return fail(env, "Buffer too small for frame size");
    VideoFrame f = {};
    f.xres = width; f.yres = height;
    f.fourCC = uint32_t('B') | uint32_t('G') << 8 | uint32_t('R') << 16 | uint32_t('A') << 24;
    f.frameRateN = fpsN; f.frameRateD = fpsD;
    f.aspect = static_cast<float>(width) / height;
    f.format = 1;                       // progressive
    f.timecode = INT64_MAX;             // let NDI create the timecode
    f.data = buffer.Data(); f.stride = width * 4;
    lib.sendVideo(sender, &f);          // copies/compresses before returning
    return Napi::Boolean::New(env, true);
}
Napi::Value Connections(const Napi::CallbackInfo& info) {
    return Napi::Number::New(info.Env(), sender ? lib.connections(sender, 0) : 0);
}
Napi::Value DestroySender(const Napi::CallbackInfo& info) {
    closeSender();
    if (initialized) { lib.destroy(); initialized = false; }
    return info.Env().Undefined();
}
Napi::Value IsReady(const Napi::CallbackInfo& info) { return Napi::Boolean::New(info.Env(), sender != nullptr); }

Napi::Object Init(Napi::Env env, Napi::Object exports) {
    exports.Set("libraryPath",   Napi::Function::New(env, LibraryPath));
    exports.Set("createSender",  Napi::Function::New(env, CreateSender));
    exports.Set("sendBGRA",      Napi::Function::New(env, SendBGRA));
    exports.Set("connections",   Napi::Function::New(env, Connections));
    exports.Set("destroySender", Napi::Function::New(env, DestroySender));
    exports.Set("isReady",       Napi::Function::New(env, IsReady));
    return exports;
}
} // namespace
NODE_API_MODULE(ndi_sender, Init)
