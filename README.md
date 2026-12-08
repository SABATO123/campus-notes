# Campus Notes

Campus Notes is a small, responsive study-notes app. Create, edit, delete, search, categorize, and favorite notes from a single dashboard.

## Run locally

```sh
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Notes are stored in `data/notes.json`; the sample notes are copied there the first time the server starts. Set `NOTES_FILE` to choose another storage path.

## API

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/notes` | List notes; supports `q`, `category`, and `favorite=true` filters |
| `GET` | `/api/notes/:id` | Get a note |
| `POST` | `/api/notes` | Create a note (`title`, `body`; optional `category`, `author`, `favorite`) |
| `PATCH` | `/api/notes/:id` | Update one or more note fields |
| `DELETE` | `/api/notes/:id` | Delete a note |
| `GET` | `/health` | Container health check |

Notes have a 120-character title limit, 5,000-character body limit, and 50-character subject limit.

## Docker

Build and run the container with persistent storage:

```sh
docker build -t campus-notes .
docker run --rm -p 3000:3000 -v campus-notes-data:/data campus-notes
```

The app stores notes in `/data/notes.json` inside the container. Mounting `/data` keeps them between container runs.

## Development

```sh
npm test
```

The app does not currently include user accounts; the notes API is intended for a local or trusted single-user deployment.
CI: Jenkins declarative pipeline (Activity 13)
