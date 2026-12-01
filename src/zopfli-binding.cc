#include <napi.h>
#include "zopfli.h"
#include "zopfli-binding.h"
#include "png/zopflipng.h"

#include <cerrno>
#include <cstdio>
#include <cstdlib>
#include <sstream>
#include <string>

#ifndef _WIN32
#include <pthread.h>
#include <unistd.h>
#endif

namespace nodezopfli {

using namespace Napi;

// zopfli's verbose summary lines ("Original Size: ...% Removed") compute their
// percentage with unsigned size_t arithmetic, which underflows into a huge
// bogus value whenever the compressed output is larger than the input. zopfli
// is a vendored dependency, so instead of patching it we capture stderr while
// compressing and re-emit those lines with a corrected percentage that toggles
// between "Removed" (output smaller) and "Added" (output larger).
static void RewriteVerboseSummary(const std::string& captured) {
  std::string out;
  std::string line;
  std::istringstream stream(captured);
  while (std::getline(stream, line)) {
    if (line.compare(0, 15, "Original Size: ") == 0) {
      unsigned long long in_size = 0;
      unsigned long long out_size = 0;
      char label[64];
      label[0] = '\0';
      if (sscanf(line.c_str(), "Original Size: %llu, %63[^:]: %llu",
                 &in_size, label, &out_size) == 3) {
        double pct;
        bool added;
        if (in_size == 0) {
          // Percentage is undefined for empty input; report 0% and flag the
          // container overhead as added bytes when the output is non-empty.
          pct = 0.0;
          added = out_size > 0;
        } else {
          pct = 100.0 * ((double)in_size - (double)out_size) / ((double)in_size);
          added = out_size > in_size;
        }
        char fixed[512];
        int written = snprintf(fixed, sizeof(fixed),
                               "Original Size: %llu, %s: %llu, Compression: %.6f%% %s",
                               in_size, label, out_size, pct < 0 ? -pct : pct,
                               added ? "Added" : "Removed");
        if (written >= 0) line = fixed;
      }
    }
    out += line;
    out += '\n';
  }
  if (!out.empty()) {
    fputs(out.c_str(), stderr);
    fflush(stderr);
  }
}

// ZopfliCompress wrapper that fixes the verbose summary lines described above.
// The fd-level stderr redirection is process-wide: concurrent verbose
// compressions could steal each other's pipe write ends and deadlock the read
// loop, so the whole capture window is serialized with a mutex (verbose is a
// debug mode; serializing it is acceptable).
static void ZopfliCompressFixedVerbose(ZopfliOptions* options, ZopfliFormat format,
                                       const unsigned char* in, size_t insize,
                                       unsigned char** out, size_t* outsize) {
#ifdef _WIN32
  ZopfliCompress(options, format, in, insize, out, outsize);
#else
  if (!options->verbose) {
    ZopfliCompress(options, format, in, insize, out, outsize);
    return;
  }
  static pthread_mutex_t verbose_lock = PTHREAD_MUTEX_INITIALIZER;
  pthread_mutex_lock(&verbose_lock);
  int pipefd[2];
  if (pipe(pipefd) == 0) {
    int saved_stderr = dup(2);
    if (saved_stderr >= 0) {
      fflush(stderr);
      dup2(pipefd[1], 2);
      close(pipefd[1]);

      ZopfliCompress(options, format, in, insize, out, outsize);

      dup2(saved_stderr, 2);
      close(saved_stderr);
      std::string captured;
      char buffer[4096];
      ssize_t n;
      for (;;) {
        n = read(pipefd[0], buffer, sizeof(buffer));
        if (n > 0) {
          captured.append(buffer, static_cast<size_t>(n));
          continue;
        }
        if (n < 0 && errno == EINTR) continue;
        break;
      }
      close(pipefd[0]);
      RewriteVerboseSummary(captured);
    } else {
      close(pipefd[0]);
      close(pipefd[1]);
      ZopfliCompress(options, format, in, insize, out, outsize);
    }
  } else {
    ZopfliCompress(options, format, in, insize, out, outsize);
  }
  pthread_mutex_unlock(&verbose_lock);
#endif
}

// ZopfliCompress allocates the output buffer with malloc and hands us
// ownership. Napi::Buffer::New(env, data, length) wraps that pointer as an
// external buffer without a finalizer, so register one to free it when the
// JS side is done with it.
static void FreeCompressResult(napi_env /*env*/, unsigned char* data) {
  free(data);
}

inline bool ParseArgs(const Napi::CallbackInfo& info, ZopfliFormat& format, ZopfliOptions& zopfli_options) {
  const Napi::Env env = info.Env();
  ZopfliInitOptions(&zopfli_options);
  format = ZOPFLI_FORMAT_GZIP;

  if(info.Length() < 1 || !info[0].IsBuffer()) {
    Napi::TypeError::New(env, "First argument must be a buffer").ThrowAsJavaScriptException();
    return false;
  }

  if(info.Length() >= 2 && info[1].IsString()) {
    std::string given_format(info[1].As<Napi::String>().Utf8Value().c_str());
    if(given_format.compare("gzip") == 0) {
      format = ZOPFLI_FORMAT_GZIP;
    } else if(given_format.compare("zlib") == 0) {
      format = ZOPFLI_FORMAT_ZLIB;
    } else if(given_format.compare("deflate") == 0) {
      format = ZOPFLI_FORMAT_DEFLATE;
    } else {
      Napi::TypeError::New(env, "Invalid Zopfli format").ThrowAsJavaScriptException();
    return false;

    }
  } else {
    Napi::TypeError::New(env, "Second argument must be a string").ThrowAsJavaScriptException();
    return false;

  }

  if(info.Length() >= 3 && info[2].IsObject()) {
    Napi::Object options = info[2].As<Napi::Object>();

    if (!options.IsEmpty()) {
      Napi::String option_name;

      // Whether to print output
      option_name = Napi::String::New(env, "verbose");
      if (options.Has(option_name)) {
        Napi::Value option_value = options.Get(option_name);
        if (env.IsExceptionPending()) return false;
        zopfli_options.verbose = option_value.As<Napi::Boolean>().Value();
        if (env.IsExceptionPending()) return false;
      }

      // Whether to print more detailed output
      option_name = Napi::String::New(env, "verbose_more");
      if (options.Has(option_name)) {
        Napi::Value option_value = options.Get(option_name);
        if (env.IsExceptionPending()) return false;
        zopfli_options.verbose_more = option_value.As<Napi::Boolean>().Value();
        if (env.IsExceptionPending()) return false;
      }

      /*
      Maximum amount of times to rerun forward and backward pass to optimize LZ77
      compression cost. Good values: 10, 15 for small files, 5 for files over
      several MB in size or it will be too slow.
      */
      option_name = Napi::String::New(env, "numiterations");
      if (options.Has(option_name)) {
        Napi::Value option_value = options.Get(option_name);
        if (env.IsExceptionPending()) return false;
        zopfli_options.numiterations = option_value.As<Napi::Number>().Int32Value();
        if (env.IsExceptionPending()) return false;
      }

      /*
      If true, chooses the optimal block split points only after doing the iterative
      LZ77 compression. If false, chooses the block split points first, then does
      iterative LZ77 on each individual block. Depending on the file, either first
      or last gives the best compression. Default: false (0).
      */
      option_name = Napi::String::New(env, "blocksplitting");
      if (options.Has(option_name)) {
        Napi::Value option_value = options.Get(option_name);
        if (env.IsExceptionPending()) return false;
        zopfli_options.blocksplitting = option_value.As<Napi::Boolean>().Value();
        if (env.IsExceptionPending()) return false;
      }

      /*
      If true, chooses the optimal block split points only after doing the iterative
      LZ77 compression. If false, chooses the block split points first, then does
      iterative LZ77 on each individual block. Depending on the file, either first
      or last gives the best compression. Default: false (0).
      */
      option_name = Napi::String::New(env, "blocksplittinglast");
      if (options.Has(option_name)) {
        Napi::Value option_value = options.Get(option_name);
        if (env.IsExceptionPending()) return false;
        zopfli_options.blocksplittinglast = option_value.As<Napi::Boolean>().Value();
        if (env.IsExceptionPending()) return false;
      }

      /*
      Maximum amount of blocks to split into (0 for unlimited, but this can give
      extreme results that hurt compression on some files). Default value: 15.
      */
      option_name = Napi::String::New(env, "blocksplittingmax");
      if (options.Has(option_name)) {
        Napi::Value option_value = options.Get(option_name);
        if (env.IsExceptionPending()) return false;
        zopfli_options.blocksplittingmax = option_value.As<Napi::Number>().Uint32Value();
        if (env.IsExceptionPending()) return false;
      }
    }
  } else {
    Napi::TypeError::New(env, "Third argument must be an object").ThrowAsJavaScriptException();
    return false;

  }
  // Zopfli produces silently corrupt output when numiterations is 0 or
  // negative (the LZ77 store is never populated), so clamp it to at least 1.
  if (zopfli_options.numiterations < 1) {
    zopfli_options.numiterations = 1;
  }
  return true;
}


// Async compression worker.
class CompressWorker : public Napi::AsyncWorker {
 public:
  CompressWorker(const Napi::Function callback, ZopfliFormat& format, ZopfliOptions& zopfli_options, Napi::Object buffer)
  : Napi::AsyncWorker(callback), format(format), zopfli_options(zopfli_options) {
    Napi::HandleScope scope(Env());
    size_t length = buffer.As<Napi::Buffer<unsigned char>>().Length();
    const unsigned char* data = buffer.As<Napi::Buffer<unsigned char>>().Data();
    input.assign(reinterpret_cast<const char*>(data), length);
    resultdata = 0;
    resultsize = 0;
  }
  ~CompressWorker() {}

