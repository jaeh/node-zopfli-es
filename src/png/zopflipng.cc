#include <napi.h>

#include "../options.h"
#include "lodepng/lodepng.h"
#include "zopflipng_lib.h"

using namespace Napi;
using nodezopfli::opts::GetBoolFromNumber;
using nodezopfli::opts::GetInt;
using nodezopfli::opts::GetString;

// Returns false (with a pending JS exception) if an option has a wrong type.
bool parseOptions(const Napi::Object& options, ZopfliPNGOptions& png_options) {
  const Napi::Env env = options.Env();

  // IsEmpty/Has/Get can leave a pending exception (throwing Proxy traps);
  // bail out so it surfaces as a catchable JS error, not a native abort.
  if (options.IsEmpty()) {
    return !env.IsExceptionPending();
  }

  // Allow altering hidden colors of fully transparent pixels
  if (!GetBoolFromNumber(options, "lossy_transparent", png_options.lossy_transparent)) {
    return false;
  }

  // Convert 16-bit per channel images to 8-bit per channel
  if (!GetBoolFromNumber(options, "lossy_8bit", png_options.lossy_8bit)) {
    return false;
  }

  // Filter strategies to try: "zero", "one", "two", "three", "four",
  // "minimum" (alias: "minsum"), "entropy", "predefined",
  // "brute" (alias: "bruteforce")
  {
    const Napi::Value fieldValue = options.Get(Napi::String::New(env, "filter_strategies"));
    if (env.IsExceptionPending()) {
      return false;
    }
    if (!fieldValue.IsUndefined() && !fieldValue.IsNull()) {
      if (!fieldValue.IsArray()) {
        Napi::TypeError::New(env, "Wrong type for option 'filter_strategies'")
            .ThrowAsJavaScriptException();
        return false;
      }
      const Napi::Array filter_strategies = fieldValue.As<Napi::Array>();
      for (uint32_t i = 0; i < filter_strategies.Length(); i++) {
        const std::string strategy_name(filter_strategies.Get(i).ToString());
        ZopfliPNGFilterStrategy strategy = kStrategyZero;
        if (strategy_name == "zero") { strategy = kStrategyZero; }
        else if (strategy_name == "one") { strategy = kStrategyOne; }
        else if (strategy_name == "two") { strategy = kStrategyTwo; }
        else if (strategy_name == "three") { strategy = kStrategyThree; }
        else if (strategy_name == "four") { strategy = kStrategyFour; }
        else if (strategy_name == "minsum" || strategy_name == "minimum") {
          strategy = kStrategyMinSum;
        } else if (strategy_name == "entropy") { strategy = kStrategyEntropy; }
        else if (strategy_name == "predefined") { strategy = kStrategyPredefined; }
        else if (strategy_name == "bruteforce" || strategy_name == "brute") {
          strategy = kStrategyBruteForce;
        } else {
          Napi::TypeError::New(env, "Wrong strategy : " + strategy_name)
              .ThrowAsJavaScriptException();
          return false;
        }
        png_options.filter_strategies.push_back(strategy);
      }
    }
  }

  // Automatically choose filter strategy using less good compression
  if (!GetBoolFromNumber(options, "auto_filter_strategy", png_options.auto_filter_strategy)) {
    return false;
  }

  // Use Zopfli deflate compression
  if (!GetBoolFromNumber(options, "use_zopfli", png_options.use_zopfli)) {
    return false;
  }

  // Zopfli number of iterations
  if (!GetInt(options, "num_iterations", png_options.num_iterations)) {
    return false;
  }

  // Zopfli number of iterations on images > 200 KiB
  if (!GetInt(options, "num_iterations_large", png_options.num_iterations_large)) {
    return false;
  }

  // Split chunk strategy: "none", "first", "last", "both".
  // Unused by zopflipng, kept for backwards compatibility.
  {
    const Napi::String name = Napi::String::New(env, "block_split_strategy");
    const bool hasStrategy = options.Has(name);
    if (env.IsExceptionPending()) {
      return false;
    }
    if (hasStrategy) {
      std::string strategy;
      if (!GetString(options, "block_split_strategy", strategy)) {
        return false;
      }
      if (strategy == "none") { png_options.block_split_strategy = 0; }
      else if (strategy == "first") { png_options.block_split_strategy = 1; }
      else if (strategy == "last") { png_options.block_split_strategy = 2; }
      else if (strategy == "both") { png_options.block_split_strategy = 3; }
      else {
        Napi::TypeError::New(env, "Wrong value for option 'block_split_strategy'")
            .ThrowAsJavaScriptException();
        return false;
      }
    }
  }

  return true;
}


Napi::Value PNGDeflate(const Napi::CallbackInfo& info) {
  const Napi::Env env = info.Env();
  if(info.Length() < 1 || !info[0].IsString()) {
    Napi::TypeError::New(env, "First argument must be a string").ThrowAsJavaScriptException();
    return env.Undefined();
  }
  std::string imageName(info[0].As<Napi::String>().Utf8Value().c_str());

  if(info.Length() < 2 || !info[1].IsString()) {
    Napi::TypeError::New(env, "Second argument must be a string").ThrowAsJavaScriptException();
    return env.Undefined();
  }
  std::string out_filename(info[1].As<Napi::String>().Utf8Value().c_str());

  ZopfliPNGOptions png_options;

  if(info.Length() >= 3 && info[2].IsObject()) {
    Napi::Object options = info[2].ToObject();
    if(!parseOptions(options, png_options)) return env.Undefined();
  }

  std::vector<unsigned char> image;
  unsigned w, h;
  std::vector<unsigned char> origpng;
  unsigned error;
  lodepng::State inputstate;
  std::vector<unsigned char> resultpng;

  error = lodepng::load_file(origpng, imageName);
  if (error) {
    fprintf(stderr, "Error loading %s: %s\n", imageName.c_str(), lodepng_error_text(error));
    return Napi::Number::New(env, error);
  }

  bool verbose = false;
  error = ZopfliPNGOptimize(origpng, png_options, verbose, &resultpng);

  if (error) {
    fprintf(stderr, "Decoding error %u: %s\n", error, lodepng_error_text(error));
  } else {
    // Verify result, check that the result causes no decoding errors
    error = lodepng::decode(image, w, h, inputstate, resultpng);
    if (error) {
      fprintf(stderr, "Error: verification of result failed.\n");
    } else {
      error = lodepng::save_file(resultpng, out_filename);
      if (error) {
        fprintf(stderr, "Error saving %s: %s\n", out_filename.c_str(), lodepng_error_text(error));
      }
    }
  }
  return Napi::Number::New(env, error);
}