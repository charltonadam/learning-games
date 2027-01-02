"""Make the spoken clips in shared/voice/ with Kokoro, on this computer.

    _voice/.cache/venv/Scripts/python _voice/make.py          make what's new or changed
    ... make.py --show                                        list how each word will be said
    ... make.py --redo van fan                                make these again

Words come straight out of the games' own lists (see game_words), other lines from
phrases.txt. A word said wrong: put its sounds in SAY. A word Kokoro can't get
right: save your own recording as _voice/recorded/<word>.mp3 and it's used instead.
README.md covers setup.
"""
import hashlib
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CACHE = HERE / ".cache"
OUT = ROOT / "shared" / "voice"
RECORDED = HERE / "recorded"
MADE = HERE / "made.json"
RATE = 24000
VOICE = "af_heart"
SPEED = 0.85
RECIPE = "1"   # change this to have every clip made again

# Words the dictionary doesn't have, or says some other way than we teach them.
SAY = {
    "a": "ə", "the": "ðə", "I": "ˈI",
    "that's": "ðæts", "what's": "wˌʌts",
    "words": "wˈɜɹdz", "says": "sˈɛz", "letters": "lˈɛɾəɹz", "changes": "ʧˈAnʤᵻz",
    "ones": "wˈʌnz", "gets": "ɡˈɛts",
}

# Each clip is cut out of a longer line. Given a short word on its own, Kokoro puts
# a loud grunt in front of it ("uh-sick"). The cut has to land in real silence and
# leave the word whole, or the next lead is tried.
LEADS = ["hˈɪɹ ɪz ðə wˈɜɹd. ", "ðə wˈɜɹd ɪz: ", "nˈW sˈA ðə wˈɜɹd. ", "ɹˈɛdi? "]
TAILS = [": pˈɪɡ.", ", tˈɛn.", ". pˈɪɡ."]   # what follows a line ending in "..."
QUIET = 0.01    # the gap, against the loudest part (-40 dB)
# How much hiss a first or last sound must have, or it has been cut off.
HISS = {"s": 0.6, "ʃ": 0.6, "ʧ": 0.6, "f": 0.5, "θ": 0.25}


# ---------------- what to say ----------------

def js_strings(html, name):
    start = html.index(f"const {name} = (")
    return "".join(re.findall(r'"([^"]*)"', html[start:html.index(");", start)]))


def game_words():
    wt = (ROOT / "games/word-train/index.html").read_text(encoding="utf-8")
    ss = (ROOT / "games/sight-speedway/index.html").read_text(encoding="utf-8")
    words = js_strings(wt, "WORDS3").split() + js_strings(wt, "WORDS4").split()
    for name in ("MAIN", "PAIRS"):
        words += [w.split()[0] for w in js_strings(ss, name).split("|")]
    return sorted(set(words), key=str.lower)


def key_of(text):
    """Must match clipKey in shared/kit.js."""
    return " ".join(re.sub(r"[^a-z' ]", " ", text.lower().replace("’", "'")).split())


class Dictionary:
    def __init__(self):
        gold = next(CACHE.glob("venv/**/misaki/data/us_gold.json"))
        silver = gold.with_name("us_silver.json")   # less carefully checked
        self.says = {**json.loads(silver.read_text(encoding="utf-8")),
                     **json.loads(gold.read_text(encoding="utf-8"))}

    def word(self, w, alone=False):
        ph = SAY.get(w) or self.says.get(w) or SAY.get(w.lower()) or self.says.get(w.lower())
        if isinstance(ph, dict):
            ph = ph["DEFAULT"]
        if not ph:
            sys.exit(f"Don't know how to say {w!r}. Add its sounds to SAY in make.py.")
        if alone and w not in SAY and "ˈ" not in ph:   # said on its own, so say it fully
            ph = re.sub("([æɑɔəɛɜɪiuʊʌAIOWY])", r"ˈ\1", ph.replace("ˌ", ""), count=1)
        return ph

    def line(self, text):
        out = []
        for w, ipa, mark in re.findall(r"([A-Za-z']+)(?:/([^/]+)/)?([.,!?:]*)", text):
            out.append((ipa or self.word(w)) + mark)
        return " ".join(out)


def jobs():
    """key -> (sounds, joins on to the next word)"""
    d, todo = Dictionary(), {}
    for line in (HERE / "phrases.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            joins = line.endswith("...")
            plain = line.removesuffix("...")
            todo[key_of(re.sub("/[^/]+/", "", plain))] = (d.line(plain), joins)
    for w in game_words():
        todo[key_of(w)] = (d.word(w, alone=True) + ".", False)
    return todo


# ---------------- making a clip ----------------

def level(x, hop=240):
    n = len(x) // hop
    return np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1))


def quietest(loud, a, b):
    at = a + int(np.argmin(loud[a:b + 1]))
    return at * 240, loud[at] / loud.max()


def tidy(x):
    """Trim silence, leave a little air, soften the edges, even the loudness."""
    hop = 120
    loud = np.flatnonzero(level(x, hop) > level(x, hop).max() * 0.015)
    a = max(0, loud[0] * hop - 480)
    b = min(len(x), (loud[-1] + 1) * hop + 960)
    x = x[a:b].copy()
    f = 120
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    x *= 0.12 / np.sqrt((x ** 2).mean())
    return x * min(1, 0.95 / np.abs(x).max())


