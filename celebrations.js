(function (global) {
  "use strict";

  var MAX_CELEBRATION_SECONDS = 10.0;

  function createCelebration(scorer, homeScored, durationSec) {
    var dur = Math.min(MAX_CELEBRATION_SECONDS, Math.max(2.0, durationSec || 4.5));
    return {
      timer: dur,
      duration: dur,
      scorer: scorer,
      homeScored: homeScored,
      style: (scorer && scorer.cel) || "roar"
    };
  }

  function renderSignaturePose(ctx, cel, x, y, bob, primaryColor, secondaryColor) {
    var elapsed = cel.duration - cel.timer;
    var style = cel.style;
    var py = y - bob;

    ctx.save();
    ctx.lineCap = "round";

    // Ground glow ring under celebrating player
    ctx.strokeStyle = "rgba(57, 255, 20, 0.75)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 10 + Math.sin(elapsed * 8) * 2, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Style-specific movement offsets
    var offsetX = 0;
    var jumpY = bob;
    var leftArmX = x - 9;
    var leftArmY = py - 12;
    var rightArmX = x + 9;
    var rightArmY = py - 12;

    if (style === "siuuu") {
      // Jump & spin mid-air, arms swept back/down in iconic roar
      var midAir = Math.sin(Math.min(1, elapsed / 1.4) * Math.PI);
      jumpY = bob + midAir * 11;
      py = y - jumpY;
      var spin = Math.cos(elapsed * 7);
      leftArmX = x - 8 * spin;
      leftArmY = py + 1;
      rightArmX = x + 8 * spin;
      rightArmY = py + 1;
    } else if (style === "messi_sky") {
      // Calm stride with both index fingers raised toward the sky
      leftArmX = x - 4;
      leftArmY = py - 17;
      rightArmX = x + 4;
      rightArmY = py - 17;
    } else if (style === "neymar_dance") {
      // Rhythmic side-to-side samba bounce with wide arms
      offsetX = Math.sin(elapsed * 11) * 5;
      leftArmX = x + offsetX - 10;
      leftArmY = py - 9 + Math.cos(elapsed * 11) * 3;
      rightArmX = x + offsetX + 10;
      rightArmY = py - 9 - Math.cos(elapsed * 11) * 3;
    } else if (style === "henry_lean") {
      // Cool leaning slide pose
      offsetX = elapsed * 6;
      leftArmX = x + offsetX - 8;
      leftArmY = py - 5;
      rightArmX = x + offsetX + 8;
      rightArmY = py - 7;
    } else if (style === "drogba_salute") {
      // Corner-flag salute stance
      leftArmX = x - 6;
      leftArmY = py - 6;
      rightArmX = x + 5;
      rightArmY = py - 15;
    } else if (style === "salah_zen") {
      // Grounded yoga/zen meditation pose
      jumpY = 0;
      py = y;
      leftArmX = x - 9;
      leftArmY = py - 5;
      rightArmX = x + 9;
      rightArmY = py - 5;
    } else if (style === "lewa_x") {
      // Crossed arms X gesture
      leftArmX = x + 5;
      leftArmY = py - 5;
      rightArmX = x - 5;
      rightArmY = py - 5;
    } else if (style === "zlatan_arms") {
      // Broad open-arms chest expansion
      leftArmX = x - 11;
      leftArmY = py - 6;
      rightArmX = x + 11;
      rightArmY = py - 6;
    } else if (style === "pele_punch") {
      // Classic leaping uppercut fist
      jumpY = bob + Math.abs(Math.sin(elapsed * 6)) * 8;
      py = y - jumpY;
      leftArmX = x - 6;
      leftArmY = py - 5;
      rightArmX = x + 5;
      rightArmY = py - 16;
    } else if (style === "kaka_sky") {
      // Shirt pull & upward gaze
      leftArmX = x - 5;
      leftArmY = py - 15;
      rightArmX = x + 5;
      rightArmY = py - 15;
    }

    var drawX = x + offsetX;

    // Torso & head
    ctx.fillStyle = primaryColor;
    ctx.fillRect(drawX - 4.5, py - 6, 9, 8);
    ctx.fillStyle = secondaryColor;
    ctx.fillRect(drawX - 1.5, py - 6, 3, 8);

    ctx.fillStyle = "#f1c27d";
    ctx.beginPath();
    ctx.arc(drawX, py - 9.5, 3.3, 0, Math.PI * 2);
    ctx.fill();

    // Limbs
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(drawX - 4, py - 4);
    ctx.lineTo(leftArmX, leftArmY);
    ctx.moveTo(drawX + 4, py - 4);
    ctx.lineTo(rightArmX, rightArmY);
    ctx.stroke();

    ctx.restore();
  }

  function renderStadiumCelebrationFX(ctx, cel) {
    var elapsed = cel.duration - cel.timer;

    // Sweeping stadium floodlight / laser beams
    ctx.save();
    for (var b = 0; b < 4; b++) {
      var baseX = 45 + b * 90;
      var sweep = Math.sin(elapsed * 3.5 + b) * 42;
      var grad = ctx.createLinearGradient(baseX, 34, baseX + sweep, 280);
      grad.addColorStop(0, "rgba(57, 255, 20, 0.24)");
      grad.addColorStop(1, "rgba(57, 255, 20, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(baseX - 8, 34);
      ctx.lineTo(baseX + 8, 34);
      ctx.lineTo(baseX + sweep + 36, 280);
      ctx.lineTo(baseX + sweep - 36, 280);
      ctx.closePath();
      ctx.fill();
    }

    // Animated crowd wave dots along top & bottom stadium rails
    for (var c = 0; c < 26; c++) {
      var cx = 24 + c * 12;
      var wave = Math.sin(elapsed * 8 + c * 0.55) * 4;
      ctx.fillStyle = (c % 2 === 0) ? "#ffe600" : "#39ff14";
      ctx.fillRect(cx, 18 - wave, 4, 4);
      ctx.fillRect(cx, 458 + wave, 4, 4);
    }

    // Rising & falling celebration confetti
    for (var i = 0; i < 28; i++) {
      var fx = ((i * 53 + Math.floor(elapsed * 85)) % 336) + 12;
      var fy = ((i * 79 + Math.floor(elapsed * 140)) % 410) + 36;
      ctx.fillStyle = (i % 3 === 0) ? "#39ff14" : (i % 3 === 1 ? "#ffe600" : "#ff2a6d");
      ctx.fillRect(fx, fy, 4, 4);
    }
    ctx.restore();
  }

  global.FootBrawlCelebrations = {
    MAX_CELEBRATION_SECONDS: MAX_CELEBRATION_SECONDS,
    createCelebration: createCelebration,
    renderSignaturePose: renderSignaturePose,
    renderStadiumCelebrationFX: renderStadiumCelebrationFX
  };
})(window);