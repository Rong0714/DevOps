# Mini MP3 Library – JavaScript Unit Testing Demo

This is a small, working website with a login screen, local MP3 storage, and unit and security tests. The application itself has **no runtime dependencies** and uses only built-in Node.js modules. The only npm package is `documentation`, a development dependency used to generate the documentation. Requires **Node.js 20 or newer**.

## Setup

Open CMD or PowerShell in this folder and install the development dependency once:

```cmd
npm install
```

## Run the website

```cmd
npm run dev
```

Open **http://localhost:3000**.

Demo login: **demo** / **DemoPass123!**.

Choose an `.mp3` file (up to 10 MB) and click **Upload MP3**. Uploaded MP3s are stored in the local `uploads/` folder and can be played in the browser. Log out to confirm that the library requires a login. The `uploads/` folder is created automatically and is not committed to Git.

## Run the tests

Open another terminal in the same folder, or stop the server with Ctrl+C, and run:

```cmd
npm test
```

The tests use Node.js's built-in test runner, so no testing library is needed. `tests/logic.test.js` contains unit tests for the functions in `logic.js`, and `tests/server.test.js` is an integration test that starts a temporary server with its own temporary upload folder. Security tests cover wrong-password rejection, protection against directory traversal in filenames, rejecting fake or oversized MP3s, and blocking uploads and playback without logging in.

The same tests run automatically on GitHub Actions (`.github/workflows/Tests.yml`) on every push and pull request.

## Generate the documentation

```cmd
npm run docs
```

This builds an HTML website in the `docs/` folder from the JSDoc comments (`/** ... */`) in `logic.js`, `app.js` and `public/client.js`, then opens it in your default browser. `documentation.yml` adds this README to the start of the generated site. Use `npm run docs-gen` to build the documentation without opening it. The `docs/` folder is not committed to Git because it can be rebuilt at any time.

## Logging

While the server is running, the terminal shows one line for each request with its status code and how long it took, along with logins, logouts, uploads and file playback. Unexpected server errors are printed with `console.error` so they are not hidden behind the "Server error." message. Passwords, password hashes and session tokens are never logged. The browser also logs each API call and its result in the developer console (F12).

To see extra debug messages from `logic.js`, such as when a filename is cleaned or a file fails the MP3 check, set `DEBUG` before starting the server:

```powershell
$env:DEBUG=1; npm run dev
```

In CMD, run `set DEBUG=1` first and then `npm run dev`. Debug messages are off by default so test output stays clean.

## Code quality

The code is checked with SonarQube for IDE in Visual Studio Code. The request handler in `app.js` is split into small route functions (`handleLogin`, `handleUpload`, `handleAudio` and others) that are chosen by `routeRequest`, which keeps each function easy to read and below SonarQube's complexity limit.

## Files

- `logic.js`: Small, testable functions (password hashing, login, filename cleaning, MP3 checks).
- `app.js`: Node HTTP server and API (login, logout, upload, listing, playback), split into one function per route.
- `public/`: HTML, CSS and browser JavaScript for the login and MP3 library.
- `tests/logic.test.js`: Unit tests, including security-related tests.
- `tests/server.test.js`: API integration and security test.
- `documentation.yml`: Configuration for the generated documentation.
- `package.json`: npm scripts (`dev`, `test`, `docs`, `docs-gen`, `docs-show`) and the documentation dependency.

## Important security note

**Educational demo only.** This uses a deliberately public demo account, in-memory sessions (lost when the server restarts), local storage, and basic MP3 signature checks. It is **not** ready for public deployment or untrusted users. A real application also needs account registration and management, persistent user records, HTTPS, login rate limiting, stronger media validation and further security hardening. The password is hashed with scrypt for demonstration and compared securely. You can set a different demo password through `DEMO_PASSWORD` in your environment; if you do, the sample password text in the HTML page will no longer match. The demo password is also printed in the terminal when the server starts, which is acceptable for a local demo only.
