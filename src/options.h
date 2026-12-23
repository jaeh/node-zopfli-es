#ifndef NODE_ZOPFLI_OPTIONS_H_
#define NODE_ZOPFLI_OPTIONS_H_

#include <napi.h>

#include <string>

// Helpers for reading single options from a JS options object.
// When an option is absent, `out` is left unchanged and true is returned.
// When a value of the wrong type is present, a TypeError with the standard
// message ("Wrong type for option '<name>'") is thrown and false is returned
// — callers must then abort the call.
// Has/Get can leave a pending JS exception (e.g. a throwing Proxy trap);
// every helper bails out in that case so the exception surfaces as a
// catchable JS error instead of a native FATAL abort later on.
namespace nodezopfli {
namespace opts {

inline bool GetBool(const Napi::Object& options, const std::string& name, int& out) {
  Napi::Env env = options.Env();
  const Napi::String key = Napi::String::New(env, name);
  if (!options.Has(key)) {
    return !env.IsExceptionPending();
  }
  const Napi::Value value = options.Get(key);
  if (env.IsExceptionPending()) {
    return false;
  }
  if (!value.IsBoolean()) {
    Napi::TypeError::New(env, "Wrong type for option '" + name + "'")
        .ThrowAsJavaScriptException();
    return false;
  }
  out = value.As<Napi::Boolean>().Value() ? 1 : 0;
  return true;
}

inline bool GetInt(const Napi::Object& options, const std::string& name, int& out) {
  Napi::Env env = options.Env();
  const Napi::String key = Napi::String::New(env, name);
  if (!options.Has(key)) {
    return !env.IsExceptionPending();
  }
  const Napi::Value value = options.Get(key);
  if (env.IsExceptionPending()) {
    return false;
  }
  if (!value.IsNumber()) {
    Napi::TypeError::New(env, "Wrong type for option '" + name + "'")
        .ThrowAsJavaScriptException();
    return false;
  }
  out = value.As<Napi::Number>().Int32Value();
  return true;
}

// zopflipng's boolean options are passed as numbers (0/1). Reads the option
// as a number and stores it as a bool. Writes `out` only when the option is
// present — callers must not use `out` otherwise (it may hold stale or
// uninitialized data).
inline bool GetBoolFromNumber(const Napi::Object& options, const std::string& name, bool& out) {
  Napi::Env env = options.Env();
  const Napi::String key = Napi::String::New(env, name);
  if (!options.Has(key)) {
    return !env.IsExceptionPending();
  }
  const Napi::Value value = options.Get(key);
  if (env.IsExceptionPending()) {
    return false;
  }
  if (!value.IsNumber()) {
    Napi::TypeError::New(env, "Wrong type for option '" + name + "'")
        .ThrowAsJavaScriptException();
    return false;
  }
  out = value.As<Napi::Number>().Int32Value() != 0;
  return true;
}

inline bool GetString(const Napi::Object& options, const std::string& name, std::string& out) {
  Napi::Env env = options.Env();
  const Napi::String key = Napi::String::New(env, name);
  if (!options.Has(key)) {
    return !env.IsExceptionPending();
  }
  const Napi::Value value = options.Get(key);
  if (env.IsExceptionPending()) {
    return false;
  }
  if (!value.IsString()) {
    Napi::TypeError::New(env, "Wrong type for option '" + name + "'")
        .ThrowAsJavaScriptException();
    return false;
  }
  out = value.As<Napi::String>().Utf8Value();
  return true;
}

}  // namespace opts
}  // namespace nodezopfli

#endif  // NODE_ZOPFLI_OPTIONS_H_