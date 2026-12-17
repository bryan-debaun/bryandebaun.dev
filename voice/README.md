# The Lumisona voice

`/lumisona` reads words aloud with [IMS Toucan](https://github.com/DigitalPhonetics/IMS-Toucan), a text-to-speech
model from the University of Stuttgart that can say any sound of the International Phonetic Alphabet, in the accents of
hundreds of languages.

- `convert.py` turns its models into files the site can run. Their numbers are stored at half precision, and the flow
  models' loops are left to the caller (`src/lib/lumisona/speak.ts`). Nothing else is changed.
- `model.json` lists the files and their checksums.
- `model/` holds the files. They're too big for the repo, so `pnpm voice:fetch` downloads them from the
  `lumisona-voice-1` release.

## Making the files again

Use Python 3.11, in a folder outside this one:

```sh
git clone https://github.com/DigitalPhonetics/IMS-Toucan && cd IMS-Toucan
git checkout 3cc2094d9c7123336eda7e299ac0bc90319ca9ff
pip install torch==2.4.1 "numpy<2" onnx==1.23.2 huggingface-hub==0.25.2 librosa matplotlib imageio scipy
python <this repo>/voice/convert.py
```

If the files change, upload them to a new release, then update its name in `scripts/fetch-voice.ts`.

## License

IMS Toucan and its models are under the Apache License 2.0, in `LICENSE`, and so are the files made from them.
