/* window.Kit — the bits every game needs and none of them should own.
   Load after shared/storage.js. Classic script, no modules, so the games still
   open straight off the filesystem. */
(function(){
  "use strict";

  var mem = {};

  var store = {
    ok: true,
    /* Returns the parsed value, or null on a first run / unavailable storage.
       Falls back to memory so a game still plays through a session. */
    get: function(key){
      return Promise.resolve()
        .then(function(){ return window.storage.get(key); })
        .then(function(r){ return r ? JSON.parse(r.value) : null; })
        .catch(function(){ store.ok = false; return key in mem ? mem[key] : null; });
    },
    set: function(key, value){
      mem[key] = value;
      return Promise.resolve()
        .then(function(){ return window.storage.set(key, JSON.stringify(value)); })
        .catch(function(){ store.ok = false; });
    },
    del: function(key){
      delete mem[key];
      return Promise.resolve()
        .then(function(){ return window.storage.delete(key); })
        .catch(function(){ store.ok = false; });
    }
  };

  function ri(lo, hi){ return lo + Math.floor(Math.random() * (hi - lo + 1)); }
  function pick(a){ return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a){
    var x = a.slice(), i, j;
    for (i = x.length - 1; i > 0; i--){
      j = Math.floor(Math.random() * (i + 1));
      var t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }

  /* Debounce a save so a burst of taps writes once. */
  function debounce(fn, ms){
    var t = null;
    return function(){
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function(){ fn.apply(self, args); }, ms || 350);
    };
  }

  /* ---- sound effects: oscillators only, no audio files ---- */
  var actx = null;
  function audio(){
    /* Browsers want a user gesture before this works — call it from a tap. */
    try{
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended" || actx.state === "interrupted") actx.resume();
      return actx;
    }catch(e){ return null; }
  }
  function tone(freq, dur, when, type, vol){
    if (!Kit.sound.enabled) return;
    var a = audio(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || "triangle";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, a.currentTime + when);
    g.gain.exponentialRampToValueAtTime(vol || 0.16, a.currentTime + when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + when + dur);
    o.connect(g); g.connect(a.destination);
    o.start(a.currentTime + when);
    o.stop(a.currentTime + when + dur + 0.05);
  }

  /* ---- speech ---- */
  var voice = null;
  function pickVoice(){
    try{
      var vs = speechSynthesis.getVoices().filter(function(v){ return /^en/i.test(v.lang); });
      voice = vs.filter(function(v){ return /female|samantha|karen|moira|zira/i.test(v.name); })[0] || vs[0] || null;
    }catch(e){}
  }
  try{ pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }catch(e){}

  /* Clips: a game that loads shared/voice/clips.js gets those recordings instead
     of the device's voice, for any line they cover completely. They're made by
     _voice/make.py. */
  var CLIP_DIR = "";
  try{ CLIP_DIR = new URL("voice/", document.currentScript.src).href; }catch(e){}
  var clipCache = {}, clipOrder = [], playing = null;

  /* Must match key_of in _voice/make.py. */
  function clipKey(text){
    return text.toLowerCase().replace(/\u2019/g, "'").replace(/[^a-z' ]/g, " ").trim().replace(/ +/g, " ");
  }

  /* The clips that make up a line, longest first, or null if any of it isn't
     covered. Two clips only run together when the first was made to lead into a
     word ("Find..."), so a sentence is never pieced together word by word. */
  function findClips(text){
    var all = window.VoiceClips;
    if (!all || /[^A-Za-z\s.,!?:;'\u2019"\u2014\u2013-]/.test(text)) return null;
    var bits = text.match(/[A-Za-z'\u2019]+[^A-Za-z'\u2019]*/g) || [], out = [], i = 0, n, key;
    while (i < bits.length){
      for (n = bits.length; n > i; n--){
        key = clipKey(bits.slice(i, n).join(""));
        if (Object.prototype.hasOwnProperty.call(all, key)) break;
      }
      if (n === i) return null;
      var stop = /[.!?]/.test(bits[n - 1]), c = all[key];
      if (n < bits.length && !stop && !c[2]) return null;
      out.push({ url: CLIP_DIR + c[0] + "?v=" + c[1], gap: stop ? 0.22 : 0.02 });
      i = n;
    }
    return out.length ? out : null;
  }

  function loadClip(url, a){
    if (!clipCache[url]){
      clipCache[url] = fetch(url)
        .then(function(r){ if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(function(data){ return new Promise(function(yes, no){ a.decodeAudioData(data, yes, no); }); });
      clipCache[url].catch(function(){ delete clipCache[url]; });
      clipOrder.push(url);
      /* Decoded sound is ~30x bigger than the file, so only keep the last few. */
      if (clipOrder.length > 60) delete clipCache[clipOrder.shift()];
    }
    return clipCache[url];
  }

  function playClips(clips, orElse, onend){
    var a = audio(); if (!a) return orElse();
    /* Or an iPad with its mute switch on plays these silently. */
    try{ navigator.audioSession.type = "playback"; }catch(e){}
    var me = playing = { nodes: [] };
    var late = new Promise(function(yes, no){ setTimeout(no, 2000); });
    Promise.race([Promise.all(clips.map(function(c){ return loadClip(c.url, a); })), late]).then(function(bufs){
      if (playing !== me) return;
      var t = a.currentTime + 0.02;
      bufs.forEach(function(b, i){
        var s = a.createBufferSource();
        s.buffer = b; s.connect(a.destination); s.start(t);
        t += b.duration + clips[i].gap;
        me.nodes.push(s);
      });
      me.nodes[me.nodes.length - 1].onended = function(){
        if (playing !== me) return;
        playing = null;
        if (onend) onend();
      };
    }).catch(function(){
      /* Offline, too slow, or opened straight off the disk. Forget the clips, so a
         stuck download gets a fresh try next time. */
      clips.forEach(function(c){ delete clipCache[c.url]; });
      if (playing === me){ playing = null; orElse(); }
    });
    return me;
  }

  /* opts is optional: {onend, onboundary, onerror}. Returns something truthy, or
     null if nothing was spoken — a game reading a long text sentence by
     sentence chains on onend and must stop when it gets null back. Clips have
     their own pace, so rate and pitch only reach the device's voice. */
  function say(text, rate, pitch, opts){
    hush();
    if (!Kit.speech.enabled) return null;
    var clips = opts && opts.onboundary ? null : findClips(text);
    if (!clips) return sayBuiltIn(text, rate, pitch, opts);
    return playClips(clips, function(){ return sayBuiltIn(text, rate, pitch, opts); }, opts && opts.onend);
  }

  function sayBuiltIn(text, rate, pitch, opts){
    try{
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.rate = rate || 0.9;
      u.pitch = pitch || 1.05;
      if (voice) u.voice = voice;
      if (opts){
        if (opts.onend) u.onend = opts.onend;
        if (opts.onboundary) u.onboundary = opts.onboundary;
        if (opts.onerror) u.onerror = opts.onerror;
      }
      speechSynthesis.speak(u);
      return u;
    }catch(e){ return null; }
  }

  /* Shut up mid-sentence — leaving a screen, or the grown-ups panel opening. */
  function hush(){
    try{ speechSynthesis.cancel(); }catch(e){}
    var was = playing; playing = null;
    if (was) was.nodes.forEach(function(n){ try{ n.stop(); }catch(e){} });
  }

  var Kit = {
    store: store,
    ri: ri, pick: pick, shuffle: shuffle, debounce: debounce,
    /* Games mirror their own persisted settings onto these. */
    sound:  { enabled: true },
    speech: { enabled: true },
    audio: audio, tone: tone, say: say, hush: hush
  };

  window.Kit = Kit;
})();
