const notesGrid = document.querySelector('#notes-grid');
const searchInput = document.querySelector('#search-input');
const categoryFilter = document.querySelector('#category-filter');
const noteDialog = document.querySelector('#note-dialog');
const noteForm = document.querySelector('#note-form');
const formError = document.querySelector('#form-error');
const toast = document.querySelector('#toast');

let notes = [];
let currentFilter = 'all';
let editingId = null;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('visible'), 3000);
}

async function requestNotes(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || 'Something went wrong. Please try again.');
  }
  return response.status === 204 ? null : response.json();
}

function categoryColor(category) {
  let total = 0;
  for (const character of category) total += character.charCodeAt(0);
  return `color-${total % 5}`;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function updateCategories() {
  const selected = categoryFilter.value;
  const categories = [...new Set(notes.map((note) => note.category || 'General'))]
    .sort((a, b) => a.localeCompare(b));

  categoryFilter.replaceChildren(new Option('All subjects', ''));
  const datalist = document.querySelector('#subject-options');
  datalist.replaceChildren();
  for (const category of categories) {
    categoryFilter.add(new Option(category, category));
    datalist.append(makeElement('option'));
    datalist.lastElementChild.value = category;
  }
  categoryFilter.value = categories.includes(selected) ? selected : '';
}

function createNoteCard(note) {
  const card = makeElement('article', 'note-card');
  const top = makeElement('div', 'note-card-top');
  top.append(makeElement('span', `subject-chip ${categoryColor(note.category || 'General')}`, note.category || 'General'));

  const actions = makeElement('div', 'card-actions');
  const favorite = makeElement('button', `icon-button favorite-button${note.favorite ? ' is-favorite' : ''}`, note.favorite ? '★' : '☆');
  favorite.type = 'button';
  favorite.dataset.action = 'favorite';
  favorite.dataset.id = note.id;
  favorite.setAttribute('aria-label', note.favorite ? 'Remove from favorites' : 'Add to favorites');
  favorite.setAttribute('aria-pressed', String(Boolean(note.favorite)));

  const edit = makeElement('button', 'icon-button', '✎');
  edit.type = 'button';
  edit.dataset.action = 'edit';
  edit.dataset.id = note.id;
  edit.setAttribute('aria-label', `Edit ${note.title}`);

  const remove = makeElement('button', 'icon-button', '×');
  remove.type = 'button';
  remove.dataset.action = 'delete';
  remove.dataset.id = note.id;
  remove.setAttribute('aria-label', `Delete ${note.title}`);
  actions.append(favorite, edit, remove);
  top.append(actions);

  const title = makeElement('h3', '', note.title);
  const body = makeElement('p', 'note-card-body', note.body);
  const footer = makeElement('div', 'card-footer');
  footer.append(
    makeElement('span', 'card-author', note.author ? `By ${note.author}` : 'By You'),
    makeElement('span', '', note.favorite ? '★ Saved' : 'Study note')
  );
  card.append(top, title, body, footer);
  return card;
}

function render() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedCategory = categoryFilter.value;
  const visibleNotes = notes.filter((note) => {
    const searchable = `${note.title} ${note.body} ${note.author || ''} ${note.category || ''}`.toLowerCase();
    return (currentFilter !== 'favorites' || note.favorite)
      && (!selectedCategory || (note.category || 'General') === selectedCategory)
      && (!query || searchable.includes(query));
  });

  document.querySelector('#all-count').textContent = notes.length;
  document.querySelector('#favorite-count').textContent = notes.filter((note) => note.favorite).length;
  document.querySelector('#visible-count').textContent = visibleNotes.length;
  document.querySelector('#footer-total').textContent = `${notes.length} ${notes.length === 1 ? 'note' : 'notes'} in your space`;
  document.querySelector('#current-view').textContent = currentFilter === 'favorites' ? 'Favorites' : 'All notes';
  document.querySelector('#section-hint').textContent = currentFilter === 'favorites'
    ? 'Your most important ideas, saved for later.'
    : 'Everything you’ve been learning, together.';

  notesGrid.replaceChildren();
  if (visibleNotes.length) {
    for (const note of visibleNotes) notesGrid.append(createNoteCard(note));
    return;
  }

  const empty = makeElement('div', 'empty-state');
  const icon = makeElement('span', 'empty-icon', notes.length ? '⌕' : '✎');
  icon.setAttribute('aria-hidden', 'true');
  const title = makeElement('h3', '', notes.length ? 'No notes found' : 'Your page is still blank');
  const description = makeElement('p', '', notes.length
    ? 'Try another search or choose a different subject.'
    : 'Start capturing the things you want to remember.');
  empty.append(icon, title, description);
  if (!notes.length) {
    const createButton = makeElement('button', 'button button-primary', 'Create your first note');
    createButton.type = 'button';
    createButton.addEventListener('click', openCreateDialog);
    empty.append(createButton);
  }
  notesGrid.append(empty);
}

