# The Lumisona voice

The speech behind the Listen button on `/lumisona`: [eSpeak NG](https://github.com/espeak-ng/espeak-ng) with one voice, which knows only Lumisona's sounds.

**This folder is licensed under the [GPL 3.0](COPYING) or later**, because it's built from eSpeak NG. The rest of the repo is [MIT](../LICENSE). It lives here rather than in the `@bryandebaun/lumisona` package so that the package can stay MIT.

| File | What it is |
| --- | --- |
| `ph_lumisona` | The sounds. Most borrow eSpeak NG's own; `kʼ` and `ʈʂ` use its recordings. |
| `make-sounds.py` | Makes the two sounds eSpeak NG has no recording of: the click `ǀ`, and `ʄ`, a g with the breath drawn in. |
| `lumisona` | The voice: its pitch, and that it has tones. |
| `speak.c` | The functions the site calls. |
| `Dockerfile` | Builds `engine.mjs`. It pins the exact eSpeak NG source. |
| `engine.mjs` | The result, WebAssembly and data included. Generated: don't edit it. |

After changing a sound, rebuild from the repo root (needs Docker) and commit `engine.mjs`:

```sh
pnpm voice:build
```

To replace a generated sound with a recording, save it as 22,050 Hz 16-bit mono WAV and copy it over the made one in the Dockerfile.
