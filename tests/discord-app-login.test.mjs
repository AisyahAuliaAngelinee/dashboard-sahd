import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../lib/discord-app-login.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const {discordAppPlatform,discordAuthorizeUrl,discordAppUrls,supabaseDiscordAuthorizeUrl}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const web='https://discord.com/api/oauth2/authorize?client_id=123&redirect_uri=https%3A%2F%2Fproject.supabase.co%2Fauth%2Fv1%2Fcallback&response_type=code&scope=identify+email+guilds.members.read&state=abc&prompt=none';

test('only phones and tablets hand Discord sign-in to the app',()=>{
 assert.equal(discordAppPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile'),'android');
 assert.equal(discordAppPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1'),'ios');
 assert.equal(discordAppPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',5),'ios');
 assert.equal(discordAppPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',0),null);
 assert.equal(discordAppPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131'),null);
});

test('app links keep the authorize query and always ask for consent',()=>{
 const ios=discordAppUrls(web,'ios');
 assert.ok(ios.app.startsWith('discord://-/oauth2/authorize?'));
 const query=new URLSearchParams(ios.app.split('?')[1]);
 assert.equal(query.get('client_id'),'123');assert.equal(query.get('state'),'abc');assert.equal(query.get('prompt'),'consent');
 assert.equal(new URL(ios.web).searchParams.get('prompt'),'consent');
 const android=discordAppUrls(web,'android');
 assert.match(android.app,/^intent:\/\/-\/oauth2\/authorize\?.+#Intent;scheme=discord;package=com\.discord;S\.browser_fallback_url=https%3A%2F%2Fdiscord\.com.+;end$/);
});

test('only Discord authorize addresses are accepted',()=>{
 assert.equal(discordAuthorizeUrl('https://evil.example/oauth2/authorize?client_id=1&redirect_uri=x'),null);
 assert.equal(discordAuthorizeUrl('https://discord.com.evil.example/oauth2/authorize?client_id=1&redirect_uri=x'),null);
 assert.equal(discordAuthorizeUrl('http://discord.com/oauth2/authorize?client_id=1&redirect_uri=x'),null);
 assert.equal(discordAuthorizeUrl('https://discord.com/login?client_id=1&redirect_uri=x'),null);
 assert.equal(discordAuthorizeUrl('https://discord.com/oauth2/authorize?client_id=1'),null);
 assert.equal(discordAuthorizeUrl(null),null);
 assert.ok(discordAuthorizeUrl('https://discord.com/oauth2/authorize?client_id=1&redirect_uri=x'));
});

test('the server resolves only this project Supabase Discord authorize endpoint',()=>{
 const base='https://project.supabase.co';
 assert.ok(supabaseDiscordAuthorizeUrl(`${base}/auth/v1/authorize?provider=discord&code_challenge=x`,base));
 assert.equal(supabaseDiscordAuthorizeUrl(`https://other.supabase.co/auth/v1/authorize?provider=discord`,base),null);
 assert.equal(supabaseDiscordAuthorizeUrl(`${base}/auth/v1/authorize?provider=google`,base),null);
 assert.equal(supabaseDiscordAuthorizeUrl(`${base}/rest/v1/profiles?provider=discord`,base),null);
 assert.equal(supabaseDiscordAuthorizeUrl(`https://user:pass@project.supabase.co/auth/v1/authorize?provider=discord`,base),null);
 assert.equal(supabaseDiscordAuthorizeUrl(42,base),null);
 assert.equal(supabaseDiscordAuthorizeUrl(`${base}/auth/v1/authorize?provider=discord`,undefined),null);
});
