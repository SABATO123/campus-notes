# Campus Notes

Campus Notes is a study-notes app with JSON file storage, role-based sign-in,
and a downloadable ITLDO801 course archive.

## Run locally

Use Node.js 24 and install the locked dependencies:

```sh
npm ci
export JWT_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
npm start
```

Open [http://localhost:3000](http://localhost:3000). The home page redirects
signed-out visitors to the sign-in page. The seeded training accounts are:

| Username | Password | Role |
| --- | --- | --- |
| `admin` | `admin123` | administrator |
| `mutesi` | `lab-week-3` | staff |

These are sample classroom credentials, not suitable for a real deployment.
Passwords are stored as salted scrypt hashes in `seed/users.json`; the user
list API returns only usernames and roles. Set a unique `JWT_SECRET` of at
least 32 bytes and use HTTPS in a real deployment. The session cookie is
HTTP-only and SameSite=Lax; it is marked Secure when `NODE_ENV=production`.

Notes are stored in `data/notes.json`; the sample notes are copied there when
the app starts for the first time. Set `NOTES_FILE` to choose another path.

## Notes and account routes

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/login` | Authenticate with JSON or form-encoded credentials and set an HTTP-only JWT session cookie |
| `POST` | `/logout` | Clear the session cookie |
| `GET` | `/` | Protected notes page |
| `GET` | `/api/session` | Current signed-in user's public details |
| `GET` | `/api/notes` | List notes; supports `q`, `category`, and `favorite=true` |
| `GET` | `/api/notes/:id` | Get a note |
| `POST` | `/api/notes` | Create a note (`title`, `body`; optional `category`, `author`, `favorite`) |
| `PATCH` | `/api/notes/:id` | Update one or more note fields |
| `DELETE` | `/api/notes/:id` | Delete a note |
| `GET` | `/downloads/itl-do801-course-materials.zip` | Download the course archive |
| `GET` | `/admin/users` | Administrator-only user list |
| `GET` | `/health` | Container health check |

All notes and archive routes require a signed-in account. `/admin/users`
returns HTTP 401 when signed out and HTTP 403 for staff accounts. Note titles
are limited to 120 characters, bodies to 5,000 characters, and subjects to 50.

## Docker

Build and run the versioned image with a generated session secret:

```sh
docker build -t campus-notes-sabato:v1.0.0 .
docker run --rm -p 3000:3000 \
  -e JWT_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")" \
  -v campus-notes-data:/data campus-notes-sabato:v1.0.0
```

The app stores notes in `/data/notes.json` inside the container. Mounting
`/data` keeps them between container runs. The image includes the seeded users
and course archive.

## Tests

Run the existing unit tests:

```sh
npm test
```

For integration tests, start the app in one terminal with `npm start`, then
run this in another:

```sh
BASE_URL=http://localhost:3000 npm run test:integration
```

Integration tests use Node's built-in test runner and Fetch API. They create
and remove a uniquely named test note. Set `ARCHIVE_PATH` if the expected
course ZIP is stored at a different location.

The Jenkins pipeline runs unit and integration tests on Node.js 24, builds
the image, and runs its application and integration test runner on an
internal-only Docker network. It does not publish an application port, and
its `post { always { ... } }` block removes the app, network, and CI image
tags.