async function loadNotes() {
  try {
    notes = await requestNotes('/api/notes');
    updateCategories();
    render();
  } catch (error) {
    notesGrid.replaceChildren(makeElement('div', 'empty-state', error.message));
    showToast(error.message);
  }
}

function openCreateDialog() {
  editingId = null;
  noteForm.reset();
  document.querySelector('#dialog-title').textContent = 'Create a note';
  document.querySelector('#save-note').innerHTML = 'Save note <span aria-hidden="true">→</span>';
  formError.textContent = '';
  noteDialog.showModal();
  document.querySelector('#note-title').focus();
}

function openEditDialog(id) {
  const note = notes.find((item) => item.id === id);
  if (!note) return;
  editingId = id;
  document.querySelector('#dialog-title').textContent = 'Edit your note';
  document.querySelector('#save-note').innerHTML = 'Save changes <span aria-hidden="true">→</span>';
  document.querySelector('#note-title').value = note.title;
  document.querySelector('#note-category').value = note.category || 'General';
  document.querySelector('#note-body').value = note.body;
  formError.textContent = '';
  noteDialog.showModal();
  document.querySelector('#note-title').focus();
}

document.querySelector('#create-note').addEventListener('click', openCreateDialog);
document.querySelector('#logout').addEventListener('click', async () => {
  try {
    const response = await fetch('/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Unable to sign out. Please try again.');
    window.location.assign('/login.html');
  } catch (error) {
    showToast(error.message);
  }
});
document.querySelector('.dialog-close').addEventListener('click', () => noteDialog.close());
document.querySelector('.dialog-cancel').addEventListener('click', () => noteDialog.close());
searchInput.addEventListener('input', render);
categoryFilter.addEventListener('change', render);

document.querySelector('.nav-links').addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  currentFilter = button.dataset.filter;
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('active', link === button);
  });
  render();
});

document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !noteDialog.open && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

notesGrid.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = Number(button.dataset.id);
  const note = notes.find((item) => item.id === id);
  if (!note) return;

  if (button.dataset.action === 'edit') {
    openEditDialog(id);
    return;
  }

  if (button.dataset.action === 'delete') {
    if (!window.confirm(`Delete "${note.title}"? This can't be undone.`)) return;
    try {
      await requestNotes(`/api/notes/${id}`, { method: 'DELETE' });
      await loadNotes();
      showToast('Note deleted.');
    } catch (error) {
      showToast(error.message);
    }
    return;
  }

  if (button.dataset.action === 'favorite') {
    try {
      await requestNotes(`/api/notes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ favorite: !note.favorite })
      });
      await loadNotes();
      showToast(note.favorite ? 'Removed from favorites.' : 'Added to favorites.');
    } catch (error) {
      showToast(error.message);
    }
  }
});

noteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.textContent = '';
  const saveButton = document.querySelector('#save-note');
  saveButton.disabled = true;
  const payload = {
    title: document.querySelector('#note-title').value,
    category: document.querySelector('#note-category').value,
    body: document.querySelector('#note-body').value
  };
  const wasEditing = editingId !== null;

  try {
    await requestNotes(wasEditing ? `/api/notes/${editingId}` : '/api/notes', {
      method: wasEditing ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    noteDialog.close();
    await loadNotes();
    showToast(wasEditing ? 'Your changes are saved.' : 'Note created.');
  } catch (error) {
    formError.textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
});

loadNotes();
