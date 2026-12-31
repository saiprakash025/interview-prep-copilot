process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.GEMINI_API_KEY = 'test-key';

const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const app = require('../app');

const realFetch = global.fetch;
let geminiReply;
let geminiRequest;
// Stub Gemini only; everything else goes to the test server.
global.fetch = (url, opts) => {
  if (!String(url).includes('generativelanguage')) return realFetch(url, opts);
  geminiRequest = { url: String(url), opts };
  return Promise.resolve(new Response(JSON.stringify(geminiReply), { status: 200 }));
};

const reply = (questions, finishReason = 'STOP') => ({
  candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify({ questions }) }] } }]
});

let server;
let base;

async function call(method, path, { token, body } = {}) {
  const res = await realFetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body)
  });
  return { status: res.status, body: await res.json() };
}

const register = async (email) =>
  (await call('POST', '/api/auth/register', { body: { name: 'T', email, password: 'password123' } })).body.token;

test.before(async () => {
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/interview-prep-test');
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server.close();
  await mongoose.disconnect();
});

test('API', async (t) => {
  const owner = await register('a@example.com');
  const other = await register('b@example.com');
  let jdId;
  let setId;

  await t.test('rejects weak or malformed credentials', async () => {
    for (const body of [
      { name: 'x', email: 'c@example.com', password: '1' },
      { name: 'x', email: 'nope', password: 'password123' },
      { name: 'x', email: { $ne: null }, password: 'password123' }
    ]) {
      assert.equal((await call('POST', '/api/auth/register', { body })).status, 400);
    }
    const injected = await call('POST', '/api/auth/login', { body: { email: { $ne: null }, password: 'password123' } });
    assert.equal(injected.status, 400);
  });

  await t.test('validates JD length and counts', async () => {
    const long = await call('POST', '/api/jd', { token: owner, body: { companyName: 'Acme', rawText: 'x'.repeat(15001) } });
    assert.equal(long.status, 400);
    jdId = (await call('POST', '/api/jd', { token: owner, body: { companyName: 'Acme', rawText: 'React' } })).body._id;
    const big = await call('POST', `/api/jd/${jdId}/generate`, { token: owner, body: { counts: { technical: '500' } } });
    assert.equal(big.status, 400);
  });

  await t.test('hides upstream errors and truncated output', async () => {
    geminiReply = reply([{ text: 'Q', category: 'hr', difficulty: 'easy' }], 'MAX_TOKENS');
    const res = await call('POST', `/api/jd/${jdId}/generate`, { token: owner });
    assert.equal(res.status, 500);
    assert.equal(res.body.details, undefined);
  });

  await t.test('normalises labels and sends the key in a header', async () => {
    geminiReply = reply([
      { text: 'Q1', category: 'HR', difficulty: 'Easy' },
      { text: 'Q2', category: 'technical', difficulty: 'hard' },
      { text: 'bad', category: 'other', difficulty: 'easy' }
    ]);
    const res = await call('POST', `/api/jd/${jdId}/generate`, { token: owner });
    assert.equal(res.status, 201);
    assert.equal(res.body.questions.length, 2);
    assert.equal(geminiRequest.opts.headers['x-goog-api-key'], 'test-key');
    assert.ok(!geminiRequest.url.includes('key='));
    setId = res.body._id;
  });

  await t.test('checks ownership and index, and keeps notes', async () => {
    const path = `/api/attempts/${setId}/0`;
    assert.equal((await call('PATCH', path, { token: other, body: { status: 'answered' } })).status, 404);
    assert.equal((await call('GET', `/api/attempts/${setId}`, { token: other })).status, 404);
    for (const index of ['999', '-1', '0.5', 'abc']) {
      const res = await call('PATCH', `/api/attempts/${setId}/${index}`, { token: owner, body: { status: 'answered' } });
      assert.equal(res.status, 400);
    }
    await call('PATCH', path, { token: owner, body: { status: 'flagged', notes: 'revise' } });
    await call('PATCH', path, { token: owner, body: { status: 'answered' } });
    const saved = (await call('GET', `/api/attempts/${setId}`, { token: owner })).body;
    assert.deepEqual([saved.length, saved[0].status, saved[0].notes], [1, 'answered', 'revise']);
    const [summary] = (await call('GET', '/api/dashboard', { token: owner })).body;
    assert.equal(summary.progressPercent, 50);
    assert.equal(summary.jdId, jdId);
  });

  await t.test('limits repeated bad logins', async () => {
    let status;
    for (let i = 0; i < 12; i++) {
      status = (await call('POST', '/api/auth/login', { body: { email: 'a@example.com', password: 'wrong' } })).status;
    }
    assert.equal(status, 429);
  });
});
