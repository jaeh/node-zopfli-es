#include <napi.h>
#include "zopfli.h"
#include "zopfli-binding.h"
#include "png/zopflipng.h"

#include <cstdio>
#include <sstream>
#include <string>

#ifndef _WIN32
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
        double pct = (in_size == 0)
                        ? 0.0
                        : 100.0 * ((double)in_size - (double)out_size) / ((double)in_size);
        char fixed[512];
        int written = snprintf(fixed, sizeof(fixed),
                               "Original Size: %llu, %s: %llu, Compression: %.6f%% %s",
                               in_size, label, out_size, pct < 0 ? -pct : pct,
                               pct < 0 ? "Added" : "Removed");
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
// NOTE: the fd-level stderr redirection is process-wide, so concurrent verbose
// compressions may interleave with each other and with other stderr writers.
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
  int pipefd[2];
  if (pipe(pipefd) != 0) {
    ZopfliCompress(options, format, in, insize, out, outsize);
    return;
  }
  int saved_stderr = dup(2);
  if (saved_stderr < 0) {
    close(pipefd[0]);
    close(pipefd[1]);
    ZopfliCompress(options, format, in, insize, out, outsize);
    return;
  }
  fflush(stderr);
  dup2(pipefd[1], 2);
  close(pipefd[1]);

  ZopfliCompress(options, format, in, insize, out, outsize);

  dup2(saved_stderr, 2);
  close(saved_stderr);
  std::string captured;
  char buffer[4096];
  ssize_t n;
  while ((n = read(pipefd[0], buffer, sizeof(buffer))) > 0) {
    captured.append(buffer, static_cast<size_t>(n));
  }
  close(pipefd[0]);
  RewriteVerboseSummary(captured);
#endif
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
      Napi::Value fieldValue;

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
  return true;
}


// Base
// PROTECTED
class CompressWorker : public Napi::AsyncWorker {
 public:
  CompressWorker(const Napi::Function callback, ZopfliFormat& format, ZopfliOptions& zopfli_options, Napi::Object buffer)
  : Napi::AsyncWorker(callback), format(format), zopfli_options(zopfli_options) {
    Napi::HandleScope scope(Env());
    // Handle<Object> object = args[0]->ToObject();
    size_t length = buffer.As<Napi::Buffer<unsigned char>>().Length();
    const unsigned char *data = buffer.As<Napi::Buffer<unsigned char>>().Data();
    input = std::string((char*) data, length);
    resultdata = 0;
    resultsize = 0;
  }
  ~CompressWorker() {}

  // Executed inside the worker-thread.
  // It is not safe to access V8, or V8 data structures
  // here, so everything we need for input and output
  // should go on `this`.
  void Execute() override {
    std::string* input = &this->input;
    ZopfliCompressFixedVerbose(&zopfli_options, format, (const unsigned char*)input->data(),
                               input->length(), (unsigned char**)&resultdata, &resultsize);
  }

  // Executed when the async work is complete
  // this function will be run inside the main event loop
  // so it is safe to use V8 again
  void OnOK() override {
    Napi::HandleScope scope(Env());
    Callback().MakeCallback(
      Receiver().Value(),
      {
        Env().Null(),
        Napi::Buffer<unsigned char>::New(Env(), (unsigned char*)resultdata, resultsize)
      });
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
  const unsigned char * inbufferdata = inbuffer.Data();
  unsigned char* out = 0;
  size_t outsize = 0;
  ZopfliCompressFixedVerbose(&zopfli_options, format,
                             inbufferdata, inbuffersize,
                             &out, &outsize);
  return Napi::Buffer<unsigned char>::New(info.Env(), out, outsize);
}

unsigned updateAdler32(unsigned int adler, const unsigned char* data, size_t size)
{
  unsigned sums_overflow = 5550;
  unsigned s1 = adler;
  unsigned s2 = 1 >> 16;

  while (size > 0) {
    size_t amount = size > sums_overflow ? sums_overflow : size;
    size -= amount;
    while (amount > 0) {
      s1 += (*data++);
      s2 += s1;
      amount--;
    }
    s1 %= 65521;
    s2 %= 65521;
  }
  return (s2 << 16) | s1;
}

Napi::Value Adler32(const Napi::CallbackInfo& info) {
  const Napi::Env env = info.Env();
  if(info.Length() < 1 || !info[0].IsNumber()) {
    Napi::TypeError::New(env, "adler must be an unsigned integer").ThrowAsJavaScriptException();
    return env.Null();
  }

  if(info.Length() < 2 || !info[1].IsBuffer()) {
    Napi::TypeError::New(env, "data must be a buffer").ThrowAsJavaScriptException();
    return env.Null();
  }

  unsigned int adler = info[0].As<Napi::Number>().Uint32Value();
  Napi::Buffer<unsigned char> inbuffer = info[1].As<Napi::Buffer<unsigned char>>();
  size_t inbuffersize = inbuffer.Length();
  const unsigned char * data = inbuffer.Data();
  adler = updateAdler32(adler, data, inbuffersize);
  return Napi::Number::New(env, adler);
}

Napi::Object Init(Napi::Env env, Napi::Object exports) {
  exports.Set(Napi::String::New(env, "deflate"), Napi::Function::New(env, CompressBinding::Async));
  exports.Set(Napi::String::New(env, "deflateSync"), Napi::Function::New(env, CompressBinding::Sync));
  exports.Set(Napi::String::New(env, "adler32"), Napi::Function::New(env, Adler32));
  exports.Set(Napi::String::New(env, "pngcompress"), Napi::Function::New(env, PNGDeflate));

  return exports;
}

NODE_API_MODULE(zopfli, Init)
}
