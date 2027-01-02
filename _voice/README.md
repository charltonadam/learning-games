# The voice clips

The words and phrases in word-train and sight-speedway are spoken by clips in
`shared/voice/`, made on this computer with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)
(free, Apache 2.0, voice: Heart). No account, and nothing is sent anywhere.

## After adding words or phrases

Words are read out of the two games' own lists. Anything else a game says goes in
`phrases.txt`. Then:

```bash
_voice/.cache/venv/Scripts/python _voice/make.py
```

It only makes what's new or changed, and removes clips nothing uses. It names any clip that
fails its checks. Commit `shared/voice/` and `made.json` along with the words.

To hear them, run `python -m http.server 8777` from the repo root and open
http://localhost:8777/_voice/listen.html

## When one sounds wrong

1. `make.py --show | grep "^van "` shows the sounds it was given. If those are wrong, put the
   right ones in `SAY` in `make.py` and run it again.
2. Still wrong? Save a recording of yourself as `_voice/recorded/van.mp3` and run it again.
   It's used instead of the made one. Trim the silence off both ends.

## Setting up on a new computer

Python 3.10+. About 500 MB, all in `_voice/.cache/`, which git ignores.

```bash
python -m venv _voice/.cache/venv
_voice/.cache/venv/Scripts/python -m pip install -r _voice/requirements.txt
_voice/.cache/venv/Scripts/python -m pip install --no-deps misaki==0.7.4
cd _voice/.cache
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin
```
