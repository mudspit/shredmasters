// Who shouts what, and when: "Nakupo!" or "Woohoo!" on really big air, heckling when two riders go elbow to elbow.
export const BIG_AIR = 1.6; // metres off the ground; a plain hop over a log stays under it
export class Banter {
  constructor(say, random = Math.random) { this.say = say; this.random = random; this.reset(); } // say(rider, mood) returns true when it was heard
  reset() { this.duels = new Map(); this.quiet = 3; this.airQuiet = 0; this.reply = null; }
  step(track, riders, player, time, dt) {
    for (const r of riders) {
      if (!r.air) { r.yelled = false; continue; }
      if (r.yelled || r.crash > 0 || (r !== player && Math.abs(r.d - player.d) > 18) || r.y - track.ground(r.x, r.d, r.y) < BIG_AIR) continue;
      r.yelled = true; if (time - (r.airSaid ?? -99) > (r === player ? 5 : 14) && (r === player || time > this.airQuiet) && this.say(r, 'air')) { r.airSaid = time; this.airQuiet = time + 4; }
    }
    if (this.reply && time > this.reply.at) { const { r, mood } = this.reply; this.reply = null; if (r.crash <= 0) this.say(r, mood); }
    for (let a = 0; a < riders.length; a++) for (let b = a + 1; b < riders.length; b++) {
      const p = riders[a], q = riders[b], id = a * 9 + b;
      const near = Math.abs(p.d - q.d) < 2.2 && Math.abs(p.x - q.x) < 1.7 && p.crash <= 0 && q.crash <= 0 && !p.finished && !q.finished && Math.abs(p.d - player.d) < 30;
      const t = near ? (this.duels.get(id) || 0) + dt * (Math.max(p.bumpT || 0, q.bumpT || 0) > 0 ? 3 : 1) : 0; // touching counts triple
      this.duels.set(id, t); if (t < 0.5 || time < this.quiet) continue;
      const quick = p.v >= q.v ? p : q, slow = quick === p ? q : p, mock = this.random() < 0.5; // the quicker one mocks, the other barks "Oy! Oy! Oy!"
      if (!this.say(mock ? quick : slow, mock ? 'slow' : 'oi')) continue;
      if (this.random() < 0.65) this.reply = mock ? { r: slow, mood: 'oi', at: time + 1.25 } : { r: quick, mood: 'slow', at: time + 1.05 };
      this.duels.set(id, 0); this.quiet = time + (p === player || q === player ? 7 : 10);
    }
  }
}
