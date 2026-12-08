# Photivo API demo

A small gallery app for the Photivo REST API. It lists, creates, renames, publishes, unpublishes, and deletes galleries, manages sets (create, rename, delete), uploads JPEG photos, and moves or deletes photos.

Photivo v1 is a confidential OAuth client. This Node process holds the client secret, the PKCE verifier, and the tokens. The browser never receives them.

The screens are a React app with React Router and Tailwind CSS. In development, Express and the app share one origin so the session cookie can be `SameSite=Lax` on the OAuth callback.

## Requirements

- Node.js 22 or newer
- A Photivo OAuth client: client id, client secret, and this redirect URI registered with Photivo

Email support@photivo.com and ask for an invite URL. Open that link to sign up for the client id and client secret.

## Setup

```bash
cp .env_example .env
```

Fill in `PHOTIVO_CLIENT_ID`, `PHOTIVO_CLIENT_SECRET`, and `SESSION_SECRET`. Generate the session secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

`PHOTIVO_REDIRECT_URI` must match the registered value byte for byte, including the port. The default is `http://localhost:5178/oauth/callback`. Photivo allows `http` only for `localhost` and `127.0.0.1`. Pick one host and keep it.

`PHOTIVO_API_BASE_URL` includes `/api/v1` and has no trailing slash. The default is `https://app.photivo.com/api/v1`.

```bash
npm install
npm run dev
```

Open `http://localhost:5178` and choose **Connect to Photivo**.

If `.env` is missing, or `PHOTIVO_CLIENT_ID` or `PHOTIVO_CLIENT_SECRET` is empty, the demo stays up and serves a setup page. That page lists every `.env` value and the address to ask for an invite. Restart after you save the file.

Upload, publish, unpublish, rename, move, and delete write to a real studio. Deletes are soft deletes on Photivo's side, but this app has no undo. Use a test studio.

`npm run build` then `npm start` serves the production build. A restart drops the in-memory session, so connect again.

## Screens

| Path | What it does |
| --- | --- |
| `/` | Connection, granted scopes, gallery access, docs links |
| `/galleries` | Gallery list, with load more |
| `/galleries/new` | Create a gallery |
| `/galleries/:galleryId` | Rename or delete the gallery, add, rename, or delete sets, select photos to move or delete |
| `/galleries/:galleryId/upload` | JPEG upload |
| `/galleries/:galleryId/publish` | Publish the gallery |
| `/galleries/:galleryId/unpublish` | Unpublish the gallery |

## OAuth

`GET /connect` stores a verifier and a state value in the session, then redirects the browser to Photivo. The URL is built in `server/photivo/oauth.js` (`buildAuthorizeUrl`): response type `code`, the seven authorize parameters, and `code_challenge_method=S256`.

Photivo sends the browser back to `GET /oauth/callback` (`server/routes/auth.js`). The callback checks `state` before it requests a token. On a match it `POST`s to `{base}/oauth/token` with HTTP Basic client authentication and the code verifier. Tokens stay in the server session.

`server/photivo/http.js` refreshes with `POST {base}/oauth/refresh` when the access token is due. A refresh replaces both tokens, and parallel requests share one refresh so a single-use refresh token is not redeemed twice. A `400` or `401` from refresh clears the local tokens. This API has no revoke endpoint. **Disconnect** only deletes the local session.

## Scopes and gallery access

The demo requests ten scopes: `studio.read`, `galleries.read`, `galleries.write`, `galleries.delete`, `sets.read`, `sets.write`, `sets.delete`, `media.read`, `media.write`, `media.delete`. They live in `server/photivo/scopes.js`.

`galleries.all` is never sent in the authorize URL. Photivo strips it from partner requests. The studio user chooses **Owned galleries only** or **All studio galleries** on Photivo's consent screen. The demo reads the granted `scope` from the token response and shows either "Demo-created galleries only" (default) or "All studio galleries" on the Connect, Galleries, and Gallery pages. Delete buttons appear only when the matching `*.delete` scope was granted; otherwise the page says which scope is missing.

