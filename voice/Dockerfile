# Builds engine.mjs: eSpeak NG with only the Lumisona voice, as one JavaScript file with the WebAssembly inside.
#   docker build --output . voice        (from the repo root: --output voice voice)
FROM emscripten/emsdk:4.0.10 AS build
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends ninja-build >/dev/null
# The exact source, so anyone can rebuild what's published here (GPL-3.0, section 6).
ARG ESPEAK=fe4ad0aa63a91d1ba3b90bb634e6aead00cd8aba
RUN git init -q /src && cd /src && git remote add origin https://github.com/espeak-ng/espeak-ng \
 && git fetch -q --depth 1 origin $ESPEAK && git checkout -q FETCH_HEAD
WORKDIR /src
COPY make-sounds.py ph_lumisona lumisona speak.c /voice/
# Only the shared base sounds and Lumisona's own, instead of every language's.
RUN mkdir phsource/lumisona && python3 /voice/make-sounds.py phsource/lumisona && cp /voice/ph_lumisona phsource/ \
 && sed -i '/^phonemetable consonants base1/,$d' phsource/phonemes \
 && printf 'phonemetable lumisona base1\ninclude ph_lumisona\n' >> phsource/phonemes
ENV OPTIONS="-G Ninja -DCMAKE_BUILD_TYPE=Release -DUSE_ASYNC=OFF -DUSE_MBROLA=OFF -DUSE_LIBSONIC=OFF -DUSE_LIBPCAUDIO=OFF -DUSE_SPEECHPLAYER=OFF"
# A native build first: it's the tool that compiles the voice's data.
RUN cmake $OPTIONS -B native >/dev/null && cmake --build native --target espeak-ng-bin 2>&1 | tail -3
ENV ESPEAK_DATA_PATH=/data
RUN mkdir -p /data/espeak-ng-data/lang /data/phsource && cp /voice/lumisona /data/espeak-ng-data/lang/ \
 && cp phsource/intonation /data/phsource/ \
 && native/src/espeak-ng --compile-intonations && native/src/espeak-ng --compile-phonemes=/src/phsource \
 && test -s /data/espeak-ng-data/intonations && test -s /data/espeak-ng-data/phontab
# Only phonemes are ever spoken, but the engine won't load a voice without a dictionary, so this one is empty.
RUN mkdir /dict && cd /dict && echo > lumisona_list && printf '.group a\n a a\n' > lumisona_rules \
 && /src/native/src/espeak-ng --compile=lumisona && test -s /data/espeak-ng-data/lumisona_dict \
 && rm -f /data/espeak-ng-data/phondata-manifest
RUN emcmake cmake $OPTIONS -DNativeBuild_DIR=/src/native/src -B wasm >/dev/null && cmake --build wasm --target espeak-ng 2>&1 | tail -3 \
 && mkdir /out && emcc -O3 -Isrc/include /voice/speak.c $(find wasm -name 'lib*.a') -o /out/engine.mjs \
      -sMODULARIZE -sEXPORT_ES6 -sSINGLE_FILE -sENVIRONMENT=web -sALLOW_MEMORY_GROWTH -sFILESYSTEM=1 -sEXIT_RUNTIME=0 \
      -sEXPORTED_RUNTIME_METHODS=ccall,HEAP16 --embed-file /data/espeak-ng-data@/espeak-ng-data && ls -la /out
# It looks for its own folder, which a single file has no use for and a bundler reads as a missing import.
RUN sed -i 's/try{scriptDirectory=new URL(".",_scriptName).href}catch{}//' /out/engine.mjs && ! grep -q 'new URL("."' /out/engine.mjs
FROM scratch
COPY --from=build /out/engine.mjs /
