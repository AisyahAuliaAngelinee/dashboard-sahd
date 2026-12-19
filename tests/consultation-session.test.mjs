import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const moduleUrl = (source) =>
  "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const cookieUrl = moduleUrl(
  `export const jar=new Map();export const writes=[];export async function cookies(){return {get:name=>jar.has(name)?{value:jar.get(name)}:undefined,set(name,value,options){jar.set(name,value);writes.push({name,value,options})}}}`,
);
const source = readFileSync(
  new URL("../lib/consultation-session.ts", import.meta.url),
  "utf8",
)
  .replace(/import ["']server-only["'];/, "")
  .replace(/["']next\/headers["']/, JSON.stringify(cookieUrl));
const sessionUrl = moduleUrl(
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
);
const session = await import(sessionUrl),
  { jar, writes } = await import(cookieUrl);
const serviceUrl = moduleUrl(
  `export const calls=[];export const conversations=new Map();export function serviceClient(){return {async rpc(name,args){calls.push({name,args});if(name==='read_civilian_conversation'){const data=conversations.get(args.token_hash);return data?{data,error:null}:{data:null,error:{message:'expired'}}}return {data:null,error:null}}}}`,
);
const originUrl = moduleUrl("export const validOrigin=()=>true;");
const realtimeUrl=moduleUrl("export const broadcasts=[];export const consultationRealtimeTopic=id=>'consultation:test-'+id;export async function broadcastConsultationChange(id){broadcasts.push(id)}");
const routeSource = readFileSync(
  new URL("../app/api/public/consultation-chat/route.ts", import.meta.url),
  "utf8",
)
  .replace(/["']next\/headers["']/, JSON.stringify(cookieUrl))
  .replace(/["']@\/lib\/supabase\/service["']/, JSON.stringify(serviceUrl))
  .replace(/["']@\/lib\/supabase\/server["']/, JSON.stringify(originUrl))
  .replace(/["']@\/lib\/consultation-session["']/, JSON.stringify(sessionUrl));
const resolvedRouteSource=routeSource.replace(/["']@\/lib\/consultation-realtime["']/, JSON.stringify(realtimeUrl));
const route = await import(
  moduleUrl(
    ts.transpileModule(resolvedRouteSource, {
      compilerOptions: {
        module: ts.ModuleKind.ES2022,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )
);
const { calls, conversations } = await import(serviceUrl);
const post = (body) =>
  new Request("https://example.com/api/public/consultation-chat", {
    method: "POST",
    body: JSON.stringify(body),
  });
test("guest history is bounded, HttpOnly, scoped, and rejects malformed cookie tokens", async () => {
  jar.clear();
  writes.length = 0;
  jar.set(session.consultationHistoryCookie, "invalid." + "a".repeat(64));
  assert.deepEqual(await session.guestTokens(), ["a".repeat(64)]);
  // The inbox remembers the 20 most recent consultations on a device, newest first.
  const token = (i) => i.toString(16).padStart(2, "0").repeat(32);
  for (let i = 1; i <= 25; i++) await session.setGuestSession(token(i));
  assert.equal((await session.guestTokens()).length, 20);
  assert.equal((await session.guestTokens())[0], token(25));
  assert.ok(!(await session.guestTokens()).includes(token(5)));
  for (const w of writes) {
    assert.equal(w.options.httpOnly, true);
    assert.equal(w.options.sameSite, "strict");
    assert.equal(w.options.path, "/api/public/consultation-chat");
  }
});
test("inbox returns only accessible cookie-owned conversations and never messages or tokens", async () => {
  jar.clear();
  conversations.clear();
  await session.setGuestSession("b".repeat(64));
  await session.setGuestSession("c".repeat(64));
  conversations.set(session.hashGuestToken("b".repeat(64)), {
    id: "owned",
    name: "Civilian",
    messages: [{ body: "private message" }],
  });
  conversations.set(session.hashGuestToken("d".repeat(64)), {
    id: "other-person",
    messages: [],
  });
  const r = await route.GET(
    new Request("https://example.com/api/public/consultation-chat?view=inbox"),
  );
  assert.deepEqual(await r.json(), {
    conversations: [{ id: "owned", name: "Civilian" }],
  });
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.equal(
    (await route.POST(post({ action: "select", id: "other-person" }))).status,
    404,
  );
  assert.equal(
    (await route.POST(post({ action: "select", id: "owned" }))).status,
    200,
  );
});
test("another tab cannot redirect a message or read marker into a different selected conversation", async () => {
  calls.length = 0;
  assert.equal(
    (await route.POST(post({ id: "other-person", body: "Do not deliver" })))
      .status,
    409,
  );
  assert.equal(
    (
      await route.POST(
        post({
          id: "other-person",
          action: "read",
          seenAt: new Date().toISOString(),
        }),
      )
    ).status,
    409,
  );
  assert.ok(
    !calls.some(
      (c) =>
        c.name === "send_consultation_message" ||
        c.name === "mark_civilian_conversation_read",
    ),
  );
  assert.equal(
    (
      await route.GET(
        new Request(
          "https://example.com/api/public/consultation-chat?id=other-person",
        ),
      )
    ).status,
    409,
  );
});
test("only authorized successful sends emit a realtime invalidation", async()=>{
 const {broadcasts}=await import(realtimeUrl);broadcasts.length=0;
 assert.equal((await route.POST(post({id:'other-person',body:'Rejected'}))).status,409);
 assert.deepEqual(broadcasts,[]);
 assert.equal((await route.POST(post({id:'owned',body:'Accepted'}))).status,201);
 assert.deepEqual(broadcasts,['owned']);
 const response=await route.GET(new Request('https://example.com/api/public/consultation-chat?id=owned'));
 assert.equal((await response.json()).realtimeTopic,'consultation:test-owned');
});
test("expired links cannot restore access; logout clears current and saved conversations", async () => {
  assert.equal(
    (await route.POST(post({ action: "restore", token: "e".repeat(64) })))
      .status,
    404,
  );
  assert.equal((await route.POST(post(null))).status, 400);
  await route.DELETE(
    new Request("https://example.com/api/public/consultation-chat", {
      method: "DELETE",
    }),
  );
  assert.deepEqual(await session.guestTokens(), []);
  assert.equal(
    (
      await route.GET(
        new Request("https://example.com/api/public/consultation-chat"),
      )
    ).status,
    401,
  );
});
