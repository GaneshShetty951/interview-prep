import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";

const HTML = readFileSync("/Users/gansh/google-interview-prep.html", "utf8");
const GOOD = "ghp_goodtoken";

/* ---------- fake GitHub gist API ---------- */
function makeApi(){
  const gists = new Map();
  let n = 0;
  const log = [];
  return {
    gists, log,
    fetch: async (url, opts = {}) => {
      const auth = (opts.headers || {})["Authorization"] || "";
      const method = opts.method || "GET";
      const path = url.replace("https://api.github.com", "");
      log.push(method + " " + path);
      const json = (status, body) => ({
        ok: status < 400, status,
        json: async () => body
      });
      if(auth !== "Bearer " + GOOD) return json(401, { message: "Bad credentials" });
      if(path.startsWith("/gists?")) return json(200, []);
      if(path === "/gists" && method === "POST"){
        const id = "gist" + (++n);
        gists.set(id, JSON.parse(opts.body).files);
        return json(201, { id });
      }
      const m = path.match(/^\/gists\/([^/?]+)$/);
      if(m){
        const id = m[1];
        if(!gists.has(id)) return json(404, { message: "Not Found" });
        if(method === "PATCH"){
          gists.set(id, Object.assign({}, gists.get(id), JSON.parse(opts.body).files));
          return json(200, { id });
        }
        return json(200, { id, files: gists.get(id) });
      }
      return json(404, { message: "Not Found" });
    }
  };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, ms = 3000){
  const t0 = Date.now();
  while(Date.now() - t0 < ms){
    if(await fn()) return;
    await sleep(15);
  }
  throw new Error("timeout waiting for: " + label);
}

/* A device is a JSDOM instance; its localStorage is the per-device bucket.
   `seed` restores a previous session so we can simulate a reload. */
function boot(api, seed){
  const dom = new JSDOM(HTML, {
    url: "https://example.test/prep",
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse(win){
      win.fetch = api.fetch;
      if(seed) for(const [k, v] of Object.entries(seed)) win.localStorage.setItem(k, v);
      win.confirm = () => true;
    }
  });
  return dom.window;
}
const snapshot = win => {
  const out = {};
  for(let i = 0; i < win.localStorage.length; i++){
    const k = win.localStorage.key(i);
    out[k] = win.localStorage.getItem(k);
  }
  return out;
};

const boxes = (win, kind = "problem") =>
  [...win.document.querySelectorAll(`li[data-key][data-kind="${kind}"] input`)];
function tick(win, i, on = true, kind = "problem"){
  const b = boxes(win, kind)[i];
  b.checked = on;
  b.dispatchEvent(new win.Event("change", { bubbles: true }));
  win.writeNow();                       // skip the 60ms save debounce
  return b.closest("li[data-key]").dataset.key;
}
const solvedKeys = win => Object.keys(JSON.parse(win.localStorage.getItem("gprep.v1")).problems).sort();
const checkedCount = (win, kind) => boxes(win, kind).filter(b => b.checked).length;
const gistState = api => JSON.parse([...api.gists.values()][0]["interview-prep-progress.json"].content);
const status = win => win.document.getElementById("syncStatus").textContent;

async function connect(win, token, gistId){
  win.document.getElementById("syncToken").value = token;
  win.document.getElementById("syncGist").value = gistId || "";
  win.document.getElementById("syncConnect").click();
  await waitFor(() => !/Syncing/.test(status(win)), "connect to settle");
  await sleep(30);
}

/* ---------- tests ---------- */
let pass = 0, fail = 0;
function check(name, cond, extra){
  if(cond){ pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : "")); }
}

const api = makeApi();

console.log("\n1. Device A: solve, connect, create gist");
const A = boot(api);
check("starts with sync off", /Sync off/.test(status(A)), status(A));
const k1 = tick(A, 0), k2 = tick(A, 1), k3 = tick(A, 2);
check("3 solved locally", solvedKeys(A).length === 3, solvedKeys(A));
await connect(A, GOOD, "");
const gistId = JSON.parse(A.localStorage.getItem("gprep.sync.v1")).gistId;
check("gist created", !!gistId, gistId);
check("gist has A's 3 items", Object.keys(gistState(api).problems).length === 3, gistState(api).problems);
check("status shows synced", /Synced/.test(status(A)), status(A));

console.log("\n2. Device B: fresh bucket, connect with same gist id");
const B = boot(api);
check("B starts empty", checkedCount(B) === 0);
await connect(B, GOOD, gistId);
check("B pulled 3 items into storage", solvedKeys(B).length === 3, solvedKeys(B));
check("B's DOM shows 3 ticked", checkedCount(B) === 3, checkedCount(B));
check("B kept A's original timestamps",
  JSON.parse(B.localStorage.getItem("gprep.v1")).problems[k1] ===
  JSON.parse(A.localStorage.getItem("gprep.v1")).problems[k1]);

console.log("\n3. B solves something new; A pulls it");
const k4 = tick(B, 50);
await B.runSync(true);
check("gist now has 4", Object.keys(gistState(api).problems).length === 4, Object.keys(gistState(api).problems).length);
await A.runSync(true);
check("A pulled B's item", solvedKeys(A).includes(k4), solvedKeys(A).length);
check("A's DOM updated", checkedCount(A) === 4, checkedCount(A));

