
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Load sample notes from the seed file
const seedPath = path.join(__dirname, '../seed/notes-sample.json');

let notes = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

// Health check for Docker
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK' });
});

// Get all notes
app.get('/api/notes', (req, res) => {
  res.json(notes);
});

// Get one note by ID
app.get('/api/notes/:id', (req, res) => {
  const note = notes.find(
    (item) => item.id === Number(req.params.id)
  );

  if (!note) {
    return res.status(404).json({ error: 'Note not found' });
  }

  res.json(note);
});

// Add a new note
app.post('/api/notes', (req, res) => {
  const { title, body, author } = req.body;

  if (!title || !body) {
    return res.status(400).json({
      error: 'title and body are required'
    });
  }

  const newNote = {
    id: notes.length
      ? Math.max(...notes.map((note) => note.id)) + 1
      : 1,
    title,
    body,
    author: author || 'Anonymous'
  };

  notes.push(newNote);

  res.status(201).json(newNote);
});

// Start server only when this file is run directly
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Campus Notes server listening on port ${PORT}`);
  });
}

module.exports = app;
