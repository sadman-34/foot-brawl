(function (global) {
  "use strict";

  // 3:4 Pitch Coordinate System (Logical 360 x 480)
  // Pitch bounds: x in [24, 336], y in [36, 444]
  var FORMATIONS = {
    "4-3-3": [
      { role: "GK",  x: 0.50, y: 0.96 },
      { role: "RB",  x: 0.84, y: 0.78 },
      { role: "CB",  x: 0.63, y: 0.81 },
      { role: "CB",  x: 0.37, y: 0.81 },
      { role: "LB",  x: 0.16, y: 0.78 },
      { role: "CDM", x: 0.50, y: 0.66 },
      { role: "CM",  x: 0.70, y: 0.57 },
      { role: "CM",  x: 0.30, y: 0.57 },
      { role: "RW",  x: 0.82, y: 0.38 },
      { role: "ST",  x: 0.50, y: 0.34 },
      { role: "LW",  x: 0.18, y: 0.38 }
    ],
    "4-3-1-2": [
      { role: "GK",  x: 0.50, y: 0.96 },
      { role: "RB",  x: 0.84, y: 0.78 },
      { role: "CB",  x: 0.63, y: 0.81 },
      { role: "CB",  x: 0.37, y: 0.81 },
      { role: "LB",  x: 0.16, y: 0.78 },
      { role: "CDM", x: 0.50, y: 0.67 },
      { role: "CM",  x: 0.72, y: 0.58 },
      { role: "CM",  x: 0.28, y: 0.58 },
      { role: "CAM", x: 0.50, y: 0.46 },
      { role: "ST",  x: 0.64, y: 0.34 },
      { role: "ST",  x: 0.36, y: 0.34 }
    ],
    "4-4-2": [
      { role: "GK",  x: 0.50, y: 0.96 },
      { role: "RB",  x: 0.84, y: 0.78 },
      { role: "CB",  x: 0.63, y: 0.81 },
      { role: "CB",  x: 0.37, y: 0.81 },
      { role: "LB",  x: 0.16, y: 0.78 },
      { role: "RM",  x: 0.83, y: 0.56 },
      { role: "CM",  x: 0.61, y: 0.60 },
      { role: "CM",  x: 0.39, y: 0.60 },
      { role: "LM",  x: 0.17, y: 0.56 },
      { role: "ST",  x: 0.63, y: 0.35 },
      { role: "ST",  x: 0.37, y: 0.35 }
    ],
    "4-2-3-1": [
      { role: "GK",  x: 0.50, y: 0.96 },
      { role: "RB",  x: 0.84, y: 0.78 },
      { role: "CB",  x: 0.63, y: 0.81 },
      { role: "CB",  x: 0.37, y: 0.81 },
      { role: "LB",  x: 0.16, y: 0.78 },
      { role: "CDM", x: 0.62, y: 0.66 },
      { role: "CDM", x: 0.38, y: 0.66 },
      { role: "RAM", x: 0.80, y: 0.48 },
      { role: "CAM", x: 0.50, y: 0.46 },
      { role: "LAM", x: 0.20, y: 0.48 },
      { role: "ST",  x: 0.50, y: 0.33 }
    ]
  };

  var TEAMS = [
    {
      id: "BAR09",
      short: "BAR",
      name: "Barcelona 2009",
      formation: "4-3-3",
      primary: "#9b1138",
      secondary: "#133b8c",
      shorts: "#133b8c",
      gkColor: "#28c76f",
      players: [
        { name: "Valdes",   ovr: 87, cel: "fist" },
        { name: "Alves",    ovr: 90, cel: "dance" },
        { name: "Pique",    ovr: 88, cel: "arms" },
        { name: "Puyol",    ovr: 90, cel: "roar" },
        { name: "Abidal",   ovr: 86, cel: "slide" },
        { name: "Busquets", ovr: 88, cel: "arms" },
        { name: "Xavi",     ovr: 93, cel: "point" },
        { name: "Iniesta",  ovr: 92, cel: "slide" },
        { name: "Messi",    ovr: 96, cel: "messi_sky" },
        { name: "Eto'o",    ovr: 91, cel: "flex" },
        { name: "Henry",    ovr: 90, cel: "henry_lean" }
      ]
    },
    {
      id: "RMA17",
      short: "RMA",
      name: "Real Madrid 2017",
      formation: "4-3-1-2",
      primary: "#f4f6f9",
      secondary: "#6a329f",
      shorts: "#f4f6f9",
      gkColor: "#ff9f1c",
      players: [
        { name: "Navas",     ovr: 88, cel: "fist" },
        { name: "Carvajal",  ovr: 88, cel: "roar" },
        { name: "Varane",    ovr: 87, cel: "slide" },
        { name: "Ramos",     ovr: 91, cel: "roar" },
        { name: "Marcelo",   ovr: 90, cel: "dance" },
        { name: "Casemiro",  ovr: 88, cel: "slide" },
        { name: "Kroos",     ovr: 91, cel: "arms" },
        { name: "Modric",    ovr: 92, cel: "point" },
        { name: "Isco",      ovr: 89, cel: "dance" },
        { name: "Benzema",   ovr: 90, cel: "arms" },
        { name: "Ronaldo",   ovr: 96, cel: "siuuu" }
      ]
    },
    {
      id: "MIL05",
      short: "MIL",
      name: "AC Milan 2005",
      formation: "4-3-1-2",
      primary: "#c8102e",
      secondary: "#111111",
      shorts: "#f5f5f5",
      gkColor: "#3a86ff",
      players: [
        { name: "Dida",       ovr: 88, cel: "fist" },
        { name: "Cafu",       ovr: 90, cel: "dance" },
        { name: "Nesta",      ovr: 92, cel: "arms" },
        { name: "Stam",       ovr: 89, cel: "roar" },
        { name: "Maldini",    ovr: 93, cel: "fist" },
        { name: "Gattuso",    ovr: 88, cel: "roar" },
        { name: "Pirlo",      ovr: 91, cel: "arms" },
        { name: "Seedorf",    ovr: 89, cel: "flex" },
        { name: "Kaka",       ovr: 94, cel: "kaka_sky" },
        { name: "Shevchenko", ovr: 92, cel: "slide" },
        { name: "Crespo",     ovr: 89, cel: "fist" }
      ]
    },
    {
      id: "MUN08",
      short: "MUN",
      name: "Man United 2008",
      formation: "4-3-3",
      primary: "#da291c",
      secondary: "#111111",
      shorts: "#ffffff",
      gkColor: "#00b4d8",
      players: [
        { name: "Van der Sar", ovr: 89, cel: "fist" },
        { name: "Brown",       ovr: 83, cel: "arms" },
        { name: "Ferdinand",   ovr: 90, cel: "roar" },
        { name: "Vidic",       ovr: 91, cel: "roar" },
        { name: "Evra",        ovr: 88, cel: "dance" },
        { name: "Hargreaves",  ovr: 85, cel: "slide" },
        { name: "Carrick",     ovr: 87, cel: "arms" },
        { name: "Scholes",     ovr: 90, cel: "point" },
        { name: "Ronaldo",     ovr: 95, cel: "siuuu" },
        { name: "Rooney",      ovr: 92, cel: "rooney_ko" },
        { name: "Tevez",       ovr: 89, cel: "dance" }
      ]
    },
    {
      id: "JUV05",
      short: "JUV",
      name: "Juventus 2005",
      formation: "4-4-2",
      primary: "#f2f2f2",
      secondary: "#121212",
      shorts: "#f2f2f2",
      gkColor: "#ffbe0b",
      players: [
        { name: "Buffon",      ovr: 93, cel: "roar" },
        { name: "Zebina",      ovr: 83, cel: "arms" },
        { name: "Thuram",      ovr: 90, cel: "fist" },
        { name: "Cannavaro",   ovr: 92, cel: "roar" },
        { name: "Zambrotta",   ovr: 89, cel: "slide" },
        { name: "Camoranesi",  ovr: 87, cel: "dance" },
        { name: "Emerson",     ovr: 88, cel: "arms" },
        { name: "Vieira",      ovr: 91, cel: "flex" },
        { name: "Nedved",      ovr: 92, cel: "slide" },
        { name: "Del Piero",   ovr: 91, cel: "tongue" },
        { name: "Ibrahimovic", ovr: 91, cel: "zlatan_arms" }
      ]
    },
    {
      id: "LIV19",
      short: "LIV",
      name: "Liverpool 2019",
      formation: "4-3-3",
      primary: "#c8102e",
      secondary: "#f6eb61",
      shorts: "#c8102e",
      gkColor: "#111111",
      players: [
        { name: "Alisson",          ovr: 90, cel: "fist" },
        { name: "Alexander-Arnold", ovr: 88, cel: "arms" },
        { name: "Matip",            ovr: 86, cel: "arms" },
        { name: "Van Dijk",         ovr: 93, cel: "arms" },
        { name: "Robertson",        ovr: 88, cel: "roar" },
        { name: "Fabinho",          ovr: 88, cel: "slide" },
        { name: "Henderson",        ovr: 87, cel: "roar" },
        { name: "Wijnaldum",        ovr: 87, cel: "dance" },
        { name: "Salah",            ovr: 93, cel: "salah_zen" },
        { name: "Firmino",          ovr: 89, cel: "kungfu" },
        { name: "Mane",             ovr: 91, cel: "slide" }
      ]
    },
    {
      id: "INT10",
      short: "INT",
      name: "Inter Milan 2010",
      formation: "4-2-3-1",
      primary: "#0055a5",
      secondary: "#111111",
      shorts: "#111111",
      gkColor: "#ff5400",
      players: [
        { name: "Julio Cesar",  ovr: 90, cel: "fist" },
        { name: "Maicon",       ovr: 91, cel: "roar" },
        { name: "Lucio",        ovr: 89, cel: "roar" },
        { name: "Samuel",       ovr: 89, cel: "fist" },
        { name: "Zanetti",      ovr: 90, cel: "arms" },
        { name: "Cambiasso",    ovr: 88, cel: "slide" },
        { name: "Thiago Motta", ovr: 86, cel: "arms" },
        { name: "Pandev",       ovr: 85, cel: "slide" },
        { name: "Sneijder",     ovr: 93, cel: "point" },
        { name: "Eto'o",        ovr: 91, cel: "flex" },
        { name: "Milito",       ovr: 92, cel: "roar" }
      ]
    },
    {
      id: "BAY20",
      short: "BAY",
      name: "Bayern Munich 2020",
      formation: "4-2-3-1",
      primary: "#dc052d",
      secondary: "#ffffff",
      shorts: "#dc052d",
      gkColor: "#38b000",
      players: [
        { name: "Neuer",       ovr: 92, cel: "fist" },
        { name: "Kimmich",     ovr: 90, cel: "roar" },
        { name: "Boateng",     ovr: 86, cel: "arms" },
        { name: "Alaba",       ovr: 88, cel: "slide" },
        { name: "Davies",      ovr: 88, cel: "backflip" },
        { name: "Goretzka",    ovr: 88, cel: "flex" },
        { name: "Thiago",      ovr: 90, cel: "dance" },
        { name: "Gnabry",      ovr: 88, cel: "stir" },
        { name: "Muller",      ovr: 90, cel: "roar" },
        { name: "Coman",       ovr: 87, cel: "slide" },
        { name: "Lewandowski", ovr: 95, cel: "lewa_x" }
      ]
    },
    {
      id: "CHE05",
      short: "CHE",
      name: "Chelsea 2005",
      formation: "4-3-3",
      primary: "#034694",
      secondary: "#ffffff",
      shorts: "#034694",
      gkColor: "#8338ec",
      players: [
        { name: "Cech",      ovr: 91, cel: "fist" },
        { name: "Ferreira",  ovr: 84, cel: "arms" },
        { name: "Carvalho",  ovr: 89, cel: "slide" },
        { name: "Terry",     ovr: 92, cel: "roar" },
        { name: "Gallas",    ovr: 87, cel: "arms" },
        { name: "Makelele",  ovr: 90, cel: "dance" },
        { name: "Lampard",   ovr: 93, cel: "point" },
        { name: "Tiago",     ovr: 85, cel: "slide" },
        { name: "Robben",    ovr: 90, cel: "slide" },
        { name: "Duff",      ovr: 87, cel: "arms" },
        { name: "Drogba",    ovr: 91, cel: "drogba_salute" }
      ]
    },
    {
      id: "ARS04",
      short: "ARS",
      name: "Arsenal 2004",
      formation: "4-4-2",
      primary: "#ef0107",
      secondary: "#ffffff",
      shorts: "#ffffff",
      gkColor: "#ffbe0b",
      players: [
        { name: "Lehmann",        ovr: 87, cel: "roar" },
        { name: "Lauren",         ovr: 85, cel: "arms" },
        { name: "Campbell",       ovr: 90, cel: "flex" },
        { name: "Toure",          ovr: 88, cel: "roar" },
        { name: "Cole",           ovr: 90, cel: "slide" },
        { name: "Ljungberg",      ovr: 88, cel: "slide" },
        { name: "Vieira",         ovr: 92, cel: "flex" },
        { name: "Gilberto Silva", ovr: 87, cel: "arms" },
        { name: "Pires",          ovr: 90, cel: "point" },
        { name: "Bergkamp",       ovr: 92, cel: "arms" },
        { name: "Henry",          ovr: 95, cel: "henry_lean" }
      ]
    },
    {
      id: "ALL99",
      short: "ALL",
      name: "All Star-XI",
      formation: "4-3-3",
      primary: "#111613",
      secondary: "#ffd700",
      shorts: "#111613",
      gkColor: "#39ff14",
      players: [
        { name: "Neuer",          ovr: 99, cel: "fist" },
        { name: "Cafu",           ovr: 99, cel: "dance" },
        { name: "Maldini",        ovr: 99, cel: "fist" },
        { name: "Ramos",          ovr: 99, cel: "roar" },
        { name: "Roberto Carlos", ovr: 99, cel: "flex" },
        { name: "Zidane",         ovr: 99, cel: "arms" },
        { name: "Maradona",       ovr: 99, cel: "fist" },
        { name: "Pele",           ovr: 99, cel: "pele_punch" },
        { name: "Messi",          ovr: 99, cel: "messi_sky" },
        { name: "Ronaldo",        ovr: 99, cel: "siuuu" },
        { name: "Neymar",         ovr: 99, cel: "neymar_dance" }
      ]
    }
  ];

  global.FootBrawlRoster = {
    FORMATIONS: FORMATIONS,
    TEAMS: TEAMS
  };
})(window);