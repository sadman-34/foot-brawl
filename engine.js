(function (global) {
  "use strict";

  var PITCH = {
    LEFT: 22,
    RIGHT: 338,
    TOP: 34,
    BOTTOM: 446,
    WIDTH: 316,
    HEIGHT: 412,
    CENTER_X: 180,
    CENTER_Y: 240,
    GOAL_WIDTH: 76,
    GOAL_HALF: 38,
    GOAL_DEPTH: 14
  };

  var SFX = global.FootBrawlAudio || {
    kick: function () {},
    whistle: function () {},
    post: function () {},
    goal: function () {},
    blip: function () {}
  };

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function dist(ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function buildSquad(teamData, isHome) {
    var form = global.FootBrawlRoster.FORMATIONS[teamData.formation];
    var list = [];
    for (var i = 0; i < 11; i++) {
      var pData = teamData.players[i];
      var slot = form[i];
      var normX = isHome ? slot.x : (1 - slot.x);
      var normY = isHome ? slot.y : (1 - slot.y);
      var homeX = PITCH.LEFT + normX * PITCH.WIDTH;
      var homeY = PITCH.TOP + normY * PITCH.HEIGHT;

      var baseSpeed = 62 + ((pData.ovr - 80) / 19) * 20;

      list.push({
        id: (isHome ? "H" : "A") + i,
        index: i,
        isHome: isHome,
        role: slot.role,
        isGK: slot.role === "GK",
        name: pData.name,
        ovr: pData.ovr,
        cel: pData.cel,
        homeX: homeX,
        homeY: homeY,
        x: homeX,
        y: homeY,
        vx: 0,
        vy: 0,
        dirX: 0,
        dirY: isHome ? -1 : 1,
        baseSpeed: baseSpeed,
        stunTimer: 0,
        tackleCooldown: 0,
        animPhase: Math.random() * 6.28
      });
    }
    return list;
  }

  function createMatchState(homeTeam, awayTeam, difficulty, durationMinutes) {
    return {
      homeTeam: homeTeam,
      awayTeam: awayTeam,
      difficulty: difficulty,
      totalSeconds: durationMinutes * 60,
      elapsed: 0,
      half: 1,
      homeScore: 0,
      awayScore: 0,
      homePlayers: buildSquad(homeTeam, true),
      awayPlayers: buildSquad(awayTeam, false),
      controlled: null,
      ball: {
        x: PITCH.CENTER_X,
        y: PITCH.CENTER_Y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 0,
        owner: null,
        lastTouchTeam: null,
        lastShooter: null,
        shotType: "normal",
        pickupCooldown: 0
      },
      celebration: null,
      goalBanner: null
    };
  }

  function resetPositionsForKickoff(state, kickoffIsHome) {
    var all = state.homePlayers.concat(state.awayPlayers);
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      p.x = p.homeX;
      if (p.isHome && p.y < PITCH.CENTER_Y + 12 && !p.isGK) {
        p.y = PITCH.CENTER_Y + 18 + (p.index % 3) * 14;
      } else if (!p.isHome && p.y > PITCH.CENTER_Y - 12 && !p.isGK) {
        p.y = PITCH.CENTER_Y - 18 - (p.index % 3) * 14;
      } else {
        p.y = p.homeY;
      }
      p.vx = 0;
      p.vy = 0;
      p.stunTimer = 0;
    }

    var takers = kickoffIsHome ? state.homePlayers : state.awayPlayers;
    var striker = takers[9] || takers[10];
    striker.x = PITCH.CENTER_X;
    striker.y = PITCH.CENTER_Y;

    var b = state.ball;
    b.x = PITCH.CENTER_X;
    b.y = PITCH.CENTER_Y;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.spin = 0;
    b.owner = striker;
    b.lastTouchTeam = kickoffIsHome ? "home" : "away";
    b.lastShooter = striker;
    b.shotType = "normal";
    b.pickupCooldown = 0.25;

    if (kickoffIsHome) {
      state.controlled = striker;
    }
  }

  function kickBall(state, player, dirX, dirY, power, shotType) {
    var b = state.ball;
    var len = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
    var nx = dirX / len;
    var ny = dirY / len;

    var ovrBoost = 0.90 + ((player.ovr - 80) / 19) * 0.18;
    var speed = (180 + power * 185) * ovrBoost;

    b.owner = null;
    b.lastTouchTeam = player.isHome ? "home" : "away";
    b.lastShooter = player;
    b.shotType = shotType || "normal";
    b.pickupCooldown = 0.18;
    b.spin = 0;

    if (shotType === "blitz_curler") {
      speed *= 1.06;
      b.vz = 115 + power * 45;
      b.spin = (PITCH.CENTER_X - player.x) * 1.45;
    } else if (shotType === "low_screamer") {
      speed *= 1.24;
      b.z = 0;
      b.vz = 8;
    } else if (shotType === "through") {
      speed = (155 + power * 115) * ovrBoost;
      b.vz = 15;
    } else if (shotType === "pass") {
      speed = (145 + power * 105) * ovrBoost;
      b.vz = 10;
    } else {
      b.vz = 42 + power * 55;
    }

    b.vx = nx * speed;
    b.vy = ny * speed;
    SFX.kick(power, shotType);
  }

  function stepBallPhysics(state, dt, onGoalCallback) {
    var b = state.ball;
    if (b.pickupCooldown > 0) b.pickupCooldown -= dt;

    if (b.owner) {
      var o = b.owner;
      var dLen = Math.sqrt(o.dirX * o.dirX + o.dirY * o.dirY) || 1;
      b.x = o.x + (o.dirX / dLen) * 7;
      b.y = o.y + (o.dirY / dLen) * 7;
      b.z = 0;
      b.vx = o.vx;
      b.vy = o.vy;
      b.vz = 0;
      b.spin = 0;
      return;
    }

    if (Math.abs(b.spin) > 0.1) {
      b.vx += b.spin * dt;
      b.spin *= Math.pow(0.55, dt);
    }

    b.x += b.vx * dt;
    b.y += b.vy * dt;

    if (b.z > 0 || b.vz !== 0) {
      b.z += b.vz * dt;
      b.vz -= 290 * dt;
      if (b.z <= 0) {
        b.z = 0;
        if (Math.abs(b.vz) > 28) {
          b.vz = -b.vz * 0.45;
        } else {
          b.vz = 0;
        }
      }
    }

    var drag = b.z > 0 ? Math.pow(0.78, dt) : Math.pow(0.32, dt);
    b.vx *= drag;
    b.vy *= drag;

    var inGoalMouthX = Math.abs(b.x - PITCH.CENTER_X) <= PITCH.GOAL_HALF - 2;
    var underCrossbar = b.z <= 28;

    if (b.y <= PITCH.TOP && inGoalMouthX && underCrossbar) {
      onGoalCallback(true);
      return;
    }
    if (b.y >= PITCH.BOTTOM && inGoalMouthX && underCrossbar) {
      onGoalCallback(false);
      return;
    }

    var posts = [
      { x: PITCH.CENTER_X - PITCH.GOAL_HALF, y: PITCH.TOP },
      { x: PITCH.CENTER_X + PITCH.GOAL_HALF, y: PITCH.TOP },
      { x: PITCH.CENTER_X - PITCH.GOAL_HALF, y: PITCH.BOTTOM },
      { x: PITCH.CENTER_X + PITCH.GOAL_HALF, y: PITCH.BOTTOM }
    ];
    for (var i = 0; i < posts.length; i++) {
      var pt = posts[i];
      if (dist(b.x, b.y, pt.x, pt.y) < 6 && underCrossbar) {
        var ang = Math.atan2(b.y - pt.y, b.x - pt.x);
        var spd = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * 0.72;
        b.vx = Math.cos(ang) * spd;
        b.vy = Math.sin(ang) * spd;
        b.x = pt.x + Math.cos(ang) * 7;
        b.y = pt.y + Math.sin(ang) * 7;
        SFX.post();
      }
    }

    if (b.x < PITCH.LEFT + 4) {
      b.x = PITCH.LEFT + 4;
      b.vx = Math.abs(b.vx) * 0.78;
    } else if (b.x > PITCH.RIGHT - 4) {
      b.x = PITCH.RIGHT - 4;
      b.vx = -Math.abs(b.vx) * 0.78;
    }

    if (b.y < PITCH.TOP + 4) {
      b.y = PITCH.TOP + 4;
      b.vy = Math.abs(b.vy) * 0.75;
    } else if (b.y > PITCH.BOTTOM - 4) {
      b.y = PITCH.BOTTOM - 4;
      b.vy = -Math.abs(b.vy) * 0.75;
    }
  }

  global.FootBrawlEngine = {
    PITCH: PITCH,
    SFX: SFX,
    clamp: clamp,
    dist: dist,
    createMatchState: createMatchState,
    resetPositionsForKickoff: resetPositionsForKickoff,
    kickBall: kickBall,
    stepBallPhysics: stepBallPhysics
  };
})(window);