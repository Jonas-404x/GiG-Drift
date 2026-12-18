/* Zweiter Fahrer zum Ausprobieren: node tests/mate.js CODE [url]. Fährt mit auffälligem S15 Kreise und blitzt. */
const { io } = require("socket.io-client");
const [, , code, url = "http://localhost:8095"] = process.argv, s = io(url);
const look = { car: "s15", paint: "#6a2fb0", wheel: "r34", rim: "#d9a520", lift: -3, camF: 8, camR: 5, wing: "wing_gt", front: "front_race", finish: "carbon", strobe: "all", strobeP: "twin", glow: "#16f0e0", plate: "kei", pNum: "15" };
let round = null, seq = 0;
s.emit("join", { code, name: "Testfahrer", look }, (r) => console.log(r));
s.on("room", (r) => {
  if (r.round?.id !== round) {
    round = r.round?.id;
    setTimeout(() => s.emit("input", { roundId: round, action: "lights", value: 17 }), 4000);
  }
});
setInterval(() => round && s.emit("input", { kind: "controls", roundId: round, axis: 0.6, throttle: 0.45, tilt: 0, drift: false, seq: ++seq }), 50);
setTimeout(() => process.exit(), 90000);
