(function (global) {
  "use strict";

  var Engine = global.FootBrawlEngine;
  var PITCH = Engine.PITCH;

  // Tuned AI profiles: calmer pace and a less strict opposition keeper
  var DIFFICULTY_TUNING = {
    Amateur: {
      aiSpeedMult: 0.56,
      pressSpeedMult: 0.52,
      dribbleMult: 0.78,
      shapeMult: 0.72,
      reactionDelay: 0.52,
      passError: 34,
      shotError: 32,
      gkSpeedMult: 0.38,
      gkDiveReach: 8
    },
    Professional: {
      aiSpeedMult: 0.68,
      pressSpeedMult: 0.64,
      dribbleMult: 0.84,
      shapeMult: 0.78,
      reactionDelay: 0.34,
      passError: 20,
      shotError: 20,
      gkSpeedMult: 0.48,
      gkDiveReach: 11
    },
    Legends: {
      aiSpeedMult: 0.80,
      pressSpeedMult: 0.76,
      dribbleMult: 0.88,
      shapeMult: 0.82,
      reactionDelay: 0.20,
      passError: 10,
      shotError: 11,
      gkSpeedMult: 0.60,
      gkDiveReach: 14
    }
  };

  function getTuning(state) {
    return DIFFICULTY_TUNING[state.difficulty] || DIFFICULTY_TUNING.Professional;
  }

  function findClosestPlayer(players, x, y, excludeGK) {
    var best = null;
    var bestD = 99999;
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (excludeGK && p.isGK) continue;
      if (p.stunTimer > 0) continue;
      var d = Engine.dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function moveToward(player, tx, ty, speed, dt) {
    var dx = tx - player.x;
    var dy = ty - player.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1.5) {
      var nx = dx / d;
      var ny = dy / d;
      player.vx = nx * speed;
      player.vy = ny * speed;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      player.dirX = nx;
      player.dirY = ny;
      player.animPhase += dt * (speed * 0.14);
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    player.x = Engine.clamp(player.x, PITCH.LEFT + 6, PITCH.RIGHT - 6);
    player.y = Engine.clamp(player.y, PITCH.TOP + 6, PITCH.BOTTOM - 6);
  }

  // Dedicated AI Goalkeeper for both teams (less strict positioning and catch reach)
  function updateGoalkeeper(gk, state, tuning, dt) {
    var b = state.ball;
    var goalY = gk.isHome ? PITCH.BOTTOM - 8 : PITCH.TOP + 8;
    var lateralFactor = gk.isHome ? 0.42 : 0.30;
    var targetX = Engine.clamp(
      PITCH.CENTER_X + (b.x - PITCH.CENTER_X) * lateralFactor,
      PITCH.CENTER_X - PITCH.GOAL_HALF + 10,
      PITCH.CENTER_X + PITCH.GOAL_HALF - 10
    );
    var targetY = goalY;

    // Step off line only slightly when ball is very close
    var distToGoal = Math.abs(b.y - goalY);
    if (distToGoal < 55) {
      targetY = gk.isHome ? goalY - 5 : goalY + 5;
    }

    moveToward(gk, targetX, targetY, gk.baseSpeed * tuning.gkSpeedMult, dt);

    // GK Save / Catch check (more forgiving against shots on goal)
    var reach = tuning.gkDiveReach;
    var maxCatchZ = gk.isHome ? 24 : 18;
    if (b.owner !== gk && b.pickupCooldown <= 0 && b.z <= maxCatchZ) {
      if (Engine.dist(gk.x, gk.y, b.x, b.y) <= reach) {
        b.owner = gk;
        b.lastTouchTeam = gk.isHome ? "home" : "away";
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.spin = 0;
        gk.tackleCooldown = gk.isHome ? 0.85 : 1.15;
      }
    }

    // AI GK distribution after catching
    if (b.owner === gk) {
      gk.tackleCooldown -= dt;
      if (gk.tackleCooldown <= 0) {
        var mates = gk.isHome ? state.homePlayers : state.awayPlayers;
        var bestMate = mates[6] || mates[5];
        var bestScore = -9999;
        for (var i = 1; i < mates.length; i++) {
          var m = mates[i];
          var forwardBias = gk.isHome ? (PITCH.BOTTOM - m.y) : (m.y - PITCH.TOP);
          if (forwardBias > bestScore && forwardBias < 240) {
            bestScore = forwardBias;
            bestMate = m;
          }
        }
        Engine.kickBall(state, gk, bestMate.x - gk.x, bestMate.y - gk.y, 0.50, "pass");
      }
    }
  }

  function updateOutfieldAI(player, state, tuning, dt, autoPressActive) {
    if (player.stunTimer > 0) {
      player.stunTimer -= dt;
      player.vx = 0;
      player.vy = 0;
      return;
    }
    if (player.tackleCooldown > 0) player.tackleCooldown -= dt;

    var b = state.ball;
    var isHome = player.isHome;
    var myTeam = isHome ? state.homePlayers : state.awayPlayers;
    var oppTeam = isHome ? state.awayPlayers : state.homePlayers;
    var weHaveBall = b.owner && b.owner.isHome === isHome;
    var oppHasBall = b.owner && b.owner.isHome !== isHome;

    // 1. AI Ball Carrier Decision Making (Away team or non-controlled Home AI)
    if (b.owner === player) {
      var goalY = isHome ? PITCH.TOP : PITCH.BOTTOM;
      var distGoal = Math.abs(goalY - player.y);

      player.tackleCooldown -= dt;
      if (player.tackleCooldown <= 0) {
        player.tackleCooldown = tuning.reactionDelay + Math.random() * 0.30;

        // Shoot when inside striking range
        if (distGoal < 118) {
          var aimX = PITCH.CENTER_X + (Math.random() - 0.5) * (PITCH.GOAL_WIDTH - 12 + tuning.shotError);
          var angleFromCenter = Math.abs(player.x - PITCH.CENTER_X);
          var shotType = "normal";
          if (angleFromCenter > 58 && distGoal < 110 && Math.random() < 0.35) {
            shotType = "blitz_curler";
          } else if (distGoal < 82 && Math.random() < 0.35) {
            shotType = "low_screamer";
          }
          Engine.kickBall(state, player, aimX - player.x, goalY - player.y, 0.68, shotType);
          return;
        }

        // Check if defender is closing in -> pass forward
        var nearestOpp = findClosestPlayer(oppTeam, player.x, player.y, true);
        if (nearestOpp && Engine.dist(player.x, player.y, nearestOpp.x, nearestOpp.y) < 28) {
          var targetMate = null;
          var bestVal = -999;
          for (var i = 1; i < myTeam.length; i++) {
            var m = myTeam[i];
            if (m === player) continue;
            var adv = isHome ? (player.y - m.y) : (m.y - player.y);
            var d = Engine.dist(player.x, player.y, m.x, m.y);
            if (d > 30 && d < 165 && adv > -15) {
              var score = adv - d * 0.25 + (Math.random() - 0.5) * tuning.passError;
              if (score > bestVal) {
                bestVal = score;
                targetMate = m;
              }
            }
          }
          if (targetMate) {
            Engine.kickBall(state, player, targetMate.x - player.x, targetMate.y - player.y, 0.48, "pass");
            return;
          }
        }
      }

      // Dribble toward opponent goal with gentle weave
      var weave = Math.sin(state.elapsed * 1.8 + player.index) * 22;
      var targetDribbleX = Engine.clamp(PITCH.CENTER_X + weave, PITCH.LEFT + 28, PITCH.RIGHT - 28);
      moveToward(player, targetDribbleX, goalY, player.baseSpeed * tuning.aiSpeedMult * tuning.dribbleMult, dt);
      return;
    }

    // 2. Loose Ball Chasing (only closest outfielder chases)
    if (!b.owner) {
      var closestMate = findClosestPlayer(myTeam, b.x, b.y, true);
      if (closestMate === player) {
        moveToward(player, b.x, b.y, player.baseSpeed * tuning.aiSpeedMult * 0.85, dt);
        if (b.pickupCooldown <= 0 && b.z <= 16 && Engine.dist(player.x, player.y, b.x, b.y) < 9.5) {
          b.owner = player;
          b.lastTouchTeam = isHome ? "home" : "away";
          if (isHome) state.controlled = player;
        }
        return;
      }
    }

    // 3. Defending when Opponent has the Ball (only 1 designated presser closes down)
    if (oppHasBall) {
      var presser = findClosestPlayer(myTeam, b.owner.x, b.owner.y, true);
      var shouldPress = (presser === player) || (isHome && autoPressActive && Engine.dist(player.x, player.y, b.owner.x, b.owner.y) < 85);
      if (shouldPress) {
        moveToward(player, b.owner.x, b.owner.y, player.baseSpeed * tuning.pressSpeedMult, dt);
        // Clean arcade dispossession with slightly tighter contact window
        if (Engine.dist(player.x, player.y, b.owner.x, b.owner.y) < 9 && b.pickupCooldown <= 0) {
          b.owner.stunTimer = 0.5;
          b.owner = player;
          b.lastTouchTeam = isHome ? "home" : "away";
          b.pickupCooldown = 0.3;
          if (isHome) state.controlled = player;
        }
        return;
      }
    }

    // 4. Tactical Shape Shifting (Attack support vs Defensive compactness)
    var shiftY = 0;
    if (weHaveBall) {
      shiftY = isHome ? -42 : 42;
    } else if (oppHasBall) {
      shiftY = isHome ? 28 : -28;
    }

    var ballOffsetX = (b.x - PITCH.CENTER_X) * 0.24;
    var formX = Engine.clamp(player.homeX + ballOffsetX, PITCH.LEFT + 16, PITCH.RIGHT - 16);
    var formY = Engine.clamp(player.homeY + shiftY, PITCH.TOP + 22, PITCH.BOTTOM - 22);

    moveToward(player, formX, formY, player.baseSpeed * tuning.aiSpeedMult * tuning.shapeMult, dt);
  }

  function stepAllAI(state, dt, autoPressActive) {
    var tuning = getTuning(state);
    var all = state.homePlayers.concat(state.awayPlayers);

    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      if (p.isGK) {
        updateGoalkeeper(p, state, tuning, dt);
      } else if (p !== state.controlled) {
        updateOutfieldAI(p, state, tuning, dt, autoPressActive);
      }
    }
  }

  global.FootBrawlAI = {
    findClosestPlayer: findClosestPlayer,
    stepAllAI: stepAllAI
  };
})(window);