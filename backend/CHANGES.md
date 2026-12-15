# ReqSync backend: what changed

## Setup

```bash
npm install
cp .env.example .env      # then fill in MONGODB_URI, JWT_SECRET, PM_INVITE_CODE, CLIENT_URL
npm run server            # development (nodemon)
```

New `.env` values: `JWT_SECRET` (required), `PM_INVITE_CODE` (needed to register a PM),
`CLIENT_URL` (frontend addresses allowed by CORS, comma-separated).

All routers are now mounted:

| Prefix | Who |
|---|---|
| `/api/client` | Client |
| `/api/pm` | Project manager |
| `/api/developer` | Developer |
| `/api/project` | Create project (PM) |

## Changes the frontend must handle

1. **Client routes need the login token.** Except `/register` and `/login`, every `/api/client/...`
   request must send `Authorization: Bearer <token>`. A client can only open their own project
   (otherwise `403`).
2. **Clients are linked to a project by the PM**, not at registration (`project` in the register
   body is ignored). PM calls `POST /api/pm/link-client` with `{ projectId, email }`.
3. **PM registration needs `inviteCode`** matching `PM_INVITE_CODE`.
4. **`POST /api/project/create` needs a PM token.** The logged-in PM becomes the project's manager;
   `projectManager` in the body is ignored.
5. **Passwords are at least 8 characters** for every role (clients were 6).
6. **New task status `ready-for-review`.** Developers send `in-progress` or `ready-for-review`.
   Sending `completed` still works but now means "submit for review": only the client can
   complete work (`/accept`) or send it back (`/rework`).
7. **PM must give remarks for every change-request decision**, approve included (UC-12).
   Approving now updates the linked requirement (applies `newTitle` / `newDescription` if the
   client gave them) and reopens finished work as `in-progress`.
8. **PM can only review a requirement while it is `pending`.** While it waits for the client's
   clarification, review returns `400`.
9. **Change requests**: allowed on any requirement except a rejected one; one pending change
   request per requirement; `description`, `newTitle`, `newDescription` are optional.
10. **Errors** always look like `{ success: false, message }` and never contain server details.
    Too many failed logins return `429`.

Everything else keeps the same URLs and response shapes.

## New endpoints

| Method and path | Purpose |
|---|---|
| `GET /api/client/profile` | Own profile (old `/:clientId/profile` still works for your own id) |
| `POST /api/client/:projectId/requirements/:requirementId/accept` | Client accepts work → Completed |
| `POST /api/client/:projectId/requirements/:requirementId/rework` | `{ reason }` → back to In Progress |
| `GET/POST /api/client/:projectId/requirements/:requirementId/comments` | Comments, `{ text }` |
| `GET /api/client/:projectId/activity` | Project activity history |
| `POST /api/pm/link-client` | `{ projectId, email }` |
| `GET /api/pm/activity/:projectId` | Project activity history |
| `GET/POST /api/pm/requirement-comments/:projectId/:reqId` | Comments, `{ text }` |
| `GET/POST /api/developer/project/:projectId/task/:reqId/comments` | Comments, `{ text }` |

## Statuses

Stored on each requirement as `status` (PM decision) + `taskStatus` (work). The client API
returns the combined label from the SRS; PM and developer responses also include `displayStatus`.

| status | taskStatus | Label (client sees) |
|---|---|---|
| pending | not-assigned | Pending |
| clarification | not-assigned | Clarification Needed |
| rejected | not-assigned | Rejected |
| approved | not-assigned / assigned | Approved |
| approved | in-progress | In Progress |
| approved | ready-for-review | Ready for Review |
| approved | completed | Completed |

## Progress

One calculation everywhere (client, PM, project list): the average over approved requirements,
where assigned = 0%, in progress = 50%, ready for review = 75%, completed = 100%.
It is saved whenever a requirement changes; reading progress no longer writes to the database.

## Under the hood

- One shared login check per role (`middleware/auth.js`) and one error handler.
- The developer's tasks, recent activity and change notices are read from the projects, so they
  can no longer drift out of sync (the copies on the developer document were removed).
- Activity history (`project.activity`) records every significant action with time and user;
  no route can edit or delete it.
- `REQ-` and `CR-` numbers come from an atomic counter, so they never repeat.
- Helmet security headers, CORS limited to `CLIENT_URL`, 100 KB request limit,
  login rate limiting, input type checks on every field.
- Unused packages removed: `bcrypt`, `crypto`, `axios`, `multer`, `cloudinary`.
