/* Live demo: drag a volume slider with smoothing on or off.
 * Audio: 1 kHz sine -> fixed safety level -> volume GainNode.
 * Smoothing uses setTargetAtTime() with the same ~23 ms time constant
 * as FAUST's si.smoo (pole 1 - 44.1 / fs). The plot shows the target gain
 * (red) and the gain actually applied (green) over the last few seconds. */
(function () {
var TAU = 1 / 44.1;          // seconds, same as si.smoo
var SAFETY = 0.25;           // about -12 dBFS before the volume slider
var HISTORY_S = 3;

function dbToLin(db) { return Math.pow(10, db / 20); }

function setup(root) {
  var button = root.querySelector('.knob-play');
  var slider = root.querySelector('.knob-slider');
  var readout = root.querySelector('.knob-readout');
  var smoothBox = root.querySelector('.knob-smooth');
  var canvas = root.querySelector('.knob-plot');

  var ctx = null, osc = null, vol = null;
  var target = dbToLin(Number(slider.value));
  var applied = target;
  var history = [];
  var last = performance.now();

  function setGain() {
    if (!ctx) return;
    var now = ctx.currentTime;
    vol.gain.cancelScheduledValues(now);
    if (smoothBox.checked) {
      vol.gain.setValueAtTime(vol.gain.value, now);
      vol.gain.setTargetAtTime(target, now, TAU);
    } else {
      vol.gain.setValueAtTime(target, now);
    }
  }

  function onSlider() {
    var db = Number(slider.value);
    target = dbToLin(db);
    readout.textContent = db.toFixed(0) + ' dB';
    setGain();
  }

  function start() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { button.textContent = 'Audio not supported'; button.disabled = true; return; }
    ctx = new AC();
    osc = ctx.createOscillator();
    osc.frequency.value = 1000;
    var safety = ctx.createGain();
    safety.gain.value = SAFETY;
    vol = ctx.createGain();
    vol.gain.value = 0;
    osc.connect(safety).connect(vol).connect(ctx.destination);
    osc.start();
    vol.gain.setTargetAtTime(target, ctx.currentTime, TAU);   // fade in gently
    button.textContent = '■ Stop tone';
    button.setAttribute('aria-pressed', 'true');
  }

  function stop() {
    var c = ctx, v = vol, o = osc;
    ctx = osc = vol = null;
    v.gain.cancelScheduledValues(c.currentTime);
    v.gain.setTargetAtTime(0, c.currentTime, 0.01);           // fade out, no click
    setTimeout(function () { try { o.stop(); c.close(); } catch (e) {} }, 120);
    button.textContent = '▶ Play tone';
    button.setAttribute('aria-pressed', 'false');
  }

  function draw() {
    var now = performance.now();
    var dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    applied = smoothBox.checked ? applied + (target - applied) * (1 - Math.exp(-dt / TAU)) : target;
    history.push([now, target, applied]);
    while (history.length && now - history[0][0] > HISTORY_S * 1000) history.shift();

    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    var g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    var top = 10, bottom = h - 20;
    function X(t) { return w - (now - t) / (HISTORY_S * 1000) * w; }
    function Y(v) { return bottom - v * (bottom - top); }

    g.font = '11px system-ui, sans-serif'; g.fillStyle = 'rgba(0,0,0,0.5)';
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
    [0, 0.5, 1].forEach(function (v) {
      g.beginPath(); g.moveTo(0, Y(v) + 0.5); g.lineTo(w, Y(v) + 0.5); g.stroke();
      g.fillText(v.toFixed(1), 4, Y(v) - 3);
    });
    g.textAlign = 'right'; g.fillText('now', w - 4, h - 5);
    g.textAlign = 'left'; g.fillText('−' + HISTORY_S + ' s', 4, h - 5);

    function line(idx, color, width, stepped) {
      g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round';
      g.beginPath();
      for (var i = 0; i < history.length; i++) {
        var x = X(history[i][0]), y = Y(history[i][idx]);
        if (!i) g.moveTo(x, y);
        else { if (stepped) g.lineTo(x, Y(history[i - 1][idx])); g.lineTo(x, y); }
      }
      g.stroke();
    }
    line(1, '#e5483d', 2, true);    // target: what the slider asks for
    line(2, '#2ea05a', 2.5, false); // applied gain
    requestAnimationFrame(draw);
  }

  button.addEventListener('click', function () { if (ctx) stop(); else start(); });
  slider.addEventListener('input', onSlider);
  smoothBox.addEventListener('change', setGain);
  onSlider();
  requestAnimationFrame(draw);
}

function init() {
  var roots = document.querySelectorAll('.knob-demo');
  for (var i = 0; i < roots.length; i++) setup(roots[i]);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
