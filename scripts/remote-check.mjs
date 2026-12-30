import assert from "node:assert/strict";
import { build } from "esbuild";

// Run the real controllers against deterministic contacts with motion and firing recorded.
const bundle = await build({
  stdin: {
    contents: `
      export { RemoteAi } from "./src/scenes/mission/remote/ai";
      export { sensorContact } from "./src/scenes/mission/remote/targeting";
      export { remoteSpecOf } from "./src/sim/remote";
    `,
    resolveDir: process.cwd(),
  },
  plugins: [{
    name: "headless",
    setup(b) {
      b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: `
        const Clamp = (n,a,b) => Math.min(b, Math.max(a,n));
        const Wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
        export default { Math: { Clamp, Angle: { Wrap, RotateTo: (a,b,d) => a + Clamp(Wrap(b-a),-d,d) } } };
      ` }));
    },
  }],
  bundle: true, write: false, platform: "node", format: "esm",
});
const { RemoteAi, sensorContact, remoteSpecOf } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64")
);
const point = { x: 0, y: 0, z: 80, vx: 0, vy: 0, vz: 0 };
const enemy = { ...point, id: 10, kind: "soldier" };
const contacts = [{ ...enemy, id: 11, kind: "house" }, { ...enemy, id: 12, dead: true }, enemy];
let pending = 0;
const s = {
  player: { ...point, spec: { radius: 20 } }, remotes: [],
  spatial: { near() {
    pending++;
    return { n: contacts.length, at: i => contacts[i], done() { pending--; } };
  } },
  unitSim: { unitById: id => contacts.find(u => u.id === id) },
  remoteFleet: { driveRemoteCraft() {}, remoteNearHost: () => false },
  remoteBody: { canFire: () => true, fireRemoteGun(r) { r.aimHoldT = 1; } },
  nav: { stuck: () => false }, worldPointer: () => point,
};
const ai = new RemoteAi(s);
ai.routedWant = (_r, x, y) => Math.atan2(y,x);
ai.avoidSolids = (_r, want) => want;
const remote = kind => ({ ...point, id: 1, spec: remoteSpecOf(kind), angle: 0, health: 100, life: 60 });
function tick(r, distance) {
  enemy.x = distance;
  ai.tickRemoteAi(r, 1 / 60);
  assert.equal(pending, 0);
}
for (const [kind, range] of [["wingman",420], ["fighter",520], ["ground_escort",250], ["agv",320], ["ugv",320]]) {
  const r = remote(kind);
  s.remotes = [r];
  s.player.x = r.spec.ground ? 4000 : 0;
  if (r.spec.ai.follow.kind === "escort") r.post = point;
  tick(r,range);
  assert.equal(r.gunTargetId, enemy.id, kind);
  assert.equal(r.aimHoldT, 1);
  tick(r,range + 1);
  assert.equal(r.gunTargetId, undefined);
  assert.equal(r.aimHoldT, 0);
  assert.equal(r.aiTargetId, range < r.spec.ai.awareRange ? enemy.id : undefined);
  tick(r,r.spec.ai.awareRange + 1);
  assert.equal(r.aiTargetId, undefined);
  if (r.post) assert.equal(r.nav.state, "PARKED");
  if (r.spec.ground && !r.post) {
    assert.equal(r.aiAnchor, "mouse");
    assert.equal(r.nav.state, "PARKED");
    tick(r, 200);
    assert.equal(r.nav.state, "ATTACK");
    s.worldPointer = () => ({ x: 600, y: 0 });
    tick(r, 200);
    assert.equal(r.nav.state, "FOLLOW");
    assert.equal(r.gunTargetId, enemy.id);
    s.worldPointer = () => point;
  }
}
const guard = remote("ground_escort");
assert.equal(guard.spec.ai.awareRange, 480);
guard.post = point;
tick(guard, 450);
const closer = { ...enemy, id: 40, x: 210 };
contacts.push(closer);
tick(guard, 450);
assert.equal(guard.gunTargetId, closer.id);
closer.dead = true;
tick(guard, 450);
assert.equal(guard.aiTargetId, enemy.id);
assert.equal(guard.aimHoldT, 0);
contacts.pop();
const skiff = remote("wingman"), raptor = remote("fighter");
s.player.x = 0;
s.remotes = [skiff, raptor];
raptor.x = 200;
assert.equal(ai.escortHost(skiff), raptor);
tick(skiff,700);
assert.equal(skiff.aiTargetId, enemy.id);
assert.equal(skiff.gunTargetId, undefined);
assert(sensorContact(s,560));
const shared = raptor.spec;
raptor.spec = { ...shared, ai: { ...shared.ai, sensors: "local" } };
assert.equal(ai.escortHost(skiff), raptor);
assert(!sensorContact(s, 560));
raptor.spec = shared;
raptor.dockPending = true;
assert(!sensorContact(s,560));
assert.equal(ai.escortHost(skiff), s.player);
tick(skiff,700);
assert.equal(skiff.aiTargetId, undefined);
tick(skiff,250);
assert.equal(skiff.aiPass,"run");
tick(skiff,-30);
assert.equal(skiff.aiPass,"break");
tick(skiff,-200);
assert.equal(skiff.aiPass,"break");
tick(skiff,300);
assert.equal(skiff.aiPass,"run");
assert.equal(skiff.aimHoldT,0);
assert.equal(pending, 0);
raptor.dockPending = false;
raptor.x = 0;
s.remotes = [raptor];
tick(raptor, 250);
const orbit = raptor.orbit;
tick(raptor, 250);
assert(raptor.orbit > orbit && !raptor.aiPass);
raptor.angle = Math.PI;
tick(raptor, 300);
assert.equal(raptor.aimHoldT, 0);
assert.equal(raptor.gunTargetId, undefined);
assert.equal(remoteSpecOf("drone").ai, undefined);
assert.equal(remoteSpecOf("agv").ai, remoteSpecOf("ugv").ai);