  // Executed inside the worker-thread.
  // It is not safe to access V8, or V8 data structures
  // here, so everything we need for input and output
  // should go on `this`.
  void Execute() override {
    ZopfliCompressFixedVerbose(&zopfli_options, format, (const unsigned char*)input.data(),
                               input.size(), (unsigned char**)&resultdata, &resultsize);
  }

  // Executed when the async work is complete
  // this function will be run inside the main event loop
  // so it is safe to use V8 again
  void OnOK() override {
    Napi::HandleScope scope(Env());
    // resultdata is owned by the allocation ZopfliCompress made; the buffer
    // finalizer frees it once the JS side no longer references it.
    Napi::Buffer<unsigned char> result =
        Napi::Buffer<unsigned char>::New(Env(), (unsigned char*)resultdata, resultsize,
                                         FreeCompressResult);
    resultdata = 0;
    Callback().MakeCallback(Receiver().Value(), {Env().Null(), result});
  }

 private:
  ZopfliFormat format;
  ZopfliOptions zopfli_options;
  std::string input;
  char* resultdata;
  size_t resultsize;
};

// CompressBinding
// PUBLIC
Napi::Value CompressBinding::Async(const Napi::CallbackInfo& info) {
  const Napi::Env env = info.Env();
  ZopfliFormat format;
  ZopfliOptions zopfli_options;
  if(info.Length() == 0 || (info.Length() >= 1 && !info[info.Length()-1].IsFunction())) {
    Napi::TypeError::New(env, "Last argument must be a callback function").ThrowAsJavaScriptException();
    return env.Undefined();
  }
  if(!ParseArgs(info, format, zopfli_options)) return env.Undefined();

  Napi::Function callback = info[info.Length() - 1].As<Napi::Function>();
  CompressWorker* worker = new CompressWorker(callback, format, zopfli_options, info[0].ToObject());

  worker->Queue();
  return env.Undefined();
}

Napi::Value CompressBinding::Sync(const Napi::CallbackInfo& info) {
  const Napi::Env env = info.Env();
  ZopfliFormat format;
  ZopfliOptions zopfli_options;
  if(!ParseArgs(info, format, zopfli_options)) return env.Null();
  Napi::Buffer<unsigned char> inbuffer = info[0].ToObject().As<Napi::Buffer<unsigned char>>();
  size_t inbuffersize = inbuffer.Length();
  const unsigned char* inbufferdata = inbuffer.Data();
  unsigned char* out = 0;
  size_t outsize = 0;
  ZopfliCompressFixedVerbose(&zopfli_options, format,
                             inbufferdata, inbuffersize,
                             &out, &outsize);
  // out is owned by the allocation ZopfliCompress made; the buffer finalizer
  // frees it once the JS side no longer references it.
  Napi::Buffer<unsigned char> result = Napi::Buffer<unsigned char>::New(env, out, outsize,
                                                                        FreeCompressResult);
  return result;
}

Napi::Object Init(Napi::Env env, Napi::Object exports) {
  exports.Set(Napi::String::New(env, "deflate"), Napi::Function::New(env, CompressBinding::Async));
  exports.Set(Napi::String::New(env, "deflateSync"), Napi::Function::New(env, CompressBinding::Sync));
  exports.Set(Napi::String::New(env, "pngcompress"), Napi::Function::New(env, PNGDeflate));

  return exports;
}

NODE_API_MODULE(zopfli, Init)
}
