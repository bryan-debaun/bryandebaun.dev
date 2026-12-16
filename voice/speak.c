// Lumisona phonemes to speech: the one function the site calls. GPL-3.0-or-later, as part of eSpeak NG.
#include <emscripten.h>
#include <espeak-ng/speak_lib.h>
#include <stdlib.h>
#include <string.h>

static short *samples;
static int count, room;

static int collect(short *wave, int n, espeak_EVENT *events) {
  (void)events;
  if (!wave || n <= 0) return 0;
  if (count + n > room) {
    room = 2 * (count + n);
    short *grown = realloc(samples, room * sizeof(short));
    if (!grown) return 1; // stop
    samples = grown;
  }
  memcpy(samples + count, wave, n * sizeof(short));
  count += n;
  return 0;
}

// Loads the voice. Returns the sample rate, or 0 if it couldn't.
EMSCRIPTEN_KEEPALIVE int voice_open(int words_per_minute) {
  int rate = espeak_Initialize(AUDIO_OUTPUT_SYNCHRONOUS, 0, "/", espeakINITIALIZE_DONT_EXIT);
  if (rate <= 0 || espeak_SetVoiceByName("lumisona") != EE_OK) return 0;
  espeak_SetSynthCallback(collect);
  espeak_SetParameter(espeakRATE, words_per_minute, 0);
  return rate;
}

// Speaks text whose phonemes are in [[double brackets]]. Returns how many samples voice_samples() then holds.
EMSCRIPTEN_KEEPALIVE int voice_speak(const char *text) {
  count = 0;
  espeak_Synth(text, strlen(text) + 1, 0, POS_CHARACTER, 0, espeakCHARS_UTF8 | espeakPHONEMES, NULL, NULL);
  espeak_Synchronize();
  return count;
}

EMSCRIPTEN_KEEPALIVE const short *voice_samples(void) { return samples; }
