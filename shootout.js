(function (global) {
  "use strict";

  var Engine = global.FootBrawlEngine;
  var PITCH = Engine.PITCH;

  function createShootoutState(match) {
    return {
      active: true,
      homeGoals: 0,
      awayGoals: 0,
      round: 1,
      maxRounds: 5,
      turn: "HOME", // "HOME" | "AWAY"
      phase: "AIM",  // "AIM" | "FLIGHT" | "RESULT"
      aimX: PITCH.CENTER_X,
      aimDir: 1,
      power: 0.75,
      gkX: PITCH.CENTER_X,
      gkDiveX: PITCH.CENTER_X,
      timer: 0,
      statusText: "PENALTY SHOOTOUT — PRESS [1/3/7/9] TO SHOOT",
      winnerIsHome: null
    };
  }

  function stepShootout(so, match, dt, keys, onComplete) {
    if (!so || !so.active) return;

    var goalTopY = PITCH.TOP + 6;
    var penaltySpotY = PITCH.TOP + 68;
    var b = match.ball;

    if (so.phase === "AIM") {
      if (so.turn === "HOME") {
        // Oscillate target reticle across goal mouth; player can nudge with 4/6 or Left/Right
        so.aimX += so.aimDir * 72 * dt;
        if (so.aimX < PITCH.CENTER_X - PITCH.GOAL_HALF + 8) {
          so.aimX = PITCH.CENTER_X - PITCH.GOAL_HALF + 8;
          so.aimDir = 1;
        } else if (so.aimX > PITCH.CENTER_X + PITCH.GOAL_HALF - 8) {
          so.aimX = PITCH.CENTER_X + PITCH.GOAL_HALF - 8;
          so.aimDir = -1;
        }
        if (keys.ArrowLeft || keys["4"]) so.aimX = Engine.clamp(so.aimX - 85 * dt, PITCH.CENTER_X - PITCH.GOAL_HALF + 6, PITCH.CENTER_X + PITCH.GOAL_HALF - 6);
        if (keys.ArrowRight || keys["6"]) so.aimX = Engine.clamp(so.aimX + 85 * dt, PITCH.CENTER_X - PITCH.GOAL_HALF + 6, PITCH.CENTER_X + PITCH.GOAL_HALF - 6);

        b.x = PITCH.CENTER_X;
        b.y = penaltySpotY;
        b.z = 0;
        so.gkX = PITCH.CENTER_X;
        so.statusText = "YOUR PENALTY (R" + so.round + ") — [1/3/7/9] SHOOT";
      } else {
        // AI penalty taker shoots automatically after brief buildup
        so.timer += dt;
        b.x = PITCH.CENTER_X;
        b.y = penaltySpotY;
        b.z = 0;
        so.gkX = PITCH.CENTER_X;
        so.statusText = "OPP PENALTY (R" + so.round + ") — GK READY";

        if (so.timer >= 0.85) {
          var aiTargetX = PITCH.CENTER_X + (Math.random() - 0.5) * (PITCH.GOAL_WIDTH - 14);
          var dx = aiTargetX - b.x;
          var dy = goalTopY - b.y;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          b.vx = (dx / len) * 255;
          b.vy = (dy / len) * 255;
          b.vz = 35;
          so.gkDiveX = PITCH.CENTER_X + (Math.random() - 0.5) * 44;
          so.phase = "FLIGHT";
          so.timer = 0;
          Engine.SFX.kick(0.8);
        }
      }
      return;
    }

    if (so.phase === "FLIGHT") {
      so.timer += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.z > 0 || b.vz !== 0) {
        b.z = Math.max(0, b.z + b.vz * dt);
        b.vz -= 240 * dt;
      }

      // Move diving keeper toward dive target
      so.gkX += (so.gkDiveX - so.gkX) * Math.min(1, dt * 8.5);

      // Check GK save
      if (Engine.dist(b.x, b.y, so.gkX, PITCH.TOP + 9) < 12) {
        so.phase = "RESULT";
        so.timer = 1.1;
        so.statusText = so.turn === "HOME" ? "SAVED BY KEEPER!" : "GREAT SAVE!";
        Engine.SFX.post();
        return;
      }

      // Check Goal
      if (b.y <= PITCH.TOP + 2) {
        var inMouth = Math.abs(b.x - PITCH.CENTER_X) <= PITCH.GOAL_HALF - 2;
        if (inMouth) {
          if (so.turn === "HOME") {
            so.homeGoals++;
            so.statusText = "GOAL! " + so.homeGoals + " - " + so.awayGoals;
          } else {
            so.awayGoals++;
            so.statusText = "SCORED! " + so.homeGoals + " - " + so.awayGoals;
          }
          Engine.SFX.goal();
        } else {
          so.statusText = "WIDE OF THE POST!";
          Engine.SFX.post();
        }
        so.phase = "RESULT";
        so.timer = 1.1;
      } else if (so.timer > 2.2) {
        so.phase = "RESULT";
        so.timer = 1.1;
        so.statusText = "NO GOAL!";
      }
      return;
    }

    if (so.phase === "RESULT") {
      so.timer -= dt;
      if (so.timer <= 0) {
        // Check decisive victory after minimum 5 rounds or sudden death equality
        var kicksTakenHome = so.round - (so.turn === "HOME" ? 0 : 0) + (so.turn === "AWAY" ? 1 : 0);
        var kicksTakenAway = so.round - (so.turn === "HOME" ? 1 : 0);

        if (so.turn === "AWAY") {
          // Completed full pair for current round
          var remHome = Math.max(0, so.maxRounds - so.round);
          var remAway = Math.max(0, so.maxRounds - so.round);

          if (so.homeGoals > so.awayGoals + remAway) {
            so.active = false;
            so.winnerIsHome = true;
            onComplete(true);
            return;
          }
          if (so.awayGoals > so.homeGoals + remHome) {
            so.active = false;
            so.winnerIsHome = false;
            onComplete(false);
            return;
          }
          if (so.round >= so.maxRounds && so.homeGoals !== so.awayGoals) {
            so.active = false;
            so.winnerIsHome = so.homeGoals > so.awayGoals;
            onComplete(so.winnerIsHome);
            return;
          }

          so.round++;
          so.turn = "HOME";
        } else {
          so.turn = "AWAY";
        }

        so.phase = "AIM";
        so.timer = 0;
        b.x = PITCH.CENTER_X;
        b.y = penaltySpotY;
        b.z = 0;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
      }
    }
  }

  function triggerPlayerPenaltyShot(so, match, shotType) {
    if (!so || !so.active || so.phase !== "AIM" || so.turn !== "HOME") return;
    var b = match.ball;
    var targetY = PITCH.TOP + 2;
    var dx = so.aimX - b.x;
    var dy = targetY - b.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var spd = shotType === "low_screamer" ? 310 : (shotType === "blitz_curler" ? 275 : 265);

    b.vx = (dx / len) * spd;
    b.vy = (dy / len) * spd;
    b.vz = shotType === "low_screamer" ? 6 : 45;
    so.gkDiveX = PITCH.CENTER_X + (Math.random() - 0.5) * 52;
    so.phase = "FLIGHT";
    so.timer = 0;
    Engine.SFX.kick(0.9);
  }

  function renderShootoutOverlay(ctx, so) {
    if (!so || !so.active) return;

    // Aim reticle at goal line
    if (so.phase === "AIM" && so.turn === "HOME") {
      ctx.strokeStyle = "#39ff14";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(so.aimX, PITCH.TOP + 6, 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Keeper sprite
    ctx.fillStyle = "#ff9f1c";
    ctx.fillRect(so.gkX - 5, PITCH.TOP + 4, 10, 8);

    // Shootout scoreboard banner
    ctx.fillStyle = "rgba(6, 12, 8, 0.88)";
    ctx.fillRect(36, 196, 288, 56);
    ctx.strokeStyle = "#ffd700";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(36, 196, 288, 56);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd700";
    ctx.font = "bold 13px monospace";
    ctx.fillText("PENS  " + so.homeGoals + " - " + so.awayGoals, 180, 217);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px monospace";
    ctx.fillText(so.statusText, 180, 236);
  }

  global.FootBrawlShootout = {
    createShootoutState: createShootoutState,
    stepShootout: stepShootout,
    triggerPlayerPenaltyShot: triggerPlayerPenaltyShot,
    renderShootoutOverlay: renderShootoutOverlay
  };
})(window);