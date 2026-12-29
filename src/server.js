const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const PORT = process.env.PORT || 3000;
const seedPath = path.join(__dirname, '../seed/notes-sample.json');
const usersPath = path.join(__dirname, '../seed/users.json');
const defaultArchivePath = path.join(__dirname, '../archives/itl-do801-course-materials.zip');
const SESSION_COOKIE = 'campusnotes_session';
const JWT_ISSUER = 'campus-notes';
const JWT_AUDIENCE = 'campus-notes';
const SESSION_DURATION_MS = 60 * 60 * 1000;
const allowedFields = new Set(['title', 'body', 'author', 'category', 'favorite']);

function readNotes(notesFile) {
  if (!notesFile) {
    return JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  }

  try {
    return JSON.parse(fs.readFileSync(notesFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }

    const seedNotes = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
    fs.mkdirSync(path.dirname(notesFile), { recursive: true });
    fs.writeFileSync(notesFile, `${JSON.stringify(seedNotes, null, 2)}\n`);
    return seedNotes;
  }
}

function saveNotes(notesFile, notes) {
  if (!notesFile) {
    return;
  }

  fs.mkdirSync(path.dirname(notesFile), { recursive: true });
  const temporaryFile = `${notesFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryFile, `${JSON.stringify(notes, null, 2)}\n`);
  fs.renameSync(temporaryFile, notesFile);
}

function validateFields(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'A note object is required';
  }

  const fields = Object.keys(input);
  if (fields.some((field) => !allowedFields.has(field))) {
    return 'Only title, body, author, category, and favorite are allowed';
  }

  if (partial && fields.length === 0) {
    return 'At least one note field is required';
  }

  for (const [field, maxLength] of [
    ['title', 120],
    ['body', 5000],
    ['author', 80],
    ['category', 50]
  ]) {
    if (!Object.hasOwn(input, field)) {
      if (!partial && (field === 'title' || field === 'body')) {
        return `${field} is required`;
      }
      continue;
    }

    if (typeof input[field] !== 'string' || !input[field].trim()) {
      return `${field} must be a non-empty string`;
    }
    if (input[field].trim().length > maxLength) {
      return `${field} must be ${maxLength} characters or fewer`;
    }
  }

  if (Object.hasOwn(input, 'favorite') && typeof input.favorite !== 'boolean') {
    return 'favorite must be a boolean';
  }

  return null;
}

function createApp({
  notesFile = process.env.NOTES_FILE || path.join(__dirname, '../data/notes.json'),
  archivePath = process.env.ARCHIVE_PATH || defaultArchivePath,
  jwtSecret = process.env.JWT_SECRET
} = {}) {
  if (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret) < 32) {
    throw new Error('JWT_SECRET must be set to a secret of at least 32 bytes');
  }

  const app = express();
  let notes = readNotes(notesFile);
  const users = JSON.parse(fs.readFileSync(usersPath, 'utf8'));
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DURATION_MS
  };
  const clearCookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieOptions.secure,
    path: '/'
  };

  app.use(express.json({ limit: '32kb' }));
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'OK' });
  });

  app.post('/login', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const user = users.find((item) => item.username === username);
    const dummySalt = 'campus-notes-invalid-account';
    const [scheme, salt, hash] = user?.passwordHash.split('$') || [];
    const validHash = scheme === 'scrypt' && /^[a-f\d]{128}$/i.test(hash || '');
    const candidateSalt = validHash ? salt : dummySalt;
    const expectedHash = validHash
      ? Buffer.from(hash, 'hex')
      : crypto.scryptSync('invalid-account-password', dummySalt, 64);
    const passwordHash = crypto.scryptSync(password, candidateSalt, expectedHash.length);
    const passwordMatches = crypto.timingSafeEqual(passwordHash, expectedHash);

    if (!user || !validHash || !passwordMatches) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const token = jwt.sign(
      { sub: user.id },
      jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: '1h',
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE
      }
    );
    res.cookie(SESSION_COOKIE, token, cookieOptions);
    res.json({ user: { username: user.username, role: user.role } });
  });

  app.post('/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE, clearCookieOptions);
    res.status(204).end();
  });

  function getAuthenticatedUser(req) {
    const cookie = (req.headers.cookie || '')
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
    if (!cookie) return null;

    try {
      const token = decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1));
      const payload = jwt.verify(token, jwtSecret, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE
      });
      return users.find((user) => user.id === payload.sub) || null;
    } catch {
      return null;
    }
  }

  function requireAuthentication(req, res, next) {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = user;
    next();
  }

  app.get(['/', '/index.html'], (req, res) => {
    if (!getAuthenticatedUser(req)) {
      return res.redirect('/login.html');
    }
    res.sendFile(path.join(__dirname, '../public/index.html'));
  });

  app.use(express.static(path.join(__dirname, '../public'), { index: false }));

  app.get('/api/session', requireAuthentication, (req, res) => {
    res.json({ user: { username: req.user.username, role: req.user.role } });
  });

  app.use('/api', requireAuthentication);

  app.get('/api/notes', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const favoritesOnly = req.query.favorite === 'true';
    const filteredNotes = notes.filter((note) => {
      const matchesQuery = !query
        || `${note.title} ${note.body} ${note.author || ''} ${note.category || ''}`.toLowerCase().includes(query);
      const matchesCategory = !category || (note.category || 'General') === category;
      return matchesQuery && matchesCategory && (!favoritesOnly || note.favorite === true);
    });

    res.json(filteredNotes);
  });

  app.get('/api/notes/:id', (req, res) => {
    const note = notes.find((item) => item.id === Number(req.params.id));
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }
    res.json(note);
  });

  app.post('/api/notes', (req, res) => {
    const error = validateFields(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    const newNote = {
      id: notes.reduce((maxId, note) => Math.max(maxId, note.id), 0) + 1,
      title: req.body.title.trim(),
      body: req.body.body.trim(),
      author: req.body.author?.trim() || 'You',
      category: req.body.category?.trim() || 'General',
      favorite: req.body.favorite ?? false
    };

    notes.push(newNote);
    try {
      saveNotes(notesFile, notes);
    } catch (saveError) {
      notes.pop();
      throw saveError;
    }
    res.status(201).json(newNote);
  });

  app.patch('/api/notes/:id', (req, res) => {
    const note = notes.find((item) => item.id === Number(req.params.id));
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const error = validateFields(req.body, { partial: true });
    if (error) {
      return res.status(400).json({ error });
    }

    const previousNote = { ...note };
    for (const field of Object.keys(req.body)) {
      note[field] = field === 'favorite' ? req.body[field] : req.body[field].trim();
    }
    try {
      saveNotes(notesFile, notes);
    } catch (saveError) {
      Object.assign(note, previousNote);
      throw saveError;
    }
    res.json(note);
  });

  app.delete('/api/notes/:id', (req, res) => {
    const noteIndex = notes.findIndex((item) => item.id === Number(req.params.id));
    if (noteIndex === -1) {
      return res.status(404).json({ error: 'Note not found' });
    }

    const [deletedNote] = notes.splice(noteIndex, 1);
    try {
      saveNotes(notesFile, notes);
    } catch (saveError) {
      notes.splice(noteIndex, 0, deletedNote);
      throw saveError;
    }
    res.status(204).end();
  });

  app.get('/downloads/itl-do801-course-materials.zip', requireAuthentication, (req, res, next) => {
    res.download(archivePath, 'ITLDO801-course-materials.zip', (error) => {
      if (error && !res.headersSent) next(error);
    });
  });

  app.get('/admin/users', requireAuthentication, (req, res) => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator permission required' });
    }
    res.json(users.map(({ username, role }) => ({ username, role })));
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
      return res.status(400).json({ error: 'Request body must be valid JSON' });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large' });
    }

    console.error('Request failed:', error);
    res.status(500).json({ error: 'Unable to save notes' });
  });

  return app;
}

const app = createApp();

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Campus Notes server listening on port ${PORT}`);
  });
}

module.exports = app;
module.exports.createApp = createApp;
