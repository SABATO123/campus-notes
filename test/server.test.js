const request = require('supertest');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/server');

function createTestApp() {
  return createApp({ notesFile: null });
}

test('GET /health returns OK', async () => {
  const response = await request(createTestApp()).get('/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'OK');
});

test('GET /api/notes returns the sample notes', async () => {
  const response = await request(createTestApp()).get('/api/notes');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 3);
  assert.equal(response.body[0].title, 'Learn Node.js');
});

test('GET /api/notes supports search, subject, and favorite filters', async () => {
  const app = createTestApp();
  await request(app).patch('/api/notes/1').send({ favorite: true });

  const response = await request(app)
    .get('/api/notes')
    .query({ q: 'node', category: 'General', favorite: 'true' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.map((note) => note.id), [1]);
});

test('GET /api/notes/:id returns a note or a JSON 404', async () => {
  const app = createTestApp();
  const found = await request(app).get('/api/notes/1');
  assert.equal(found.status, 200);
  assert.equal(found.body.title, 'Learn Node.js');

  const missing = await request(app).get('/api/notes/999');
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, { error: 'Note not found' });
});

test('POST /api/notes creates a normalized note with defaults', async () => {
  const response = await request(createTestApp())
    .post('/api/notes')
    .send({ title: '  Learn Docker  ', body: '  Practice containers.  ', category: 'DevOps' });

  assert.equal(response.status, 201);
  assert.equal(response.body.title, 'Learn Docker');
  assert.equal(response.body.body, 'Practice containers.');
  assert.equal(response.body.author, 'You');
  assert.equal(response.body.category, 'DevOps');
  assert.equal(response.body.favorite, false);
});

test('POST /api/notes rejects invalid fields and oversized notes', async () => {
  const app = createTestApp();
  const missingTitle = await request(app).post('/api/notes').send({ body: 'No title' });
  assert.equal(missingTitle.status, 400);
  assert.match(missingTitle.body.error, /title is required/);

  const invalidFavorite = await request(app)
    .post('/api/notes')
    .send({ title: 'Bad favorite', body: 'Text', favorite: 'yes' });
  assert.equal(invalidFavorite.status, 400);

  const tooLong = await request(app)
    .post('/api/notes')
    .send({ title: 'Too long', body: 'x'.repeat(5001) });
  assert.equal(tooLong.status, 400);
});

test('PATCH /api/notes/:id updates a note and rejects empty updates', async () => {
  const app = createTestApp();
  const updated = await request(app)
    .patch('/api/notes/1')
    .send({ title: 'Updated title', favorite: true });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.title, 'Updated title');
  assert.equal(updated.body.favorite, true);
  assert.equal(updated.body.body, 'Practice using Node.js for development operations.');

  const invalid = await request(app).patch('/api/notes/1').send({});
  assert.equal(invalid.status, 400);
});

test('DELETE /api/notes/:id removes a note', async () => {
  const app = createTestApp();
  const deleted = await request(app).delete('/api/notes/1');
  assert.equal(deleted.status, 204);
  assert.equal((await request(app).get('/api/notes/1')).status, 404);

  const missing = await request(app).delete('/api/notes/999');
  assert.equal(missing.status, 404);
});

test('notes persist across app instances when a data file is configured', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-notes-'));
  const notesFile = path.join(directory, 'notes.json');

  try {
    const firstApp = createApp({ notesFile });
    const created = await request(firstApp)
      .post('/api/notes')
      .send({ title: 'Persistent note', body: 'Saved to disk.' });
    assert.equal(created.status, 201);

    const secondApp = createApp({ notesFile });
    const response = await request(secondApp).get(`/api/notes/${created.body.id}`);
    assert.equal(response.status, 200);
    assert.equal(response.body.title, 'Persistent note');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('malformed JSON receives a JSON validation error', async () => {
  const response = await request(createTestApp())
    .post('/api/notes')
    .set('Content-Type', 'application/json')
    .send('{"title":');
  assert.equal(response.status, 400);
  assert.equal(response.body.error, 'Request body must be valid JSON');
});
