'use strict';

// Runs after the existing suite, on an ephemeral loopback listener with its own mail transport.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const { once } = require('node:events');
const { io: client } = require('socket.io-client');
const { Server } = require('socket.io');
const env = process.env;
assert.equal(env.UNIGO_ISOLATED_TEST, '1');
const expectedDatabase = env.UNIGO_ACCOUNT_TEST_DATABASE || 'unigo_integration_test';
assert.ok(['unigo_integration_test', 'unigo_account_test'].includes(expectedDatabase), 'Test database is not allowlisted');
assert.equal(env.APP_DB_NAME, expectedDatabase, 'Runtime database does not match the selected test target');
assert.ok(env.APP_DB_USER && !/^(root|unigo_app|unigo_migrator|unigo_upgrade_runner)$/i.test(env.APP_DB_USER), 'Dedicated runtime account required');
assert.ok(expectedDatabase !== 'unigo_account_test' || env.APP_DB_USER === 'unigo_media_test', 'Account-test database requires unigo_media_test');
const { pool } = require('../../src/config/database');
let sessionStore;

async function run() {
  const [[target]] = await pool.query('SELECT DATABASE() db, CURRENT_USER() account, VERSION() version');
  assert.equal(target.db, expectedDatabase);
  assert.equal(target.account.split('@')[0], env.APP_DB_USER);
  assert.match(target.version, /MariaDB/i);
  const [[migration]] = await pool.execute('SELECT COUNT(*) n FROM schema_migrations WHERE file_name = ?', ['025_create_email_change_tokens.sql']);
  assert.equal(Number(migration.n), 1);

  // Construct the session store only after verifying the target, as it can clear expired rows.
  const sessions = require('../../src/config/session');
  sessionStore = sessions.sessionStore;
  const { sessionMiddleware } = sessions;
  const prefix = 'es' + crypto.randomBytes(8).toString('hex');
  const password = crypto.randomBytes(16).toString('hex');
  const newEmail = prefix + 'new@example.test';
  const accounts = [], sockets = [], inbox = [];
  // In-process transport: no SMTP network access or public token endpoint.
  require('nodemailer').createTransport = () => ({ async sendMail(message) {
    assert.ok([newEmail, prefix + 'a@example.test'].includes(message.to.address));
    inbox.push(message);
    return { accepted: [message.to.address], rejected: [] };
  }});
  for (const key of ['SMTP_HOST','SMTP_USER','SMTP_PASS','SMTP_FROM']) env[key] = 'isolated.invalid';
  env.SMTP_PORT = '465';
  const app = require('../../src/app');
  let room, postId, portfolioId, count = 0;
  const server = http.createServer(app);
  const io = new Server(server);
  io.engine.use(sessionMiddleware);
  require('../../src/sockets/chat.socket')(io);
  async function check(name, work) { await work(); count++; console.log('PASS ' + name); }
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    env.POST_ALLOWED_ORIGINS = origin;
    env.FRONTEND_RESET_URL = origin + '/frontend/reset-password.html';
    async function call(path, body, cookie, headers = {}) {
      const response = await fetch(origin + '/api/v1/' + path, { method: body ? 'POST' : 'GET',
        headers: { 'Content-Type':'application/json', 'X-UniGO-CSRF':'1', Origin:origin, ...(cookie && { Cookie:cookie }), ...headers },
        ...(body && { body:JSON.stringify(body) }) });
      return { status:response.status, data:(await response.json()).data, cookie: response.headers.get('set-cookie') || '' };
    }
    const login = (identifier, options) => call('auth/login', { identifier, password, ...options });
    for (const letter of ['a','b']) {
      const username = prefix + letter, email = username + '@example.test';
      const response = await call('auth/register', { username,email,password,confirmPassword:password,firstName:'Settings',lastName:'Fixture',acceptTerms:true });
      assert.equal(response.status,201);
      accounts.push({ id:response.data.user.id, username, email });
    }
    const [a,b] = accounts;
    const regular = await login(b.username), persistent = await login(a.username,{rememberMe:true});
    const ca = persistent.cookie.split(';')[0], cb = regular.cookie.split(';')[0];
    const send = (path, body, cookie=ca, headers) => call('auth/'+path,body,cookie,headers);
    const request = {newEmail,currentPassword:password};
    const token = () => inbox.at(-1).text.match(/#([a-f0-9]{64})/)[1];
    const confirm = (value,cookie) => send('email/change-confirm',{token:value},cookie);
    await check('Login lifetime, strict options and store expiry',async()=>{
      assert.equal((await login(a.username,{rememberMe:'true'})).status,400);
      assert.doesNotMatch(regular.cookie,/Expires=|Max-Age=/i);
      assert.match(persistent.cookie,/Expires=/i);
      for(const [id,days] of [[a.id,30],[b.id,1]]) {
        const [[s]]=await pool.execute("SELECT expires, data FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data,'$.userId'))=?", [id]);
        const delta=Number(s.expires)-Date.now()/1000;
        assert.ok(Math.abs(delta-days*86400)<60);
        assert.equal(Number(s.expires)*1000, JSON.parse(s.data).expiresAt);
      }
    });
    await check('Email validation, reauthentication, CSRF, origin and duplicate email', async()=>{
      for(const [body,status] of [[{...request,role:'admin'},400],[{...request,newEmail:'invalid'},422],[{...request,currentPassword:'wrong'},403],[{...request,newEmail:a.email},409],[{...request,newEmail:b.email},422]]) {
        assert.equal((await send('email/change-request',body,cb)).status,status);
      }
      assert.equal((await send('email/change-request',request,cb)).status,429);
      for(const headers of [{'X-UniGO-CSRF':''},{Origin:'https://invalid.example'}]) assert.equal((await send('email/change-request',request,ca,headers)).status,403);
    });
    let valid;
    await check('Email token hashing, expiry, replacement, and account binding',async()=>{
      assert.equal((await send('email/change-request',request)).status,200);
      const first=token();
      const [[stored]]=await pool.execute('SELECT token_hash FROM email_change_tokens WHERE user_id=?',[a.id]);
      assert.equal(stored.token_hash,crypto.createHash('sha256').update(first).digest('hex'));
      assert.equal((await call('auth/me',null,ca)).data.user.email,a.email);
      assert.equal((await confirm(first,cb)).status,400);
      await pool.execute('UPDATE email_change_tokens SET expires_at=UTC_TIMESTAMP() WHERE user_id=?',[a.id]);
      assert.equal((await confirm(first,ca)).status,400);
      assert.equal((await send('email/change-request',request)).status,200);
      const second=token();
      assert.equal((await send('email/change-request',request)).status,200);
      valid=token();
      assert.equal((await confirm(second,ca)).status,400);
    });
    const created=await call('chat/rooms',{roomType:'direct',targetUserId:b.id},ca);
    assert.equal(created.status,201);
    room=String(created.data.room.id);
    async function join(cookie) {
      const socket=client(origin,{extraHeaders:{Cookie:cookie,Origin:origin},transports:['websocket'],reconnection:false,timeout:5000});
      sockets.push(socket);
      await once(socket,'connect',{signal:AbortSignal.timeout(6000)});
      assert.equal((await socket.timeout(5000).emitWithAck('chat:join',{roomId:room})).success,true);
      return socket;
    }
    async function revoked(socket) {
      if (!socket.connected) return;
      const closed=once(socket,'disconnect',{signal:AbortSignal.timeout(6000)});
      socket.emit('chat:join',{roomId:room});
      await closed;
    }
    const firstSocket=await join(ca);
    await check('One concurrent confirmation wins, changes email and revokes old REST/socket sessions',async()=>{
      const responses=await Promise.all([confirm(valid,ca),confirm(valid,ca)]);
      assert.equal(responses.filter(r=>r.status===200).length,1);
      assert.ok(responses.every(r=>[200,400,401].includes(r.status)));
      assert.equal((await call('auth/me',null,ca)).status,401);
      await revoked(firstSocket);
      assert.equal((await login(a.email)).status,401);
    });
    const fresh=await login(newEmail,{rememberMe:true});
    assert.equal(fresh.data.user.id,a.id);
    const cookie=fresh.cookie.split(';')[0];
    assert.equal((await confirm(valid,cookie)).status,400);
    const secondSocket=await join(cookie);
    await check('Deactivation requires own password, confirmation and allowed origin; privileged account protected',async()=>{
      const body={currentPassword:password,confirm:true};
      assert.equal((await call('auth/deactivate',body)).status,401);
      for(const h of [{'X-UniGO-CSRF':''},{Origin:'https://invalid.example'}]) assert.equal((await send('deactivate',body,cookie,h)).status,403);
      assert.equal((await send('deactivate',{...body,userId:b.id},cookie)).status,400);
      assert.equal((await send('deactivate',{...body,confirm:false},cookie)).status,422);
      assert.equal((await send('deactivate',{...body,currentPassword:'wrong'},cookie)).status,403);
      await pool.execute("UPDATE users SET role='admin' WHERE id=? AND email=?",[b.id,b.email]);
      assert.equal((await send('deactivate',body,cb)).status,403);
    });
    // Both records belong exclusively to the registered fixture account.
    const [post] = await pool.execute('INSERT INTO posts (user_id,content) VALUES (?,?)',[a.id,prefix]);
    postId = String(post.insertId);
    const [portfolio] = await pool.execute("INSERT INTO portfolios (user_id,title,visibility) VALUES (?,?,'public')",[a.id,prefix]);
    portfolioId = String(portfolio.insertId);
    assert.equal((await call('posts/'+postId)).status,200);
    assert.equal((await call('users/'+a.id+'/portfolio')).status,200);
    await check('Inactive owner, sessions and public visibility; profile and chat retained',async()=>{
      assert.equal((await send('deactivate',{currentPassword:password,confirm:true},cookie)).status,200);
      assert.equal((await call('auth/me',null,cookie)).status,401);
      assert.equal((await login(newEmail)).status,401);
      assert.equal((await call('profiles/'+a.id)).status,404);
      const search=await call('users/search?q='+a.username);
      assert.equal(search.status,200);
      assert.ok(!JSON.stringify(search.data).includes(a.username));
      assert.equal((await call('posts/'+postId)).status,404);
      assert.equal((await call('users/'+a.id+'/portfolio')).status,404);
      const deliveries = inbox.length;
      assert.equal((await call('auth/forgot-password',{email:newEmail})).status,200);
      assert.equal(inbox.length,deliveries);
      const [[retained]] = await pool.execute('SELECT p.id FROM posts p JOIN portfolios f ON f.user_id=p.user_id WHERE p.user_id=? AND p.id=? AND f.id=?',[a.id,postId,portfolioId]);
      assert.ok(retained);
      await revoked(secondSocket);
      const [[row]]=await pool.execute('SELECT u.is_active FROM users u JOIN profiles p ON p.user_id=u.id JOIN chat_participants c ON c.user_id=u.id WHERE u.id=? AND c.room_id=?',[a.id,room]);
      assert.equal(Number(row.is_active),0);
    });
    await check('Persistent logout and absolute expiration',async()=>{
      const p=await login(b.username,{rememberMe:true}), sid=p.cookie.split(';')[0];
      assert.equal((await send('logout',{},sid)).status,200);
      assert.equal((await call('auth/me',null,sid)).status,401);
      await pool.execute("UPDATE sessions SET expires=UNIX_TIMESTAMP()-1 WHERE JSON_UNQUOTE(JSON_EXTRACT(data,'$.userId'))=?",[b.id]);
      assert.equal((await call('auth/me',null,cb)).status,401);
    });
  } finally {
    sockets.forEach(socket=>socket.close());
    await new Promise(resolve=>io.close(resolve));
    const db=await pool.getConnection();
    try {
      const [[identity]] = await db.query('SELECT DATABASE() db, CURRENT_USER() account');
      assert.equal(identity.db, expectedDatabase, 'Cleanup database identity mismatch');
      assert.equal(identity.account, target.account, 'Cleanup account identity mismatch');
      await db.beginTransaction();
      for (const account of accounts) {
        const [rows] = await db.execute('SELECT CAST(id AS CHAR) id, username, email FROM users WHERE id=? FOR UPDATE', [account.id]);
        assert.equal(rows.length, 1, 'Tracked fixture not found');
        assert.equal(rows[0].username, account.username, 'Fixture username mismatch');
        assert.ok(rows[0].email === account.email || (account === accounts[0] && rows[0].email === newEmail), 'Fixture email mismatch');
      }
      if (postId) await db.execute('DELETE FROM posts WHERE id=? AND user_id=? AND content=?',[postId,accounts[0].id,prefix]);
      if (portfolioId) await db.execute('DELETE FROM portfolios WHERE id=? AND user_id=? AND title=?',[portfolioId,accounts[0].id,prefix]);
      if (room) {
        const [rooms] = await db.execute('SELECT CAST(created_by AS CHAR) created_by FROM chat_rooms WHERE id=? FOR UPDATE', [room]);
        assert.equal(rooms.length, 1, 'Tracked room not found');
        assert.equal(rooms[0].created_by, String(accounts[0].id), 'Tracked room owner mismatch');
        const [members] = await db.execute('SELECT CAST(user_id AS CHAR) user_id FROM chat_participants WHERE room_id=? FOR UPDATE', [room]);
        const fixtureIds = new Set(accounts.map(account => String(account.id)));
        assert.ok(members.length > 0 && members.every(member => fixtureIds.has(member.user_id)), 'Room contains a non-fixture member');
        await db.execute('DELETE FROM chat_messages WHERE room_id=?', [room]);
        await db.execute('DELETE FROM chat_participants WHERE room_id=?', [room]);
        await db.execute('DELETE FROM chat_rooms WHERE id=? AND created_by=?', [room, accounts[0].id]);
      }
      for(const account of accounts) {
        await db.execute("DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data,'$.userId'))=?",[account.id]);
        await db.execute('DELETE FROM email_change_tokens WHERE user_id=?',[account.id]);
        await db.execute('DELETE FROM password_reset_tokens WHERE user_id=?',[account.id]);
        await db.execute('DELETE FROM profiles WHERE user_id=?',[account.id]);
        const [deleted] = await db.execute('DELETE FROM users WHERE id=? AND username=?',[account.id,account.username]);
        assert.equal(deleted.affectedRows, 1, 'Tracked fixture removal failed');
      }
      await db.commit();
      console.log('PASS Scoped email/deactivation fixture cleanup');
    } catch(error){await db.rollback();throw error;} finally {db.release();}
  }
  console.log('EMAIL_SECURITY_TOTAL|' + count + '|0');
}
run().catch(error=>{console.error('Security suite failed:',error.code || error.name, error.stack?.split('\n').find(l=>l.includes('test-email-security.js:'))?.trim());process.exitCode=1;})
.finally(async()=>{try { await sessionStore?.close(); } finally { await pool.end(); }});
