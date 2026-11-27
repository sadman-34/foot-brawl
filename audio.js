(function (global) {
  "use strict";

  var STORAGE_KEY = "footbrawl_muted_v1";

  var SFX = {
    ctx: null,
    enabled: true,

    init: function () {
      if (this.ctx) return;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
      try {
        var saved = localStorage.getItem(STORAGE_KEY);
        if (saved === "1") this.enabled = false;
      } catch (e) {}
    },

    unlock: function () {
      this.init();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(function () {});
      }
    },

    setMuted: function (muted) {
      this.enabled = !muted;
      try {
        localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
      } catch (e) {}
    },

    toggleMute: function () {
      this.setMuted(this.enabled);
      return !this.enabled;
    },

    tone: function (freq, endFreq, dur, type, vol, delaySec) {
      if (!this.enabled) return;
      try {
        this.unlock();
        if (!this.ctx) return;
        var now = this.ctx.currentTime + (delaySec || 0);
        var osc = this.ctx.createOscillator();
        var gain = this.ctx.createGain();

        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
        }

        gain.gain.setValueAtTime(vol || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + dur + 0.01);
      } catch (e) {}
    },

    kick: function (power, shotType) {
      var p = typeof power === "number" ? power : 0.6;
      if (shotType === "low_screamer") {
        this.tone(210 + p * 120, 42, 0.11, "sawtooth", 0.13, 0);
      } else if (shotType === "blitz_curler") {
        this.tone(260 + p * 90, 520, 0.12, "triangle", 0.12, 0);
      } else {
        this.tone(140 + p * 90, 48, 0.09, "triangle", 0.12, 0);
      }
    },

    whistle: function () {
      this.tone(2850, 2650, 0.18, "sine", 0.07, 0);
      this.tone(2900, 2680, 0.18, "sine", 0.07, 0.21);
    },

    post: function () {
      this.tone(540, 185, 0.18, "square", 0.11, 0);
    },

    goal: function () {
      this.tone(330, 660, 0.22, "sawtooth", 0.10, 0);
      this.tone(440, 880, 0.28, "sawtooth", 0.11, 0.12);
      this.tone(587.33, 1174.66, 0.36, "triangle", 0.10, 0.26);
    },

    blip: function () {
      this.tone(640, 780, 0.05, "square", 0.05, 0);
    }
  };

  global.FootBrawlAudio = SFX;
})(window);