| Action | Route | Scope |
| --- | --- | --- |
| Rename gallery | `PATCH /galleries/{galleryId}` | `galleries.write` |
| Publish gallery | `POST /galleries/{galleryId}/publish` | `galleries.write` |
| Unpublish gallery | `POST /galleries/{galleryId}/unpublish` | `galleries.write` |
| Delete gallery | `DELETE /galleries/{galleryId}` | `galleries.delete` |
| Rename set | `PATCH /galleries/{galleryId}/sets/{setId}` | `sets.write` |
| Delete set | `DELETE /galleries/{galleryId}/sets/{setId}` | `sets.delete` |
| Move photos | `POST /galleries/{galleryId}/media/move` | `media.write` |
| Delete photos | `DELETE /galleries/{galleryId}/media` | `media.delete` |

Photivo answers the deletes with `204`. Photo delete and move take up to 100 ids, and a move needs two different sets in the same gallery. Gallery names are 1 to 200 characters and set names 1 to 35. Every delete asks for confirmation first.

## Upload

`server/photivo/uploads.js` checks the file name, the size, and the JPEG magic bytes (`FF D8 FF`). One accepted file is signed with `POST /galleries/:id/uploads`. Two to ten files use `POST /galleries/:id/uploads/batch`. Each successful file is `PUT` to the signed URL with the headers Photivo returned, and without an `Authorization` header. The demo then `POST`s `/galleries/:id/media` for the files that reached storage, and finalizes the batch with `expectedCount` equal to the number of media ids. A failed `PUT` is left out of register and finalize.

## Where secrets live

`.env` is listed in `.gitignore`. `.env_example` keeps `PHOTIVO_CLIENT_SECRET` and `SESSION_SECRET` empty. Do not put real values in `.env_example`. The browser receives a CSRF token and redacted errors. Access tokens, refresh tokens, the client secret, and the code verifier are removed before a payload is shown.

## API reference

This client follows the public Photivo partner guide and the OpenAPI document. The tests in this repo do not call a live studio.

Live docs for your base URL:

- `{PHOTIVO_API_BASE_URL}/docs`
- `{PHOTIVO_API_BASE_URL}/openapi.json`

`npm run check:routes` fetches that OpenAPI document and checks that every method and path this demo calls (`server/photivo/operations.js`) is present with the expected scope, and that each requested scope is declared in the `oauth2` security scheme. It is not part of `npm test`. Point it at another base with `PHOTIVO_API_BASE_URL`.

## Troubleshooting

- `invalid_client`: check `PHOTIVO_CLIENT_ID` and `PHOTIVO_CLIENT_SECRET`.
- `invalid_grant`: the code expired (about 60 seconds) or the redirect URI does not match.
- `State did not match`: start again from **Connect to Photivo**. No token was requested.
- `insufficient_scope`: the connection is missing the scope named in the error. Reconnect after Photivo grants it.
- An empty client id or client secret serves the setup page instead of exiting.
- The demo still exits on startup if those keys are set and another required value is empty, or `PORT` does not match the redirect URI.

## Tests

```bash
npm test
```

The tests cover PKCE, the authorize URL, a state mismatch that does not call Photivo, image URLs, the upload pipeline, a single shared refresh, the resource client methods, the `/api` routes (with a stubbed Photivo), scope and gallery-access handling, and the route checker. They do not need credentials.

## Extending it

Add a call in `server/photivo/resources.js` and a route under `server/routes/api.js`. Keep the client secret and the tokens in this process. Pass gallery, set, and media ids through as opaque strings.

## Not included

Reorder, cover photos, video, and passwords are not in this demo. Disconnect does not revoke the grant at Photivo.

## License

MIT. Copyright (c) 2026 Photivo.
