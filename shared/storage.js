/* window.storage — where the games keep progress — and window.Family, which
   gives each boy his own saves and carries them between devices.

   The games only ever see storage.get/set/delete (through Kit.store) and don't
   know whose save it is or that syncing exists.

   Until a family code is entered on a device, this is plain localStorage. After
   that, keys belong to whoever is picked on the menu. Every save still lands in
   localStorage first, and goes to the Worker in _sync/ in the background, so
   the games play the same with no internet.

   Under the "learning-games:" prefix:
     <key>              saves from before there was a family code
     kid:<id>:<key>     one boy's save
     sync:<id>:<key>    {rev, dirty, played} for that save
     device:<key>       never synced: facts about this computer, not about him
     family             {code, kids, at}
     player             who played last here (sessionStorage has this tab's pick)

   Two devices can disagree; the Worker keeps the one he played most recently.
   What this file has to prevent is an old open tab passing its old state off as
   recent play, so a save is refused, and the page reloaded, when the stored
   copy is no longer the one this page loaded. */
(function(){
  "use strict";
  if (window.storage) return;

  var prefix = "learning-games:";
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var URL_ = LOCAL ? "http://localhost:8790" : "https://learning-games-sync.adamcharlton.dev";

  var ok = true;
  try {
    localStorage.setItem(prefix + "probe", "1");
    localStorage.removeItem(prefix + "probe");
  } catch (e) {
    ok = false; /* private browsing, blocked cookies */
  }

  function raw(k){ return ok ? localStorage.getItem(prefix + k) : null; }
  function put(k, v){ localStorage.setItem(prefix + k, v); }
  function drop(k){ localStorage.removeItem(prefix + k); }
  function json(k){ try { return JSON.parse(raw(k)); } catch (e) { return null; } }
  function names(start){
    var out = [];
    for (var i = 0; ok && i < localStorage.length; i++){
      var k = localStorage.key(i);
      if (k.indexOf(prefix + start) === 0) out.push(k.slice(prefix.length));
    }
    return out;
  }

  var family = json("family");
  function hasKid(id){ return !!family && family.kids.some(function(k){ return k.id === id; }); }
  function tabPick(){
    try { return sessionStorage.getItem(prefix + "player"); } catch (e) { return null; }
  }
  function currentPlayer(){
    var id = tabPick() || raw("player");
    return hasKid(id) ? id : null;
  }

  /* Fixed for the life of the page: a brother picked in another tab must not
     redirect this game's saves. */
  var kid = currentPlayer();

  /* A game opened from a bookmark with nobody picked: go and ask. */
  if (family && family.kids.length && !kid && /\/games\/[^\/]+\//.test(location.pathname)){
    location.replace("../../");
  }

  /* ---- is anyone actually playing? ----
     Games save on timers and on the way out, even when nobody has touched them.
     Those saves must not count as play. */
  var IDLE = 5 * 60000;
  var touched = 0;       // last tap or key in this page
  var leaving = false;
  ["pointerdown", "click", "keydown"].forEach(function(type){
    window.addEventListener(type, function(){
      touched = Date.now();
      /* Laptop woken with a game still open: catch up before he gets far. */
      if (family && touched - tried > IDLE) sync();
    }, true);
  });

  /* ---- this page's saves ---- */
  var known = {};        // key -> the stored text this page loaded or last wrote
  var staleWhenSeen = false;

  function saveKey(key){ return "kid:" + kid + ":" + key; }
  function meta(id, key){ return json("sync:" + id + ":" + key) || { rev:0, dirty:false, played:0 }; }
  function setMeta(id, key, m){ put("sync:" + id + ":" + key, JSON.stringify(m)); }

  function reloadSoon(){
    if (leaving) return;
    if (document.hidden) staleWhenSeen = true;
    else location.reload();
  }
  function changedUnderneath(){
    return Object.keys(known).some(function(key){ return raw(saveKey(key)) !== known[key]; });
  }

  function write(key, text){
    if (Date.now() - touched > IDLE) return;
    var k = saveKey(key);
    if (key in known && raw(k) !== known[key]){ reloadSoon(); return; }
    if (raw(k) === text) return;
    put(k, text);
    known[key] = text;
    var m = meta(kid, key);
    m.dirty = true; m.played = touched;
    setMeta(kid, key, m);
    schedule(4000);
  }

  /* ---- syncing ---- */
  var tried = 0;         // when the last sync started
  var busy = null, timer = null, problem = "";
  var watchers = [];
  function changed(){ watchers.forEach(function(fn){ fn(); }); }

  function schedule(ms){
    if (!family || timer) return;
    timer = setTimeout(function(){ timer = null; sync(); }, Math.max(ms, tried + 10000 - Date.now()));
  }

  function call(method, path, code, body, keepalive){
    var stop = new AbortController();
    var t = setTimeout(function(){ stop.abort(); }, 15000);
    return fetch(URL_ + path, {
      method: method, keepalive: !!keepalive, signal: stop.signal, cache: "no-store",
      headers: { "Authorization": "Bearer " + code, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function(r){
      if (r.ok) return r.json();
      throw new Error(r.status === 401 ? "code" : "server");
    }, function(){ throw new Error("offline"); })
      .finally(function(){ clearTimeout(t); });
  }

  /* Everything this device has to say, and the exact text it is saying. */
  function outgoing(){
    var body = { now: Date.now(), have: {}, changes: [] }, sent = {};
    names("sync:").forEach(function(k){
      var p = k.split(":"), id = p[1], key = p.slice(2).join(":"), m = meta(id, key);
      var value = raw("kid:" + id + ":" + key);
      if (value === null) return;      // lost here, so let the server send it again
      body.have[id + "/" + key] = m.rev;
      if (m.dirty && hasKid(id)){
        sent[id + "/" + key] = value;
        body.changes.push({ kid:id, key:key, value:value, base:m.rev, played:m.played });
      }
    });
    return { body: body, sent: sent };
  }

  function incoming(res, sent){
    var stale = false;
    res.saves.forEach(function(s){
      var k = "kid:" + s.kid + ":" + s.key, mine = sent[s.kid + "/" + s.key];
      var m = meta(s.kid, s.key);
      m.rev = s.rev;
      if (s.value === mine){
        m.dirty = raw(k) !== mine;     // he may have played on while it was sending
      } else {
        /* Played more recently somewhere else. This also drops anything done
           here while the request was in flight, a few seconds at most, because
           it was built on the older save. */
        put(k, s.value);
        m.dirty = false;
        if (s.kid === kid && s.key in known && known[s.key] !== s.value) stale = true;
      }
      setMeta(s.kid, s.key, m);
      delete sent[s.kid + "/" + s.key];
    });
    /* Sent, and the server already had exactly that. */
    Object.keys(sent).forEach(function(id){
      var i = id.indexOf("/"), who = id.slice(0, i), key = id.slice(i + 1), m = meta(who, key);
      m.dirty = raw("kid:" + who + ":" + key) !== sent[id];
      setMeta(who, key, m);
    });
    return stale;
  }

  function remember(code, kids){
    family = { code: code, kids: kids, at: Date.now() };
    put("family", JSON.stringify(family));
  }

  function sync(){
    if (!family) return Promise.resolve();
    if (busy) return busy;
    tried = Date.now();
    var out = outgoing(), code = family.code;
    busy = call("POST", "/sync", code, out.body).then(function(res){
      if (!family || family.code !== code) return;   // disconnected meanwhile
      problem = "";
      var stale = incoming(res, out.sent);
      remember(code, res.kids);
      if (stale) reloadSoon();
      else if (Family.waiting()) schedule(4000);
    }, function(e){
      problem = e.message;
      if (problem !== "code") schedule(30000);
    }).then(function(){ busy = null; changed(); });
    return busy;
  }

  /* On the way out there's no waiting for a reply; whatever doesn't make it is
     still marked dirty and goes with the next page he opens. */
  function flush(){
    if (!family || problem === "code") return;
    var out = outgoing();
    if (out.body.changes.length)
      call("POST", "/sync", family.code, out.body, true).catch(function(){});
  }

  function wake(){
    if (staleWhenSeen || changedUnderneath()){ location.reload(); return; }
    sync();
  }

  window.addEventListener("beforeunload", function(){ leaving = true; });
  window.addEventListener("pagehide", flush);
  window.addEventListener("online", function(){ sync(); });
  document.addEventListener("visibilitychange", function(){
    if (!family) return;
    if (document.hidden) flush(); else if (!leaving) wake();
  });
  window.addEventListener("pageshow", function(e){
    leaving = false;
    if (!e.persisted || !family) return;
    if (currentPlayer() !== kid) location.reload(); else wake();
  });

  /* A game's first read waits a moment for news from his other devices. */
  var first = family ? Promise.race([
    sync(), new Promise(function(done){ setTimeout(done, 2500); })
  ]) : Promise.resolve();

  /* ---- what the games use ---- */
  function blocked(){ return Promise.reject(new Error("storage unavailable")); }
  function isHis(key){ return kid && key.indexOf("device:") !== 0; }

  window.storage = {
    get: function(key){
      if (!ok) return blocked();
      if (!isHis(key)){
        var v = raw(key);
        return Promise.resolve(v === null ? null : { value: v });
      }
      return first.then(function(){
        var v = known[key] = raw(saveKey(key));
        return v === null ? null : { value: v };
      });
    },
    set: function(key, value){
      if (!ok) return blocked();
      if (isHis(key)) write(key, String(value)); else put(key, String(value));
      return Promise.resolve();
    },
    /* "null" rather than nothing: an erase has to reach the other devices too,
       and Kit.store reads it back as null, the same as a first run. */
    delete: function(key){
      if (!ok) return blocked();
      if (isHis(key)) write(key, "null"); else drop(key);
      return Promise.resolve();
    }
  };

  /* ---- what the menu uses ---- */
  var OURS = /^(kid:|sync:|device:|family$|player$|old-progress$|probe$)/;

  var Family = window.Family = {
    ok: ok,
    connected: function(){ return !!family; },
    kids: function(){ return family ? family.kids.slice() : []; },
    code: function(){ return family ? family.code : ""; },
    lastSync: function(){ return family ? family.at : 0; },
    /* "", "offline", "server" or "code" (the code was changed) */
    problem: function(){ return problem; },
    waiting: function(){
      return names("sync:").filter(function(k){ return (json(k) || {}).dirty; }).length;
    },
    onChange: function(fn){ watchers.push(fn); },
    sync: sync,

    /* This tab's pick; a new tab asks again, since brothers share computers. */
    player: function(){ var id = tabPick(); return hasKid(id) ? id : null; },
    choose: function(id){
      kid = id; known = {};
      put("player", id);
      try { sessionStorage.setItem(prefix + "player", id); } catch (e) {}
      changed();
    },

    /* The Worker ignores case, spaces and dashes, and treats O/0 and I/L/1 as
       the same. The code is kept as typed, so the panel shows it that way. */
    sameCode: function(a, b){
      function tidy(code){
        return String(code || "").toUpperCase().replace(/[^0-9A-Z]/g, "")
          .replace(/O/g, "0").replace(/[IL]/g, "1");
      }
      return tidy(a) === tidy(b);
    },
    /* Rejects with "code", "offline" or "server". */
    connect: function(code){
      code = String(code || "").replace(/[^\x21-\x7e]/g, "");   // it travels in a header
      if (!ok) return Promise.reject(new Error("blocked"));
      return call("POST", "/sync", code, { now: Date.now(), have: {}, changes: [] }).then(function(res){
        remember(code, res.kids);
        problem = "";
        /* Entering a changed code on a device that was already set up: anything
           not sent yet has to go before the server's copies come in. */
        return Promise.resolve(busy).then(sync);
      });
    },
    saveKid: function(k){
      k = { id: k.id || Array.from(crypto.getRandomValues(new Uint8Array(6)), function(b){
              return ("0" + b.toString(16)).slice(-2); }).join(""),
            name: k.name, emoji: k.emoji };
      return call("PUT", "/kids", family.code, k).then(function(res){
        remember(family.code, res.kids); changed(); return k.id;
      });
    },
    /* Takes both boys' saves off this device. The server's copies stay. */
    disconnect: function(){
      names("kid:").concat(names("sync:"), ["family", "player"]).forEach(drop);
      try { sessionStorage.removeItem(prefix + "player"); } catch (e) {}
      family = null; kid = null; problem = "";
      changed();
    },

    /* Progress made here before there was a code: whose is it? The originals
       stay put, so a wrong answer loses nothing. */
    oldProgress: function(){
      return !!family && !raw("old-progress") &&
        names("").some(function(k){ return !OURS.test(k); });
    },
    /* id null means nobody's. Games he already has progress in are left alone. */
    giveOldProgress: function(id){
      if (id) names("").forEach(function(k){
        if (OURS.test(k) || raw("kid:" + id + ":" + k) !== null) return;
        put("kid:" + id + ":" + k, raw(k));
        setMeta(id, k, { rev:0, dirty:true, played:Date.now() });
      });
      put("old-progress", id || "none");
      changed();
      return sync();
    }
  };
})();
