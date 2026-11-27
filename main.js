(function (global) {
  "use strict";

  var Roster = global.FootBrawlRoster;
  var Engine = global.FootBrawlEngine;
  var AI = global.FootBrawlAI;
  var Celebrations = global.FootBrawlCelebrations;
  var Shootout = global.FootBrawlShootout;
  var PITCH = Engine.PITCH;
  var SFX = Engine.SFX;

  var canvas = document.getElementById("game-canvas");
  var ctx = canvas.getContext("2d");

  // UI DOM elements
  var hudTop = document.getElementById("hud-top");
  var hudBottom = document.getElementById("hud-bottom");
  var touchControls = document.getElementById("touch-controls");
  var lskLabel = document.getElementById("lsk-label");
  var midLabel = document.getElementById("mid-label");
  var rskLabel = document.getElementById("rsk-label");
  var powerFill = document.getElementById("power-bar-fill");

  // Detect MOCOR OS / CloudMosa / Feature Phone Keypad vs Touch/Desktop
  function detectFeaturePhone() {
    var ua = (navigator.userAgent || "").toLowerCase();
    var isMocor = ua.indexOf("mocor") !== -1 ||
                  ua.indexOf("cloudmosa") !== -1 ||
                  ua.indexOf("puffin") !== -1 ||
                  ua.indexOf("kaios") !== -1 ||
                  ua.indexOf("sprd") !== -1 ||
                  ua.indexOf("spreadtrum") !== -1;
    var hasTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
    return isMocor || !hasTouch;
  }

  var IS_KEYPAD_DEVICE = detectFeaturePhone();

  // Application & Game State
  var app = {
    screen: "TITLE", // TITLE | MODE | TEAM_HOME | TEAM_AWAY | DIFF | TIME | BRACKET | MATCH | PAUSE | FULLTIME
    mode: "QUICK",   // QUICK | TOURNAMENT | TRAINING
    menuIndex: 0,
    homeTeamIdx: 0,
    awayTeamIdx: 1,
    diffIdx: 1,
    timeIdx: 0,
    difficulties: ["Amateur", "Professional", "Legends"],
    durations: [3, 5],
    tournament: null,
    match: null,
    shootout: null,
    shootoutWinnerIsHome: null,
    keys: {},
    chargeAction: null, // "normal" | "low_screamer" | "blitz_curler"
    chargeValue: 0,
    bannerTimer: 0,
    bannerText: "",
    bannerSub: ""
  };

  function updateChromeVisibility() {
    var inMatch = (app.screen === "MATCH");
    hudTop.classList.toggle("hidden", !inMatch);
    hudBottom.classList.toggle("hidden", !inMatch || (app.shootout && app.shootout.active));
    touchControls.classList.toggle("hidden", IS_KEYPAD_DEVICE || !inMatch);

    if (app.screen === "MATCH") {
      if (app.shootout && app.shootout.active) {
        lskLabel.textContent = "* AIM";
        midLabel.textContent = "SHOOTOUT";
        rskLabel.textContent = "# PAUSE";
      } else {
        lskLabel.textContent = "* SWITCH";
        midLabel.textContent = app.mode === "TRAINING" ? "TRAINING" : app.match.difficulty.toUpperCase();
        rskLabel.textContent = "# PAUSE";
      }
    } else if (app.screen === "PAUSE") {
      lskLabel.textContent = "* RESUME";
      midLabel.textContent = "PAUSED";
      rskLabel.textContent = "# QUIT";
    } else {
      lskLabel.textContent = "* SELECT";
      midLabel.textContent = "FOOTBRAWL!";
      rskLabel.textContent = "# BACK";
    }
  }

  function showGoalBanner(mainText, subText, seconds) {
    app.bannerText = mainText;
    app.bannerSub = subText || "";
    app.bannerTimer = seconds || 2.5;
  }

  // Tournament Bracket Builder (8-Team Knockout)
  function initTournament(playerTeamIdx) {
    var indices = [playerTeamIdx];
    while (indices.length < 8) {
      var r = Math.floor(Math.random() * Roster.TEAMS.length);
      if (indices.indexOf(r) === -1) indices.push(r);
    }
    app.tournament = {
      roundName: "QUARTER-FINALS",
      playerTeamIdx: playerTeamIdx,
      teams: indices,
      champion: null
    };
  }

  function startMatch(homeIdx, awayIdx) {
    var home = Roster.TEAMS[homeIdx];
    var away = Roster.TEAMS[awayIdx];
    var diff = app.difficulties[app.diffIdx];
    var mins = app.durations[app.timeIdx];

    app.match = Engine.createMatchState(home, away, diff, mins);
    app.shootout = null;
    app.shootoutWinnerIsHome = null;
    Engine.resetPositionsForKickoff(app.match, true);
    app.chargeAction = null;
    app.chargeValue = 0;
    app.screen = "MATCH";
    updateChromeVisibility();
    SFX.whistle();
  }

  function handleGoalScored(homeScored) {
    var m = app.match;
    if (!m || m.celebration) return;

    if (homeScored) m.homeScore++;
    else m.awayScore++;

    var scorer = m.ball.lastShooter || (homeScored ? m.homePlayers[9] : m.awayPlayers[9]);
    var shotType = m.ball.shotType;

    // Trigger BLITZ CURLER! or LOW SCREAMER! ONLY when that shot actually scores
    if (shotType === "blitz_curler") {
      showGoalBanner("BLITZ CURLER!", scorer.name.toUpperCase() + " BENDS IT IN!", 4.2);
    } else if (shotType === "low_screamer") {
      showGoalBanner("LOW SCREAMER!", scorer.name.toUpperCase() + " ROCKET!", 4.2);
    } else {
      showGoalBanner("GOAL!!", scorer.name.toUpperCase(), 3.8);
    }

    SFX.goal();
    m.celebration = Celebrations.createCelebration(scorer, homeScored, 4.5);
  }

  // Smart Assist: calculates ideal pass power by distance
  function calcSmartPassPower(distPx, through) {
    var base = through ? 0.56 : 0.42;
    var span = through ? 0.34 : 0.38;
    var ratio = Engine.clamp((distPx - 24) / 180, 0, 1);
    return Engine.clamp(base + ratio * span, 0.35, 0.92);
  }

  // Smart Assist: calculates ideal shot power & corner aim
  function calcSmartShot(m, p, shotType) {
    var awayGK = m.awayPlayers[0];
    var gkX = awayGK ? awayGK.x : PITCH.CENTER_X;
    var aimX = gkX > PITCH.CENTER_X ? (PITCH.CENTER_X - 24) : (PITCH.CENTER_X + 24);
    aimX = Engine.clamp(aimX + (p.dirX || 0) * 8, PITCH.CENTER_X - PITCH.GOAL_HALF + 6, PITCH.CENTER_X + PITCH.GOAL_HALF - 6);
    var aimY = PITCH.TOP;

    var d = Engine.dist(p.x, p.y, aimX, aimY);
    var distRatio = Engine.clamp((d - 45) / 240, 0, 1);
    var pwr = 0.58 + distRatio * 0.34;

    if (shotType === "low_screamer") {
      pwr = Engine.clamp(pwr + 0.08, 0.65, 0.98);
    } else if (shotType === "blitz_curler") {
      pwr = Engine.clamp(pwr + 0.04, 0.60, 0.95);
    }

    return { aimX: aimX, aimY: aimY, power: pwr };
  }

  function executePlayerPass(through) {
    var m = app.match;
    var p = m.controlled;
    if (!p || m.ball.owner !== p) return;

    var dirX = p.dirX || 0;
    var dirY = p.dirY || -1;
    var bestMate = null;
    var bestScore = -999;

    for (var i = 1; i < m.homePlayers.length; i++) {
      var mate = m.homePlayers[i];
      if (mate === p) continue;
      var dx = mate.x - p.x;
      var dy = mate.y - p.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < 16 || d > 220) continue;
      var dot = (dx / d) * dirX + (dy / d) * dirY;
      if (dot > 0.20) {
        var score = dot * 120 - d * 0.22;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
    }

    if (bestMate) {
      var leadY = through ? -26 : 0;
      var tx = bestMate.x - p.x;
      var ty = (bestMate.y + leadY) - p.y;
      var distPx = Math.sqrt(tx * tx + ty * ty);
      var smartPwr = calcSmartPassPower(distPx, through);
      app.chargeAction = through ? "through" : "pass";
      app.chargeValue = smartPwr;
      Engine.kickBall(m, p, tx, ty, smartPwr, through ? "through" : "pass");
      m.controlled = bestMate;
    } else {
      var fallbackPwr = through ? 0.68 : 0.52;
      app.chargeAction = through ? "through" : "pass";
      app.chargeValue = fallbackPwr;
      Engine.kickBall(m, p, dirX, dirY, fallbackPwr, through ? "through" : "pass");
    }
  }

  function executeSmartShot(shotType) {
    var m = app.match;
    var p = m.controlled;
    if (!p || m.ball.owner !== p) return;

    var plan = calcSmartShot(m, p, shotType);
    app.chargeAction = shotType;
    app.chargeValue = plan.power;
    Engine.kickBall(m, p, plan.aimX - p.x, plan.aimY - p.y, plan.power, shotType);
  }

  function performTackleOrSwitch() {
    var m = app.match;
    var p = m.controlled;
    if (!p) return;

    if (m.ball.owner && !m.ball.owner.isHome) {
      var target = m.ball.owner;
      var dx = target.x - p.x;
      var dy = target.y - p.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 34) {
        p.x += (dx / d) * 14;
        p.y += (dy / d) * 14;
        if (Engine.dist(p.x, p.y, target.x, target.y) < 14) {
          target.stunTimer = 0.5;
          m.ball.owner = p;
          m.ball.lastTouchTeam = "home";
          m.ball.pickupCooldown = 0.25;
          SFX.blip();
        }
      }
    } else if (!m.ball.owner) {
      var nearest = AI.findClosestPlayer(m.homePlayers, m.ball.x, m.ball.y, true);
      if (nearest) m.controlled = nearest;
    }
  }

  // Physical Keypad & Keyboard Mapping
  function onKeyDown(e) {
    var key = e.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "#"].indexOf(key) !== -1) {
      e.preventDefault();
    }
    if (app.keys[key]) return;
    app.keys[key] = true;

    if (app.screen !== "MATCH") {
      handleMenuKey(key);
      return;
    }

    // RSK (#): Pause anytime during match/shootout
    if (key === "#") {
      app.screen = "PAUSE";
      app.menuIndex = 0;
      updateChromeVisibility();
      return;
    }

    // Penalty Shootout input handling
    if (app.shootout && app.shootout.active) {
      if (key === "1" || key === "5") {
        Shootout.triggerPlayerPenaltyShot(app.shootout, app.match, "normal");
      } else if (key === "3") {
        Shootout.triggerPlayerPenaltyShot(app.shootout, app.match, "low_screamer");
      } else if (key === "7" || key === "9") {
        Shootout.triggerPlayerPenaltyShot(app.shootout, app.match, "blitz_curler");
      } else if (key === "*") {
        app.shootout.aimDir *= -1;
        SFX.blip();
      }
      return;
    }

    var m = app.match;
    if (m.celebration) return;

    // LSK (*): Switch controlled outfielder
    if (key === "*") {
      var closest = AI.findClosestPlayer(m.homePlayers, m.ball.x, m.ball.y, true);
      if (closest) m.controlled = closest;
      SFX.blip();
      return;
    }

    var inPossession = m.ball.owner && m.ball.owner.isHome;

    // 5: Auto-Power Pass
    if (key === "5") {
      if (inPossession) executePlayerPass(false);
      else performTackleOrSwitch();
    }
    // 0: Auto-Power Through Pass
    else if (key === "0") {
      if (inPossession) executePlayerPass(true);
    }
    // 1: Auto-Power Normal Shot / Match Up
    else if (key === "1") {
      if (inPossession) executeSmartShot("normal");
      else performTackleOrSwitch();
    }
    // 3: Auto-Power Low Screamer / Auto Press
    else if (key === "3") {
      if (inPossession) executeSmartShot("low_screamer");
    }
    // 7 or 9: Auto-Power Blitz Curler / Tackle
    else if (key === "7" || key === "9") {
      if (inPossession) executeSmartShot("blitz_curler");
      else performTackleOrSwitch();
    }
  }

  function onKeyUp(e) {
    var key = e.key;
    delete app.keys[key];
  }

  function handleMenuKey(key) {
    var up = key === "ArrowUp" || key === "2";
    var down = key === "ArrowDown" || key === "8";
    var ok = key === "5" || key === "Enter" || key === "*";
    var back = key === "#" || key === "Escape" || key === "Backspace";

    if (up || down) SFX.blip();

    if (app.screen === "TITLE") {
      if (ok) {
        app.screen = "MODE";
        app.menuIndex = 0;
        SFX.whistle();
        updateChromeVisibility();
      }
      return;
    }

    if (app.screen === "MODE") {
      if (up) app.menuIndex = (app.menuIndex + 2) % 3;
      if (down) app.menuIndex = (app.menuIndex + 1) % 3;
      if (back) { app.screen = "TITLE"; updateChromeVisibility(); }
      if (ok) {
        app.mode = ["QUICK", "TOURNAMENT", "TRAINING"][app.menuIndex];
        app.screen = "TEAM_HOME";
        app.menuIndex = app.homeTeamIdx;
        updateChromeVisibility();
      }
      return;
    }

    if (app.screen === "TEAM_HOME") {
      var total = Roster.TEAMS.length;
      if (up) app.menuIndex = (app.menuIndex + total - 1) % total;
      if (down) app.menuIndex = (app.menuIndex + 1) % total;
      if (back) { app.screen = "MODE"; app.menuIndex = 0; updateChromeVisibility(); }
      if (ok) {
        app.homeTeamIdx = app.menuIndex;
        if (app.mode === "QUICK") {
          app.screen = "TEAM_AWAY";
          app.menuIndex = (app.homeTeamIdx + 1) % total;
        } else if (app.mode === "TOURNAMENT") {
          app.screen = "DIFF";
          app.menuIndex = app.diffIdx;
        } else {
          app.awayTeamIdx = (app.homeTeamIdx + 1) % total;
          startMatch(app.homeTeamIdx, app.awayTeamIdx);
        }
        updateChromeVisibility();
      }
      return;
    }

    if (app.screen === "TEAM_AWAY") {
      var count = Roster.TEAMS.length;
      if (up) app.menuIndex = (app.menuIndex + count - 1) % count;
      if (down) app.menuIndex = (app.menuIndex + 1) % count;
      if (back) { app.screen = "TEAM_HOME"; app.menuIndex = app.homeTeamIdx; updateChromeVisibility(); }
      if (ok) {
        app.awayTeamIdx = app.menuIndex;
        app.screen = "DIFF";
        app.menuIndex = app.diffIdx;
        updateChromeVisibility();
      }
      return;
    }

    if (app.screen === "DIFF") {
      if (up) app.menuIndex = (app.menuIndex + 2) % 3;
      if (down) app.menuIndex = (app.menuIndex + 1) % 3;
      if (back) { app.screen = app.mode === "QUICK" ? "TEAM_AWAY" : "TEAM_HOME"; updateChromeVisibility(); }
      if (ok) {
        app.diffIdx = app.menuIndex;
        app.screen = "TIME";
        app.menuIndex = app.timeIdx;
        updateChromeVisibility();
      }
      return;
    }

    if (app.screen === "TIME") {
      if (up || down) app.menuIndex = (app.menuIndex + 1) % 2;
      if (back) { app.screen = "DIFF"; app.menuIndex = app.diffIdx; updateChromeVisibility(); }
      if (ok) {
        app.timeIdx = app.menuIndex;
        if (app.mode === "TOURNAMENT") {
          initTournament(app.homeTeamIdx);
          app.screen = "BRACKET";
        } else {
          startMatch(app.homeTeamIdx, app.awayTeamIdx);
        }
        updateChromeVisibility();
      }
      return;
    }

    if (app.screen === "BRACKET") {
      if (back) { app.screen = "MODE"; app.menuIndex = 1; updateChromeVisibility(); }
      if (ok) {
        var t = app.tournament;
        if (t.champion !== null || t.teams.indexOf(t.playerTeamIdx) === -1) {
          app.screen = "TITLE";
          updateChromeVisibility();
        } else {
          var pPos = t.teams.indexOf(t.playerTeamIdx);
          var oppPos = (pPos % 2 === 0) ? pPos + 1 : pPos - 1;
          startMatch(t.playerTeamIdx, t.teams[oppPos]);
        }
      }
      return;
    }

    if (app.screen === "PAUSE") {
      if (up || down) app.menuIndex = (app.menuIndex + 1) % 2;
      if (back || (ok && app.menuIndex === 0)) {
        app.screen = "MATCH";
        updateChromeVisibility();
      } else if (ok && app.menuIndex === 1) {
        app.shootout = null;
        app.screen = "TITLE";
        updateChromeVisibility();
      }
      return;
    }

    if (app.screen === "FULLTIME") {
      if (ok || back) {
        if (app.mode === "TOURNAMENT" && app.tournament) {
          advanceTournament();
          app.screen = "BRACKET";
        } else {
          app.screen = "TITLE";
        }
        updateChromeVisibility();
      }
    }
  }

  function advanceTournament() {
    var t = app.tournament;
    var m = app.match;
    var playerWon = (app.shootoutWinnerIsHome !== null)
      ? app.shootoutWinnerIsHome
      : (m.homeScore > m.awayScore);

    if (!playerWon) {
      t.teams = [];
      return;
    }

    var nextTeams = [t.playerTeamIdx];
    for (var i = 0; i < t.teams.length; i += 2) {
      var a = t.teams[i];
      var b = t.teams[i + 1];
      if (a === t.playerTeamIdx || b === t.playerTeamIdx) continue;
      nextTeams.push(Math.random() < 0.5 ? a : b);
    }

    t.teams = nextTeams;
    if (t.teams.length === 1) {
      t.champion = t.playerTeamIdx;
      t.roundName = "CHAMPIONS!";
    } else if (t.teams.length === 2) {
      t.roundName = "GRAND FINAL";
    } else {
      t.roundName = "SEMI-FINALS";
    }
  }

  // Fixed-Timestep Simulation Update
  function updateMatch(dt) {
    var m = app.match;
    if (!m) return;

    if (app.bannerTimer > 0) app.bannerTimer -= dt;

    // Penalty Shootout mode for tied Knockout Tournament matches
    if (app.shootout && app.shootout.active) {
      Shootout.stepShootout(app.shootout, m, dt, app.keys, function (homeWon) {
        app.shootoutWinnerIsHome = homeWon;
        app.screen = "FULLTIME";
        updateChromeVisibility();
      });
      syncMatchHUD();
      return;
    }

    // Goal celebration sequence (strictly capped <= 10s)
    if (m.celebration) {
      m.celebration.timer -= dt;
      if (m.celebration.timer <= 0) {
        var wasHomeGoal = m.celebration.homeScored;
        m.celebration = null;
        Engine.resetPositionsForKickoff(m, !wasHomeGoal);
        SFX.whistle();
      }
      return;
    }

    // Match Clock (Training mode runs open-ended)
    if (app.mode !== "TRAINING") {
      var halfDuration = m.totalSeconds / 2;
      m.elapsed += dt;

      if (m.half === 1 && m.elapsed >= halfDuration) {
        m.half = 2;
        m.elapsed = halfDuration;
        SFX.whistle();
        showGoalBanner("HALF TIME", "SECOND HALF KICKOFF", 2.0);
        Engine.resetPositionsForKickoff(m, false);
        return;
      }

      if (m.half === 2 && m.elapsed >= m.totalSeconds) {
        m.elapsed = m.totalSeconds;
        SFX.whistle();
        if (app.mode === "TOURNAMENT" && m.homeScore === m.awayScore) {
          app.shootout = Shootout.createShootoutState(m);
          updateChromeVisibility();
          return;
        }
        app.screen = "FULLTIME";
        updateChromeVisibility();
        return;
      }
    }

    // Decay auto-power bar smoothly after a kick so the player sees the smart power used
    if (app.chargeValue > 0 && !(m.ball.owner && m.ball.owner.isHome)) {
      app.chargeValue = Math.max(0, app.chargeValue - dt * 0.65);
    }

    // Human controlled outfielder movement (D-Pad or 2/4/6/8)
    var p = m.controlled;
    if (p && !p.isGK) {
      var ix = 0;
      var iy = 0;
      if (app.keys.ArrowLeft || app.keys["4"]) ix -= 1;
      if (app.keys.ArrowRight || app.keys["6"]) ix += 1;
      if (app.keys.ArrowUp || app.keys["2"]) iy -= 1;
      if (app.keys.ArrowDown || app.keys["8"]) iy += 1;

      if (ix !== 0 || iy !== 0) {
        var len = Math.sqrt(ix * ix + iy * iy);
        var nx = ix / len;
        var ny = iy / len;
        var spd = p.baseSpeed * 1.04;
        p.vx = nx * spd;
        p.vy = ny * spd;
        p.x = Engine.clamp(p.x + p.vx * dt, PITCH.LEFT + 6, PITCH.RIGHT - 6);
        p.y = Engine.clamp(p.y + p.vy * dt, PITCH.TOP + 6, PITCH.BOTTOM - 6);
        p.dirX = nx;
        p.dirY = ny;
        p.animPhase += dt * 11;
      } else {
        p.vx = 0;
        p.vy = 0;
      }

      var b = m.ball;
      if (!b.owner && b.pickupCooldown <= 0 && b.z <= 18 && Engine.dist(p.x, p.y, b.x, b.y) < 12) {
        b.owner = p;
        b.lastTouchTeam = "home";
      }
    }

    var autoPress = !!app.keys["3"] && !(m.ball.owner && m.ball.owner.isHome);
    AI.stepAllAI(m, dt, autoPress);
    Engine.stepBallPhysics(m, dt, handleGoalScored);
    syncMatchHUD();
  }

  function syncMatchHUD() {
    var m = app.match;
    document.getElementById("hud-home-badge").style.background = m.homeTeam.primary;
    document.getElementById("hud-home-name").textContent = m.homeTeam.short;
    document.getElementById("hud-home-score").textContent = m.homeScore;

    document.getElementById("hud-away-badge").style.background = m.awayTeam.primary;
    document.getElementById("hud-away-name").textContent = m.awayTeam.short;
    document.getElementById("hud-away-score").textContent = m.awayScore;

    document.getElementById("hud-half").textContent =
      (app.shootout && app.shootout.active) ? "PEN" : (app.mode === "TRAINING" ? "TRN" : (m.half + "H"));

    var simMinutes = app.mode === "TRAINING" ? 0 : Math.floor((m.elapsed / m.totalSeconds) * 90);
    var simSeconds = app.mode === "TRAINING" ? Math.floor(m.elapsed % 60) : Math.floor(((m.elapsed / m.totalSeconds) * 5400) % 60);
    document.getElementById("hud-time").textContent =
      (simMinutes < 10 ? "0" : "") + simMinutes + ":" + (simSeconds < 10 ? "0" : "") + simSeconds;

    if (m.controlled) {
      document.getElementById("hud-player-tag").textContent =
        m.controlled.name.toUpperCase() + " " + m.controlled.ovr;
    }
    powerFill.style.width = Math.round(app.chargeValue * 100) + "%";
  }

  // =========================================================================
  // 2D / PSEUDO-3D RETRO CANVAS RENDERER (360 x 480)
  // =========================================================================
  function drawPitch() {
    var stripeH = PITCH.HEIGHT / 10;
    for (var i = 0; i < 10; i++) {
      ctx.fillStyle = (i % 2 === 0) ? "#1b6b34" : "#175e2d";
      ctx.fillRect(PITCH.LEFT, PITCH.TOP + i * stripeH, PITCH.WIDTH, stripeH + 1);
    }

    ctx.strokeStyle = "#e8f5e9";
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH.LEFT, PITCH.TOP, PITCH.WIDTH, PITCH.HEIGHT);

    ctx.beginPath();
    ctx.moveTo(PITCH.LEFT, PITCH.CENTER_Y);
    ctx.lineTo(PITCH.RIGHT, PITCH.CENTER_Y);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(PITCH.CENTER_X, PITCH.CENTER_Y, 38, 0, Math.PI * 2);
    ctx.stroke();

    var boxW = 148;
    var boxH = 56;
    ctx.strokeRect(PITCH.CENTER_X - boxW / 2, PITCH.TOP, boxW, boxH);
    ctx.strokeRect(PITCH.CENTER_X - boxW / 2, PITCH.BOTTOM - boxH, boxW, boxH);

    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.strokeStyle = "#ffffff";
    ctx.fillRect(PITCH.CENTER_X - PITCH.GOAL_HALF, PITCH.TOP - PITCH.GOAL_DEPTH, PITCH.GOAL_WIDTH, PITCH.GOAL_DEPTH);
    ctx.strokeRect(PITCH.CENTER_X - PITCH.GOAL_HALF, PITCH.TOP - PITCH.GOAL_DEPTH, PITCH.GOAL_WIDTH, PITCH.GOAL_DEPTH);

    ctx.fillRect(PITCH.CENTER_X - PITCH.GOAL_HALF, PITCH.BOTTOM, PITCH.GOAL_WIDTH, PITCH.GOAL_DEPTH);
    ctx.strokeRect(PITCH.CENTER_X - PITCH.GOAL_HALF, PITCH.BOTTOM, PITCH.GOAL_WIDTH, PITCH.GOAL_DEPTH);
  }

  function drawPlayer(p, team, isControlled, cel) {
    var x = p.x;
    var y = p.y;
    var bob = Math.abs(Math.sin(p.animPhase)) * 2;

    if (cel && cel.scorer === p) {
      Celebrations.renderSignaturePose(ctx, cel, x, y, bob, p.isGK ? team.gkColor : team.primary, team.secondary);
      return;
    }

    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isControlled) {
      ctx.strokeStyle = "#39ff14";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = p.isGK ? team.gkColor : team.primary;
    ctx.fillRect(x - 4.5, y - 6 - bob, 9, 8);

    if (!p.isGK) {
      ctx.fillStyle = team.secondary;
      ctx.fillRect(x - 1.5, y - 6 - bob, 3, 8);
    }

    ctx.fillStyle = "#f1c27d";
    ctx.beginPath();
    ctx.arc(x, y - 9.5 - bob, 3.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBall(b) {
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 3, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    var drawY = b.y - b.z * 0.65;
    var r = 3.8 + b.z * 0.04;

    if (!b.owner && (b.shotType === "blitz_curler" || b.shotType === "low_screamer")) {
      ctx.fillStyle = b.shotType === "blitz_curler" ? "rgba(212,76,255,0.45)" : "rgba(255,170,0,0.5)";
      ctx.beginPath();
      ctx.arc(b.x - b.vx * 0.025, drawY - b.vy * 0.025, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(b.x, drawY, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#111";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function renderMatch() {
    var m = app.match;
    ctx.fillStyle = "#0b170f";
    ctx.fillRect(0, 0, 360, 480);

    drawPitch();

    if (app.shootout && app.shootout.active) {
      drawBall(m.ball);
      Shootout.renderShootoutOverlay(ctx, app.shootout);
      return;
    }

    var entities = m.homePlayers.concat(m.awayPlayers);
    entities.sort(function (a, b) { return a.y - b.y; });

    for (var i = 0; i < entities.length; i++) {
      var p = entities[i];
      var team = p.isHome ? m.homeTeam : m.awayTeam;
      drawPlayer(p, team, p === m.controlled, m.celebration);
    }

    drawBall(m.ball);

    if (m.celebration) {
      Celebrations.renderStadiumCelebrationFX(ctx, m.celebration);
    }

    if (app.bannerTimer > 0) {
      ctx.fillStyle = "rgba(6, 12, 8, 0.88)";
      ctx.fillRect(24, 198, 312, 66);
      ctx.strokeStyle = "#39ff14";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 198, 312, 66);

      ctx.fillStyle = "#39ff14";
      ctx.font = "bold 22px monospace";
      ctx.textAlign = "center";
      ctx.fillText(app.bannerText, 180, 228);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px monospace";
      ctx.fillText(app.bannerSub, 180, 249);
    }
  }

  function renderMenuScreen() {
    ctx.fillStyle = "#08100b";
    ctx.fillRect(0, 0, 360, 480);

    ctx.strokeStyle = "rgba(57, 255, 20, 0.08)";
    ctx.lineWidth = 1;
    for (var gx = 0; gx < 360; gx += 24) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, 480); ctx.stroke();
    }
    for (var gy = 0; gy < 480; gy += 24) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(360, gy); ctx.stroke();
    }

    ctx.textAlign = "center";

    if (app.screen === "TITLE") {
      ctx.fillStyle = "#39ff14";
      ctx.font = "bold 36px monospace";
      ctx.fillText("FOOTBRAWL!", 180, 155);

      ctx.fillStyle = "#b8e6be";
      ctx.font = "12px monospace";
      ctx.fillText("NON-STOP ARCADE 11v11", 180, 182);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px monospace";
      ctx.fillText("PRESS [5] OR [*] TO START", 180, 275);

      ctx.fillStyle = "#7ea885";
      ctx.font = "10px monospace";
      ctx.fillText("2468:MOVE  5:PASS  0:THROUGH", 180, 345);
      ctx.fillText("1:SHOOT  3:SCREAMER  7/9:CURLER", 180, 362);
      return;
    }

    var title = "";
    var items = [];

    if (app.screen === "MODE") {
      title = "SELECT MODE";
      items = ["QUICK MATCH", "KNOCKOUT TOURNAMENT", "TRAINING PITCH"];
    } else if (app.screen === "TEAM_HOME" || app.screen === "TEAM_AWAY") {
      title = app.screen === "TEAM_HOME" ? "YOUR TEAM (11 XI)" : "OPPONENT TEAM";
      items = Roster.TEAMS.map(function (t) { return t.name + " [" + t.formation + "]"; });
    } else if (app.screen === "DIFF") {
      title = "SELECT DIFFICULTY";
      items = ["AMATEUR", "PROFESSIONAL", "LEGENDS"];
    } else if (app.screen === "TIME") {
      title = "MATCH DURATION";
      items = ["3 MINUTES (1:30 / HALF)", "5 MINUTES (2:30 / HALF)"];
    } else if (app.screen === "PAUSE") {
      title = "MATCH PAUSED";
      items = ["RESUME MATCH", "QUIT TO MENU"];
    } else if (app.screen === "BRACKET") {
      var tr = app.tournament;
      title = tr.roundName;
      if (tr.champion !== null) {
        items = ["CHAMPION: " + Roster.TEAMS[tr.champion].name, "PRESS [5] FOR TITLE"];
      } else if (tr.teams.indexOf(tr.playerTeamIdx) === -1) {
        items = ["ELIMINATED!", "PRESS [5] FOR TITLE"];
      } else {
        for (var k = 0; k < tr.teams.length; k += 2) {
          items.push(Roster.TEAMS[tr.teams[k]].short + "  VS  " + Roster.TEAMS[tr.teams[k + 1]].short);
        }
      }
    } else if (app.screen === "FULLTIME") {
      var m = app.match;
      title = "FULL TIME";
      items = [
        m.homeTeam.name + "  " + m.homeScore,
        m.awayTeam.name + "  " + m.awayScore,
        app.shootout ? ("PENS: " + app.shootout.homeGoals + " - " + app.shootout.awayGoals) : "PRESS [5] TO CONTINUE"
      ];
    }

    ctx.fillStyle = "#39ff14";
    ctx.font = "bold 18px monospace";
    ctx.fillText(title, 180, 56);

    var startY = 98;
    var rowH = 28;
    for (var i = 0; i < items.length; i++) {
      var y = startY + i * rowH;
      var selected = (i === app.menuIndex) && (app.screen !== "BRACKET" && app.screen !== "FULLTIME");
      if (selected) {
        ctx.fillStyle = "#39ff14";
        ctx.fillRect(28, y - 17, 304, 23);
        ctx.fillStyle = "#060c08";
      } else {
        ctx.fillStyle = "#dff5e3";
      }
      ctx.font = "bold 12px monospace";
      ctx.fillText(items[i], 180, y);
    }
  }

  var tBtns = document.querySelectorAll(".t-btn");
  for (var tb = 0; tb < tBtns.length; tb++) {
    (function (btn) {
      var k = btn.getAttribute("data-key");
      btn.addEventListener("touchstart", function (e) { e.preventDefault(); onKeyDown({ key: k, preventDefault: function () {} }); });
      btn.addEventListener("touchend", function (e) { e.preventDefault(); onKeyUp({ key: k }); });
      btn.addEventListener("mousedown", function () { onKeyDown({ key: k, preventDefault: function () {} }); });
      btn.addEventListener("mouseup", function () { onKeyUp({ key: k }); });
    })(tBtns[tb]);
  }

  window.addEventListener("keydown", onKeyDown, { passive: false });
  window.addEventListener("keyup", onKeyUp);

  var lastTime = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (app.screen === "MATCH") {
      updateMatch(dt);
      renderMatch();
    } else {
      renderMenuScreen();
    }

    requestAnimationFrame(loop);
  }

  global.FootBrawlApp = {
    startQuickMatch: function (homeIdx, awayIdx, diffIdx, timeIdx) {
      app.mode = "QUICK";
      app.homeTeamIdx = homeIdx || 0;
      app.awayTeamIdx = awayIdx || 1;
      app.diffIdx = typeof diffIdx === "number" ? diffIdx : 1;
      app.timeIdx = typeof timeIdx === "number" ? timeIdx : 0;
      startMatch(app.homeTeamIdx, app.awayTeamIdx);
    }
  };

  updateChromeVisibility();
  requestAnimationFrame(loop);
})(window);