// Recombine tactics without changing the hull or registering a new controller.
const escort = remote("ugv");
const guardProfile = remoteSpecOf("ground_escort").ai;
escort.spec = { ...escort.spec, ai: { ...escort.spec.ai, follow: guardProfile.follow } };
s.remotes = [escort];
s.player.x = 400;
tick(escort, 650);
assert.equal(escort.aiAnchor, "host");
assert.equal(escort.nav.state, "FOLLOW");
assert.equal(escort.nav.goalX, 310);
tick(escort, 250);
assert.equal(escort.nav.state, "ATTACK");
assert(escort.orbit > 0);
assert.equal(escort.gunTargetId, enemy.id);

const interceptor = remote("fighter");
interceptor.spec = { ...interceptor.spec, ai: { ...interceptor.spec.ai, attack: skiff.spec.ai.attack } };
s.player.x = 0;
s.remotes = [interceptor];
tick(interceptor, 500);
assert.equal(interceptor.aiPass, "run");
assert.equal(interceptor.gunTargetId, enemy.id);
tick(interceptor, -40);
assert.equal(interceptor.aiPass, "break");
assert.equal(interceptor.gunTargetId, undefined);
assert.equal(interceptor.aimHoldT, 0);

const screen = remote("ground_escort");
screen.spec = { ...screen.spec, ai: { ...guardProfile, follow: remoteSpecOf("agv").ai.follow } };
s.remotes = [screen];
tick(screen, 250);
assert.equal(screen.aiAnchor, "mouse");
assert.equal(screen.nav.state, "ATTACK");
assert(Math.hypot(screen.nav.goalX, screen.nav.goalY) <= guardProfile.attack.leash);
s.designed = { escortGoal: { x: 450, y: 100 } };
tick(screen, 250);
assert.equal(screen.nav.state, "FOLLOW");
assert.equal(screen.nav.goalX, 450);
assert.equal(screen.gunTargetId, enemy.id);
screen.post = point;
tick(screen, 250);
assert.equal(screen.nav.state, "PARKED");
console.log("Remote checks passed: local and shared detection, firing windows, aim resets, escort, attack passes and mixed behavior profiles.");
