const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const ARCHIVE_PATH = process.env.ARCHIVE_PATH
  || path.resolve(__dirname, '../archives/itl-do801-course-materials.zip');
const SESSION_COOKIE = 'campusnotes_session';

async function login(username, password) {
  const response = await fetch(new URL('/login', BASE_URL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  return { response, setCookies: response.headers.getSetCookie() };
}

function sessionCookie(setCookies) {
  const cookie = setCookies.find((value) => value.startsWith(`${SESSION_COOKIE}=`));
  assert.ok(cookie, 'login should set the HTTP-only session cookie');
  return {
    cookie: cookie.split(';', 1)[0],
    attributes: cookie
  };
}

function request(pathname, { cookie, ...options } = {}) {
  const headers = new Headers(options.headers);
  if (cookie) headers.set('Cookie', cookie);
  return fetch(new URL(pathname, BASE_URL), { ...options, headers });
}

test('valid administrator login sets an HTTP-only JWT session cookie', async () => {
  const { response, setCookies } = await login('admin', 'admin123');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user: { username: 'admin', role: 'admin' } });

  const session = sessionCookie(setCookies);
  const token = session.cookie.slice(`${SESSION_COOKIE}=`.length);
  assert.equal(token.split('.').length, 3, 'session cookie should contain a JWT');
  assert.match(session.attributes, /HttpOnly/i);
  assert.match(session.attributes, /SameSite=Lax/i);
  if (process.env.EXPECT_SECURE_COOKIE === 'true') {
    assert.match(session.attributes, /Secure/i);
  }
});

test('incorrect password is rejected without a session cookie', async () => {
  const { response, setCookies } = await login('admin', 'wrong-password');
  assert.equal(response.status, 401);
  assert.equal(setCookies.some((value) => value.startsWith(`${SESSION_COOKIE}=`)), false);
});

test('staff can open the protected notes page', async () => {
  const { response: loginResponse, setCookies } = await login('mutesi', 'lab-week-3');
  assert.equal(loginResponse.status, 200);
  const { cookie } = sessionCookie(setCookies);

  const response = await request('/', { cookie });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.match(await response.text(), /Your notes/);
});

test('anonymous visitors are redirected from the notes page and rejected by the notes API', async () => {
  const pageResponse = await request('/', { redirect: 'manual' });
  assert.equal(pageResponse.status, 302);
  assert.equal(pageResponse.headers.get('location'), '/login.html');

  const notesResponse = await request('/api/notes');
  assert.equal(notesResponse.status, 401);
});

test('staff can create a note, retrieve it, and clean it up', async () => {
  const { response: loginResponse, setCookies } = await login('mutesi', 'lab-week-3');
  assert.equal(loginResponse.status, 200);
  const { cookie } = sessionCookie(setCookies);
  const title = `Integration note ${randomUUID()}`;
  let noteId;

  try {
    const createdResponse = await request('/api/notes', {
      cookie,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body: 'Created by the real endpoint integration test.' })
    });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    noteId = created.id;
    assert.equal(created.title, title);

    const retrievedResponse = await request(`/api/notes/${noteId}`, { cookie });
    assert.equal(retrievedResponse.status, 200);
    assert.equal((await retrievedResponse.json()).title, title);
  } finally {
    if (noteId !== undefined) {
      const deleteResponse = await request(`/api/notes/${noteId}`, { cookie, method: 'DELETE' });
      assert.equal(deleteResponse.status, 204, 'integration note should be removed after the test');
    }
  }
});

test('staff can download the course archive', async () => {
  const { response: loginResponse, setCookies } = await login('mutesi', 'lab-week-3');
  assert.equal(loginResponse.status, 200);
  const { cookie } = sessionCookie(setCookies);

  const response = await request('/downloads/itl-do801-course-materials.zip', { cookie });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/zip/);
  assert.equal(response.headers.get('content-disposition'), 'attachment; filename=ITLDO801-course-materials.zip');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), fs.readFileSync(ARCHIVE_PATH));
});

test('administrator can access the user list without password data', async () => {
  const { response: loginResponse, setCookies } = await login('admin', 'admin123');
  assert.equal(loginResponse.status, 200);
  const { cookie } = sessionCookie(setCookies);

  const response = await request('/admin/users', { cookie });
  assert.equal(response.status, 200);
  const users = await response.json();
  assert.deepEqual(users, [
    { username: 'admin', role: 'admin' },
    { username: 'mutesi', role: 'staff' }
  ]);
  assert.equal(JSON.stringify(users).includes('password'), false);
  assert.equal(JSON.stringify(users).includes('scrypt'), false);
});

test('anonymous users cannot access the administrator user list', async () => {
  const response = await request('/admin/users');
  assert.equal(response.status, 401);
});

test('staff cannot access the administrator user list', async () => {
  const { response: loginResponse, setCookies } = await login('mutesi', 'lab-week-3');
  assert.equal(loginResponse.status, 200);
  const { cookie } = sessionCookie(setCookies);

  const response = await request('/admin/users', { cookie });
  assert.equal(response.status, 403);
});
