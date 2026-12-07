/* Modern Waveform v0.4.13 — Spicetify extension. No audio capture, credential handling, or third-party server. */
(() => {
  "use strict";
  const key = "mono-waveform:v1";
  if (window[key]) return;
  window[key] = true;
  const svgNS = "http://www.w3.org/2000/svg";
  const count = 540;
  const sweepMs = 500, riseMs = 300, revealMs = sweepMs + riseMs, closeMs = 360;
  const railSelector = '.playback-bar :is([data-testid="progress-bar"],.x-progressBar-progressBar,.progress-bar)';
  const nativeControl = '[role="slider"],input[type="range"],.x-progressBar-sliderArea,.x-progressBar-foregroundWrapper';
  const knownPaint = '.x-progressBar-progressBarBg,.x-progressBar-background,.x-progressBar-fillColor';
  const wrapperSelector = '.playback-bar';
  const S = () => window.Spicetify;
  const knownTrack = /^spotify:(track:[A-Za-z0-9]{22}|local:.+)$/;
  const safe = (read) => { try { return read(); } catch { return undefined; } };
  function trackLink(href) {
    if (typeof href !== "string") return "";
    if (knownTrack.test(href)) return href;
    const match = /^(?:https:\/\/open\.spotify\.com)?(?:\/intl-[a-z-]+)?\/track\/([A-Za-z0-9]{22})(?:[?#/]|$)/i.exec(href);
    return match ? "spotify:track:" + match[1] : "";
  }
  function uri() {
    const item = safe(() => S()?.Player?.data?.item);
    const raw = item?.uri;
    if (typeof raw === "string" && /^spotify:(episode|ad|chapter|audiobook):/.test(raw)) return "";
    const fromPlayer = trackLink(raw);
    if (fromPlayer) return fromPlayer;
    const link = document.querySelector([
      '[data-testid="context-item-link"][href*="/track/"]',
      '[data-testid="now-playing-widget"] a[href*="/track/"]',
      '.main-nowPlayingBar-left a[href*="/track/"]'
    ].join(","));
    return trackLink(link?.getAttribute("href"));
  }
  function clockValue(text) {
    const clean = (text ?? "").replace(/[\u200e\u200f\u061c]/g, "").trim();
    if (!/^(?:\d+:)?\d{1,3}:[0-5]\d$/.test(clean)) return undefined;
    return clean.split(":").reduce((n, part) => n * 60 + Number(part), 0) * 1000;
  }
  function timing() {
    const player = S()?.Player;
    let duration = safe(() => player?.getDuration?.());
    let pos = safe(() => player?.getProgress?.());
    const row = document.querySelector(".playback-bar");
    const times = row?.querySelectorAll("time");
    if (!(Number.isFinite(duration) && duration > 0)) {
      duration = clockValue((row?.querySelector('[data-testid="playback-duration"],.playback-bar__progress-time-elapsed + .playback-bar__progress-time,.playback-bar__progress-time:last-child') ?? times?.[times.length - 1])?.textContent);
    }
    if (!Number.isFinite(pos) || pos < 0) {
      pos = clockValue((row?.querySelector('[data-testid="playback-position"],.playback-bar__progress-time-elapsed,.playback-bar__progress-time:first-child') ?? times?.[0])?.textContent);
    }
    return {duration, pos};
  }
  let rail, wrapper, overlay, stops = [], wavePath, lastKey = "";
  const analysis = new Map();
  let retryAfter = 0;
  function fromSpotify(payload, duration) {
    // Geometry stays on the analysis timeline. Spotify may show a shorter
    // playback duration when playing; that only affects the progress boundary.
    const analysisLength = Number(payload?.track?.duration);
    const hasAnalysisEnd = Number.isFinite(analysisLength) && analysisLength > 0;
    const total = hasAnalysisEnd ? analysisLength : duration / 1000;
    const endTime = total;
    const raw = payload?.segments;
    if (!Array.isArray(raw) || !raw.length || raw.length > 24000) throw new Error("Spotify returned no usable segment list");
    const segments = [];
    for (const v of raw) {
      const {start, duration: len, loudness_start: lo, loudness_max: hi, loudness_max_time: rise} = v ?? {};
      if (![start,lo,hi].every(Number.isFinite) || start < 0 || start >= endTime) continue;
      segments.push({start, len, lo, hi, rise, end:v.loudness_end});
    }
    segments.sort((a,b) => a.start-b.start);
    if (!segments.length) throw new Error("Spotify segments contain no usable levels");
    for (let i=0; i<segments.length; i++) {
      const current = segments[i], next = segments[i+1];
      const available = (next?.start ?? (hasAnalysisEnd ? analysisLength : Infinity)) - current.start;
      current.len = Number.isFinite(current.len) && current.len > 0 ? Math.min(available,current.len) : Number.isFinite(available) ? available : 0;
      current.rise = Number.isFinite(current.rise) ? Math.max(0,Math.min(current.len,current.rise)) : current.len * .5;
      current.end = Number.isFinite(current.end) ? current.end : next?.lo ?? current.lo;
    }
    const amplitude = (value) => 10 ** (Math.min(0, value) / 20);
    const step = total / count;
    const samples = Array.from({length:count}, () => ({energy:0,frames:0,peak:0}));
    for (const seg of segments) {
      if (seg.start >= endTime) break;
      const {start,len,lo,hi,rise,end} = seg;
      const levelAt = (t) => t <= rise && rise > 0
        ? lo + (hi - lo) * (t / rise)
        : hi + (end - hi) * ((t - rise) / Math.max(.00001, len - rise));
      const last = Math.min(count-1, Math.floor(Math.min(endTime, start+len) / step));
      for (let i = Math.floor(start / step); i <= last; i++) {
        const a = Math.max(0, i * step - start), b = Math.min(len, endTime - start, (i+1) * step - start);
        if (b <= a) continue;
        const bin = samples[i];
        const average = amplitude(levelAt((a+b)/2));
        bin.energy += average ** 2 * (b-a);
        bin.frames += b-a;
        bin.peak = Math.max(bin.peak, amplitude(Math.max(levelAt(a), levelAt(b), a <= rise && rise <= b ? hi : -160)));
      }
    }
    if (!samples.some(bin => bin.frames > 0)) throw new Error("Spotify returned no measured time ranges");
    return samples;
  }
  function providerEntry(id, duration) {
    const match = /^spotify:track:([A-Za-z0-9]{22})$/.exec(id);
    if (!match) return null;
    const previous = analysis.get(id);
    if (previous && previous.until > Date.now()) return previous;
    if (Date.now() < retryAfter) return {reason:"Spotify analysis temporarily paused"};
    if (!S()?.CosmosAsync?.get) return {reason:"Spotify client analysis interface not available"};
    const entry = { state:"loading", duration, until:Infinity, samples:null };
    analysis.set(id,entry);
    if (analysis.size > 40) analysis.delete(analysis.keys().next().value);
    let timeout;
    Promise.race([
      Promise.resolve().then(() => S().CosmosAsync.get("https://spclient.wg.spotify.com/audio-attributes/v1/audio-analysis/" + match[1] + "?format=json")),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("timeout")), 6000); })
    ]).then(response => {
      const status = Number(response?.status ?? response?.statusCode ?? response?.error?.status);
      if (status >= 400) throw Object.assign(new Error("unavailable"), {status});
      let payload = response?.body ?? response?.data ?? response;
      if (typeof payload === "string") {
        try { payload = JSON.parse(payload); }
        catch { entry.reason = "Spotify returned a non-JSON response"; return; }
      }
      try { entry.samples = fromSpotify(payload,duration); }
      catch (error) { entry.reason = error.message; }
      entry.state = entry.samples ? "ready" : "unavailable";
      entry.until = entry.samples ? Infinity : Date.now()+300000;
    }).catch(error => {
      const status = Number(error?.status ?? error?.statusCode ?? error?.response?.status ??
        /\b(?:status(?: code)?|HTTP)[: ]+(\d{3})\b/i.exec(String(error?.message ?? ""))?.[1]);
      entry.reason = status >= 400 && status < 600 ? "Spotify analysis HTTP " + status :
        error?.message === "timeout" ? "Spotify analysis timed out" : "Spotify analysis request failed";
      if ([401,403,429].includes(status)) retryAfter = Date.now()+300000;
      entry.state = "unavailable";
      entry.until = Date.now()+300000;
    }).finally(() => {
      clearTimeout(timeout);
      if(entry.state === "loading") { entry.state = "unavailable"; entry.until = Date.now()+300000; }
    });
    return entry;
  }
  const db = (level) => 20 * Math.log10(level);
  // Drawing contrast is relative to the measured levels within this track.
  function scaleFor(data, value) {
    const levels = data.filter(Boolean).map(value).map(db).filter(Number.isFinite).sort((a,b)=>a-b);
    const quiet = levels[Math.floor((levels.length-1)*.14)] ?? -54;
    const loud = levels[Math.floor((levels.length-1)*.94)] ?? -18;
    const mid = (quiet+loud)/2;
    const span = Math.max(8,loud-quiet);
    const floor = mid-span/2-2;
    const ceil = mid+span/2+1;
    return level => level > 0 ? Math.max(0,Math.min(1,(db(level)-floor)/(ceil-floor))) : 0;
  }
  function aggregate(samples, bars) {
    return Array.from({ length: bars }, (_, i) => {
      let energy = 0, frames = 0, peak = 0;
      for (let k = Math.floor(i * samples.length / bars); k < Math.floor((i + 1) * samples.length / bars); k++) {
        const bin = samples[k];
        energy += bin.energy; frames += bin.frames; peak = Math.max(peak, bin.peak);
      }
      return frames > 0 ? { peak, rms: Math.sqrt(energy / frames) } : null;
    });
  }
  function pathFor(data, reference) {
    const step = count / data.length, center = 16;
    const scale=scaleFor(reference,bin=>bin.rms);
    return data.map((bin,i) => {
      if (!bin) return "";
      const prev=data[i-1]?.rms ?? bin.rms, next=data[i+1]?.rms ?? bin.rms;
      const loudness=Math.sqrt(.10*prev**2+.80*bin.rms**2+.10*next**2);
      const h = .65 + 13.2 * scale(loudness);
      const w = step * .28, r = Math.min(.65,w,h/2);
      const x = (i+.5)*step, y = center-h;
      const f = (value) => value.toFixed(3);
      return `M${f(x-w+r)} ${f(y)}h${f(2*(w-r))}q${f(r)} 0 ${f(r)} ${f(r)}v${f(2*(h-r))}q0 ${f(r)} -${f(r)} ${f(r)}h-${f(2*(w-r))}q-${f(r)} 0 -${f(r)} -${f(r)}v-${f(2*(h-r))}q0 -${f(r)} ${f(r)} -${f(r)}Z`;
    }).join("");
  }
  function svg(tag) { return document.createElementNS(svgNS, tag); }
  const style = document.createElement("style");
  style.textContent = `
    [data-mono-wave-position] { position: relative !important; }
    [data-mono-wave-managed] { transition: opacity 265ms cubic-bezier(.22,.72,.27,1); }
    .playback-bar:has(> .mono-wave) [data-mono-wave-active] { opacity: 0 !important; }
    [data-mono-wave-loading] { animation: mono-wave-wait 720ms ease-in-out 300ms 1; }
    @keyframes mono-wave-wait { 48% { filter: brightness(1.25); } }
    .mono-wave { position:absolute; transform:translateY(-50%); height:32px; display:block;
      overflow:visible; pointer-events:none; z-index:1; opacity:1;
      transition:opacity 160ms cubic-bezier(.2,.72,.35,1), transform 220ms cubic-bezier(.32,0,.55,1); }
    .mono-wave[data-exiting] { opacity:0; transform:translateY(-50%) scaleY(.09);
      transition:opacity 165ms ease 55ms, transform 220ms cubic-bezier(.36,0,.68,.94); }
    @starting-style {
      .mono-wave:not([data-exiting]) { opacity:.15; }
    }
    .mono-wave-reveal {
      transform-box:view-box; transform-origin:0 16px;
      animation: mono-wave-unfold ${riseMs}ms cubic-bezier(.22,.63,.29,1) var(--mono-wave-delay) both;
    }
    @keyframes mono-wave-unfold {
      from { transform:scaleY(0); }
      to { transform:scaleY(1); }
    }
    .mono-wave-base { transition:opacity 300ms ease; }
    .mono-wave[data-waiting] .mono-wave-base { opacity:.38; fill:var(--spice-text,#f5f5f5); }
    .mono-wave-base[data-closing] { transform-box:view-box; transform-origin:0 16px; }
    @media (prefers-reduced-motion:reduce) {
      .mono-wave, .mono-wave[data-exiting], [data-mono-wave-managed] { transition:none; }
      [data-mono-wave-loading], .mono-wave-reveal { animation:none; }
      .mono-wave-base { transition:none; }
    }
    .mono-wave[data-keyboard-focus] { outline:1px solid var(--spice-text,#fff); outline-offset:3px; border-radius:3px; }
    .mono-wave-stop { stop-color:var(--spice-text,#f5f5f5); }
    .mono-wave-stop[data-remaining] { stop-opacity:.34; }
    @media (forced-colors:active) {
      .mono-wave-stop { stop-color:CanvasText; } .mono-wave-stop[data-remaining] { stop-color:GrayText; stop-opacity:1; }
    }`;
  document.documentElement.append(style);
  const clamp = (value) => Math.min(1,Math.max(0,value));
  let drag = null, settling = null, frame = 0, activeTrack = "", playerFraction = 0;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let drawnOffset = "", displayedTrack = "", retiringUntil = 0, loadingRail, trackChangedAt = 0, revealStart = 0, revealTimer, closing;
  function paintProgress(fraction) {
    if (!overlay || stops.length !== 4) return;
    const offset = clamp(fraction).toFixed(5);
    if (offset === drawnOffset) return;
    drawnOffset = offset;
    overlay.style.setProperty("--mono-wave-progress", (Number(offset)*100).toFixed(3) + "%");
    stops[1].setAttribute("offset",offset);
    stops[2].setAttribute("offset",offset);
  }
  function clearPreview() {
    drag = settling = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function onPointerDown(event) {
    if (!activeTrack || displayedTrack !== activeTrack || retiringUntil || closing || !overlay?.isConnected || !rail?.contains(event.target)
      || !event.isPrimary || event.button !== 0) return;
    const bounds = rail.getBoundingClientRect();
    if (!(bounds.width > 0)) return;
    clearPreview();
    drag = { pointer:event.pointerId, track:activeTrack, bounds,
      fraction:clamp((event.clientX-bounds.left)/bounds.width) };
    paintProgress(drag.fraction);
  }
  function onPointerMove(event) {
    if (!drag || drag.pointer !== event.pointerId) return;
    if (event.pointerType === "mouse" && !(event.buttons & 1)) { cancelDrag(); return; }
    drag.fraction = clamp((event.clientX-drag.bounds.left)/drag.bounds.width);
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      if (drag?.track === activeTrack) paintProgress(drag.fraction);
    });
  }
  function onPointerUp(event) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const fraction = clamp((event.clientX-drag.bounds.left)/drag.bounds.width);
    const track = drag.track;
    clearPreview();
    settling = {track, fraction, deadline:performance.now()+650};
    paintProgress(fraction);
  }
  function cancelDrag(event) {
    if (event?.type === "pointercancel" && drag?.pointer !== event.pointerId) return;
    clearPreview();
    try { update(); } catch { paintProgress(playerFraction); }
  }
  // Observe only. No capture, no default prevention and no additional seek call.
  const passiveCapture = {capture:true,passive:true};
  window.addEventListener("pointerdown",onPointerDown,passiveCapture);
  window.addEventListener("pointermove",onPointerMove,passiveCapture);
  window.addEventListener("pointerup",onPointerUp,passiveCapture);
  window.addEventListener("pointercancel",cancelDrag,passiveCapture);
  window.addEventListener("blur",cancelDrag);
  window.addEventListener("resize",cancelDrag,{passive:true});
  function unmount() {
    clearPreview();
    drawnOffset = "";
    displayedTrack = ""; retiringUntil = 0;
    clearTimeout(revealTimer);
    cancelClose();
    stops = []; wavePath = null;
    rail?.removeAttribute("data-mono-wave-active");
    rail?.removeAttribute("data-mono-wave-managed");
    wrapper?.querySelectorAll("[data-mono-wave-active]").forEach(el => el.removeAttribute("data-mono-wave-active"));
    wrapper?.removeAttribute("data-mono-wave-position");
    overlay?.remove();
    rail = wrapper = overlay = null;
    lastKey = "";
  }
  function mount(node, row) {
    rail = node;
    wrapper = row;
    node.setAttribute("data-mono-wave-managed", "");
    if (["static", ""].includes(getComputedStyle(row).position)) row.setAttribute("data-mono-wave-position", "");
    overlay = svg("svg");
    overlay.setAttribute("class", "mono-wave");
    overlay.setAttribute("aria-hidden", "true");
    overlay.setAttribute("viewBox", `0 0 ${count} 32`);
    overlay.setAttribute("preserveAspectRatio", "none");
    const defs = svg("defs");
    const gradient = svg("linearGradient");
    gradient.setAttribute("id", "mono-wave-fill");
    gradient.setAttribute("gradientUnits", "userSpaceOnUse");
    gradient.setAttribute("x1", "0"); gradient.setAttribute("x2", String(count));
    gradient.setAttribute("y1", "0"); gradient.setAttribute("y2", "0");
    stops = Array.from({length:4}, (_,i) => {
      const stop = svg("stop");
      stop.setAttribute("class", "mono-wave-stop");
      stop.setAttribute("offset", i === 3 ? "1" : "0");
      stop.toggleAttribute("data-remaining", i >= 2);
      gradient.append(stop);
      return stop;
    });
    defs.append(gradient);
    wavePath = svg("path");
    wavePath.setAttribute("class","mono-wave-base");
    wavePath.setAttribute("fill","url(#mono-wave-fill)");
    overlay.append(defs,wavePath);
    row.append(overlay);
  }
  function cancelClose() {
    const previous = closing;
    closing = null;
    previous?.cancel();
  }
  function closeBeforeSwitch() {
    if (reducedMotion.matches) return true;
    if (closing) return closing.playState === "finished";
    wavePath.setAttribute("data-closing","");
    const opacity = Number(getComputedStyle(wavePath).opacity);
    // Keep the outgoing path as the only path until its animation has finished.
    const animation = wavePath.animate(
      [{opacity,transform:"scaleY(1)"},{opacity:0,transform:"scaleY(0)"}],
      {duration:closeMs,easing:"cubic-bezier(.5,0,.45,1)",fill:"forwards"}
    );
    closing = animation;
    animation.finished.then(() => {
      if (closing === animation && !document.hidden) updateSafely();
    }, () => {});
    return false;
  }
  function clearReveal() {
    wavePath?.removeAttribute("clip-path");
    wavePath?.removeAttribute("data-incoming");
    overlay?.querySelector("#mono-wave-unfold-clip")?.remove();
  }
  function revealStrokes(bars, now) {
    clearTimeout(revealTimer);
    const elapsed = Math.max(0, now - revealStart);
    if (reducedMotion.matches || elapsed >= revealMs) { clearReveal(); return; }
    overlay.querySelector("#mono-wave-unfold-clip")?.remove();
    const clip = svg("clipPath");
    clip.setAttribute("id","mono-wave-unfold-clip");
    const width = count / bars;
    const batch = document.createDocumentFragment();
    for (let i = 0; i < bars; i++) {
      const rect = svg("rect");
      rect.setAttribute("x", String(i * width));
      rect.setAttribute("y", "-1");
      rect.setAttribute("width", String(width));
      rect.setAttribute("height", "34");
      rect.setAttribute("class", "mono-wave-reveal");
      // One mask per real stroke. Resizing preserves the sweep's elapsed time.
      rect.style.setProperty("--mono-wave-delay", (i * sweepMs / (bars - 1) - elapsed).toFixed(2) + "ms");
      batch.append(rect);
    }
    clip.append(batch);
    overlay.querySelector("defs").append(clip);
    wavePath.setAttribute("clip-path","url(#mono-wave-unfold-clip)");
    wavePath.setAttribute("data-incoming","");
    revealTimer = setTimeout(clearReveal, revealMs - elapsed + 60);
  }
  function identifyRail() {
    if (rail?.isConnected && wrapper?.isConnected && wrapper.contains(rail)) {
      const box=rail.getBoundingClientRect();
      if (box.width >= 70 && box.height > 0) return {target:rail,row:wrapper,box};
    }
    for (const row of document.querySelectorAll(wrapperSelector)) {
      if (!row.getClientRects().length) continue;
      // Some clients wrap the input and paint separately. Named rails are preferred;
      // a bare slider is only accepted when a dedicated named rail contains it.
      for (const target of row.querySelectorAll(railSelector)) {
        const box = target.getBoundingClientRect();
        if (box.width < 70 || !box.height || target.querySelector("time")) continue;
        if (!target.matches(nativeControl) && !target.querySelector(nativeControl + "," + knownPaint)) continue;
        return {target, row, box};
      }
    }
    return null;
  }
  function showLoading(node) {
    if (loadingRail === node) return;
    loadingRail?.removeAttribute("data-mono-wave-loading");
    loadingRail = node;
    node?.setAttribute("data-mono-wave-loading", "");
  }
  function finishOutgoing(now) {
    if (!overlay?.isConnected || !rail?.isConnected || !wrapper?.contains(rail) || reducedMotion.matches) {
      unmount();
      return true;
    }
    if (!retiringUntil) {
      retiringUntil = now + 265;
      overlay.setAttribute("data-exiting", "");
      overlay.removeAttribute("data-keyboard-focus");
      rail.removeAttribute("data-mono-wave-active");
    }
    if (now < retiringUntil) return false;
    unmount();
    return true;
  }
  let lastTiming;
  function update() {
    const id = uri();
    if (id !== activeTrack) { clearPreview(); activeTrack=id; trackChangedAt=performance.now(); }
    let {duration,pos} = timing();
    const now = performance.now();
    if (id && Number.isFinite(duration) && duration > 0 && Number.isFinite(pos)) {
      lastTiming = {id,duration,pos,at:now};
    } else if (id && lastTiming?.id === id && now-lastTiming.at < 1500) {
      if (!Number.isFinite(duration) || duration <= 0) duration = lastTiming.duration;
      if (!Number.isFinite(pos)) pos = lastTiming.pos;
    }
    const hasTiming = Number.isFinite(duration) && duration > 0 && Number.isFinite(pos);
    const valid = !!id && hasTiming;
    const entry = valid ? providerEntry(id,duration) : null;
    const match = entry?.samples ? identifyRail() : null;
    const pending = entry?.state === "loading";
    const pendingRail = pending ? identifyRail()?.target : null;
    showLoading(pendingRail ?? null);
    if (!match) {
      const mayStillLoad = pending || (!hasTiming && id.startsWith("spotify:track:") && now-trackChangedAt < 1000)
        || (!id && now-trackChangedAt < 450);
      if (mayStillLoad && overlay?.isConnected && rail?.isConnected && !retiringUntil) {
        overlay.setAttribute("data-waiting", "");
        return;
      }
      if (rail) finishOutgoing(now);
      return;
    }
    if (retiringUntil) {
      retiringUntil = 0;
      overlay?.removeAttribute("data-exiting");
    }
    const {target, row, box} = match;
    const newRail = target !== rail || row !== wrapper || !overlay?.isConnected;
    if (newRail) {
      unmount(); mount(target, row);
    } else if (displayedTrack !== id || closing) {
      if (!closeBeforeSwitch()) return;
      cancelClose();
      wavePath.removeAttribute("data-closing");
      lastKey = "";
      revealStart = now;
    }
    if (newRail) revealStart = now;
    displayedTrack = id;
    overlay.removeAttribute("data-waiting");
    const anchor = row.getBoundingClientRect();
    const x = box.left - anchor.left - row.clientLeft + row.scrollLeft;
    const y = box.top + box.height / 2 - anchor.top - row.clientTop + row.scrollTop;
    if (overlay.style.left !== x + "px") overlay.style.left = x + "px";
    if (overlay.style.top !== y + "px") overlay.style.top = y + "px";
    if (overlay.style.width !== box.width + "px") overlay.style.width = box.width + "px";
    const bars = Math.max(24, Math.min(260, Math.round(box.width / 2.8)));
    const nextKey = id + ":" + bars;
    if (lastKey !== nextKey) {
      const samples = entry.samples;
      const data = aggregate(samples,bars);
      wavePath.setAttribute("d", pathFor(data,aggregate(samples,108)));
      overlay.dataset.source = "spotify";
      lastKey = nextKey;
      revealStrokes(bars,now);
    }
    if (reducedMotion.matches && wavePath.hasAttribute("data-incoming")) clearReveal();
    playerFraction = clamp(pos/duration);
    if (settling && (now >= settling.deadline ||
      Math.abs(playerFraction-settling.fraction) < Math.max(.003,800/duration))) settling = null;
    paintProgress(drag?.fraction ?? settling?.fraction ?? playerFraction);
    const focused = document.activeElement;
    overlay.toggleAttribute("data-keyboard-focus", !!(focused && target.contains(focused) && focused.matches(":focus-visible")));
    if (!target.hasAttribute("data-mono-wave-active")) target.setAttribute("data-mono-wave-active", "");
  }
  // The Spotify rail owns pointer and keyboard input. Only draw, never intercept or call seek.
  function updateSafely() { try { update(); } catch { showLoading(null); if (rail) unmount(); } }
  let attempts = 0;
  const timer = setInterval(() => {
    if (document.hidden) return;
    updateSafely();
    if (++attempts > 180 && !S()?.Player) clearInterval(timer);
  }, 125);
})();
