
const request = require('supertest');
const app = require('../src/server');
const { test } = require('node:test');
const assert = require('node:assert/strict');

test('1. GET /health returns OK', async () => {
  const response = await request(app).get('/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'OK');
});

test('2. GET /api/notes returns an array', async () => {
  const response = await request(app).get('/api/notes');
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.body));
});

test('3. GET /api/notes returns three sample notes', async () => {
  const response = await request(app).get('/api/notes');
  assert.equal(response.body.length, 3);
  assert.equal(response.body[0].title, 'Learn Node.js');
});

test('4. GET /api/notes/1 returns the correct note', async () => {
  const response = await request(app).get('/api/notes/1');
  assert.equal(response.status, 200);
  assert.equal(response.body.title, 'Learn Node.js');
});

test('5. GET /api/notes/999 returns 404', async () => {
  const response = await request(app).get('/api/notes/999');
  assert.equal(response.status, 404);
  assert.equal(response.body.error, 'Note not found');
});

test('6. POST /api/notes creates a new note', async () => {
  const response = await request(app)
    .post('/api/notes')
    .send({
      title: 'Learn Docker',
      body: 'Practice containerisation.',
      author: 'Sabato'
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.title, 'Learn Docker');
  assert.equal(response.body.author, 'Sabato');
});

test('7. POST /api/notes rejects a missing title', async () => {
  const response = await request(app)
    .post('/api/notes')
    .send({ body: 'This note has no title.' });

  assert.equal(response.status, 400);
});

test('8. POST /api/notes rejects a missing body', async () => {
  const response = await request(app)
    .post('/api/notes')
    .send({ title: 'Missing body' });

  assert.equal(response.status, 400);
});
