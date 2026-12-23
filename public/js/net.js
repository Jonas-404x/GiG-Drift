/* Verbindung zum Spielserver: Lobby-Ereignisse und Uhrenabgleich. */
const script = (src) => new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = src;
  s.onload = ok;
  s.onerror = () => (s.remove(), no(new Error("Kein Server erreichbar.")));
  document.head.append(s);
});

export class Net {
  async connect() {
    if (this.socket?.connected) return;
    if (!window.io) await script("socket.io/socket.io.js");
    this.socket ??= window.io({ autoConnect: false, transports: ["websocket", "polling"], path: new URL("socket.io", location.href).pathname }) // relativ: auch unter /drift/ auf dem gemeinsamen Server;
    if (!this.bound) {
      this.bound = true;
      this.socket.on("room", (r) => ((this.room = r), this.onroom?.(r)));
      this.socket.on("disconnect", () => ((this.room = null), this.onlost?.()));
    }
    this.socket.connect();
    await new Promise((ok, no) => {
      if (this.socket.connected) return ok();
      const t = setTimeout(() => no(new Error("Der Server antwortet nicht.")), 8000);
      this.socket.once("connect", () => (clearTimeout(t), ok()));
    });
    this.id = this.socket.id;
    this.samples = [];
    for (let i = 0; i < 4; i++) await this.sync();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.socket.connected && this.sync(), 2500);
  }
  async sync() {
    const a = performance.now(), r = await this.ask("clock"), b = performance.now();
    if (!r.ok) return;
    this.samples.push({ rtt: b - a, off: r.now + (b - a) / 2 - b });
    if (this.samples.length > 12) this.samples.shift();
    // Die schnellste Messung trifft die Uhr am genauesten
    const best = this.samples.reduce((m, s) => (s.rtt < m.rtt ? s : m));
    this.offset = this.offset === undefined || Math.abs(this.offset - best.off) > 80 ? best.off : this.offset + (best.off - this.offset) * 0.3;
    this.ping = [...this.samples].sort((x, y) => x.rtt - y.rtt)[this.samples.length >> 1].rtt;
  }
  ask(event, data = {}, wait = 6000) {
    return new Promise((ok) => this.socket.timeout(wait).emit(event, data, (e, r) => ok(e ? { ok: false, error: "Keine Antwort vom Server." } : r)));
  }
  serverNow() {
    return performance.now() + (this.offset || 0);
  }
  rtt() {
    return this.ping || 0;
  }
  leave() {
    this.room = null;
    if (this.socket?.connected) this.socket.emit("leave", {});
  }
}