console.log("\n4. Idempotence / convergence");
await A.runSync(true); await B.runSync(true); await A.runSync(true);
check("A and B agree", JSON.stringify(solvedKeys(A)) === JSON.stringify(solvedKeys(B)), [solvedKeys(A).length, solvedKeys(B).length]);
check("gist still 4 (no duplication)", Object.keys(gistState(api).problems).length === 4);

console.log("\n5. Deletion is push-only (no resurrection on the deleting device)");
tick(A, 0, false);
check("A dropped it locally", !solvedKeys(A).includes(k1));
await A.runSync(true);
check("A did NOT resurrect it", !solvedKeys(A).includes(k1), solvedKeys(A));
check("gist dropped it too", !(k1 in gistState(api).problems), Object.keys(gistState(api).problems));
check("A's DOM shows 3", checkedCount(A) === 3, checkedCount(A));
await A.runSync(true);
check("still gone after a second sync", !solvedKeys(A).includes(k1));

console.log("\n6. Topic reset propagates");
const beforeReset = Object.keys(gistState(api).problems).length;
A.document.querySelector("[data-reset-topic]").click();
await A.runSync(true);
check("gist shrank after topic reset", Object.keys(gistState(api).problems).length < beforeReset,
  [beforeReset, Object.keys(gistState(api).problems).length]);

console.log("\n7. Reload persists sync config and auto-syncs");
const A2 = boot(api, snapshot(A));
const logBeforeReload = api.log.length;
await A2.runSync();                     // chains onto the auto-sync fired at load
check("reloaded device hit the API unprompted", api.log.length > logBeforeReload);
check("reloaded device auto-synced", /Synced/.test(status(A2)), status(A2));
check("reloaded device kept progress", solvedKeys(A2).length === solvedKeys(A).length, [solvedKeys(A2).length, solvedKeys(A).length]);

console.log("\n8. Bad credentials are rejected and not stored");
const C = boot(api);
await connect(C, "ghp_wrong", "");
check("shows an error", /failed/i.test(status(C)), status(C));
check("mentions the token", /token/i.test(status(C)), status(C));
check("nothing persisted", !C.localStorage.getItem("gprep.sync.v1"), C.localStorage.getItem("gprep.sync.v1"));

console.log("\n9. Unknown gist id is rejected");
const D = boot(api);
await connect(D, GOOD, "does-not-exist");
check("reports not found", /not found/i.test(status(D)), status(D));

console.log("\n10. Token never leaves the progress bucket or the export payload");
check("progress store has no token", !JSON.stringify(JSON.parse(A.localStorage.getItem("gprep.v1"))).includes(GOOD));
check("export payload has no token", !JSON.stringify(A.progressPayload()).includes(GOOD));
check("gist content has no token", !JSON.stringify(gistState(api)).includes(GOOD));

console.log("\n11. Disconnect keeps local progress");
const n11 = solvedKeys(A).length;
A.document.getElementById("syncDisconnect").click();
check("credentials cleared", A.localStorage.getItem("gprep.sync.v1") === "{}", A.localStorage.getItem("gprep.sync.v1"));
check("progress untouched", solvedKeys(A).length === n11);
check("status back to off", /Sync off/.test(status(A)), status(A));

// Own API instance so other still-live devices in this suite cannot pollute the count.
console.log("\n12. Layout changes do not hit the network");
const api12 = makeApi();
const E = boot(api12);
await connect(E, GOOD, "");
await E.runSync();
await sleep(200);
const before = api12.log.length;
E.document.getElementById("expandAll").click();
E.document.getElementById("collapseAll").click();
await sleep(3200);
check("expand/collapse made no requests", api12.log.length === before, api12.log.slice(before));

console.log("\n13. Prerequisites sync too (separate bag, separate key space)");
const api2 = makeApi();
const P = boot(api2);
tick(P, 0, true, "prereq"); tick(P, 1, true, "prereq");
await connect(P, GOOD, "");
const pGist = JSON.parse(P.localStorage.getItem("gprep.sync.v1")).gistId;
check("prereqs reached the gist", Object.keys(gistState(api2).prereqs).length === 2, gistState(api2).prereqs);
const Q = boot(api2);
await connect(Q, GOOD, pGist);
check("second device shows both prereqs ticked", checkedCount(Q, "prereq") === 2, checkedCount(Q, "prereq"));

console.log("\n14. Ticking a box auto-pushes after the debounce, with no manual sync");
const beforeAuto = api2.log.length;
tick(Q, 3);
check("no request yet (debounced)", api2.log.length === beforeAuto);
await sleep(3000);
await Q.runSync();
check("auto-pushed the new problem", Object.keys(gistState(api2).problems).length === 1, gistState(api2).problems);

console.log("\n15. Garbage in the gist is rejected, not merged");
api2.gists.get(pGist)["interview-prep-progress.json"] = {
  content: JSON.stringify({ problems: { "not::a::real::key": "2026-01-01T00:00:00.000Z", "bad-ts": "hello" } })
};
const R = boot(api2);
await connect(R, GOOD, pGist);
R.writeNow();
check("unknown keys ignored", Object.keys(JSON.parse(R.localStorage.getItem("gprep.v1")).problems).length === 0,
  JSON.parse(R.localStorage.getItem("gprep.v1")).problems);
check("no crash, still connected", /Synced/.test(status(R)), status(R));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