def hiss(x):
    """The most any 20 ms of this is made of high, noisy sound."""
    best = 0
    for i in range(0, len(x) - 480, 240):
        s = np.abs(np.fft.rfft(x[i:i + 480] * np.hanning(480))) ** 2
        if s.sum() > 0.01:
            best = max(best, s[50:].sum() / s.sum())
    return best


def problems(x, ph, gap, expect):
    sounds = re.sub("[ˈˌ.!?,: ]", "", ph)
    bad = []
    if gap >= QUIET:
        bad.append("no silence to cut in")
    if len(x) / RATE < max(0.15, expect * 0.6):
        bad.append(f"only {len(x) / RATE:.2f}s, expected {expect:.2f}")
    if hiss(x[:3600]) < HISS.get(sounds[0], 0):
        bad.append(f"first sound weak ({hiss(x[:3600]):.2f})")
    if hiss(x[-6000:]) < HISS.get(sounds[-1], 0):
        bad.append(f"last sound weak ({hiss(x[-6000:]):.2f})")
    return bad


def speak(k, ph, joins):
    best = None
    for n, lead in enumerate(LEADS):
        for tail in (TAILS if joins else [""]):
            audio, _, marks = k.create_timed(lead + ph + tail, VOICE, SPEED, is_phonemes=True)
            loud = level(audio)
            end = len(lead) - 2                      # the mark that ends the lead
            assert marks[end].phoneme == lead[-2]
            first = marks[end + 2]
            # From the lead's last sound to partway into the first sound. No further,
            # or a tiny word like "a" gets skipped.
            a, gap = quietest(loud, int(marks[end].start * 100),
                              int((first.start + first.end) * 50))
            b = len(audio)
            last = marks[len(lead) + len(ph) - 1]
            if joins:
                nxt = marks[len(lead) + len(ph) + 2]
                b, gap2 = quietest(loud, int(last.end * 100), int((nxt.start + nxt.end) * 50))
                gap = max(gap, gap2)
            x = tidy(audio[a:b])
            # The model lets the last sound run on into silence, so don't count all of it.
            bad = problems(x, ph, gap, min(last.end, last.start + 0.1) - first.start)
            if best is None or len(bad) < len(best[1]):
                best = (x, bad)
            if not bad:
                return best
    return best


def mp3(x):
    import lameenc
    e = lameenc.Encoder()
    e.set_bit_rate(48)
    e.set_in_sample_rate(RATE)
    e.set_channels(1)
    e.set_quality(2)
    e.silence()
    return bytes(e.encode((x * 32767).astype("<i2").tobytes()) + e.flush())


def load():
    import onnxruntime as rt
    from kokoro_onnx import Kokoro
    o = rt.SessionOptions()
    o.intra_op_num_threads = 2
    sess = rt.InferenceSession(str(CACHE / "kokoro-v1.0.onnx"), o,
                               providers=["CPUExecutionProvider"])
    return Kokoro.from_session(sess, str(CACHE / "voices-v1.0.bin"))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    todo = jobs()
    if "--show" in sys.argv:
        print("\n".join(f"{k} = {ph}" for k, (ph, _) in todo.items()))
        return
    redo = {key_of(w) for w in sys.argv[2:]} if "--redo" in sys.argv else set()

    OUT.mkdir(exist_ok=True)
    made = json.loads(MADE.read_text(encoding="utf-8")) if MADE.exists() else {}
    files = {key: key.replace("'", "").replace(" ", "-") + ".mp3" for key in todo}
    assert len(set(files.values())) == len(files), "two clips want the same file name"
    sig, need = {}, []
    for key, (ph, joins) in todo.items():
        own = RECORDED / files[key]
        if own.exists():
            data = own.read_bytes()
            sig[key] = "recorded " + hashlib.sha1(data).hexdigest()[:8]
            (OUT / files[key]).write_bytes(data)
            continue
        sig[key] = f"{RECIPE} {VOICE} {SPEED} {ph}{'...' if joins else ''}"
        if key in redo or made.get(key) != sig[key] or not (OUT / files[key]).exists():
            need.append(key)

    if need:
        k = load()
        with ThreadPoolExecutor(8) as pool:
            for key, (x, bad) in zip(need, pool.map(lambda n: speak(k, *todo[n]), need)):
                (OUT / files[key]).write_bytes(mp3(x))
                if bad:
                    print(f"LISTEN TO {key!r}: {'; '.join(bad)}")

    for old in OUT.glob("*.mp3"):
        if old.name not in files.values():
            old.unlink()
    MADE.write_text(json.dumps(sig, ensure_ascii=False, indent=0, sort_keys=True) + "\n",
                    encoding="utf-8", newline="\n")
    # Each clip's version goes in its address, so a changed one is never played stale.
    clips = {key: [files[key], hashlib.sha1((OUT / files[key]).read_bytes()).hexdigest()[:6],
                   int(todo[key][1])] for key in sorted(files)}
    (OUT / "clips.js").write_text(
        "/* Made by _voice/make.py, don't edit. What's said -> [file, version, 1 if a word follows]. */\n"
        "window.VoiceClips = {\n" + ",\n".join(f"{json.dumps(k)}:{json.dumps(v)}" for k, v in clips.items()) + "\n};\n",
        encoding="utf-8", newline="\n")
    total = sum((OUT / f).stat().st_size for f in files.values())
    print(f"{len(need)} made, {len(files)} clips in all, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
