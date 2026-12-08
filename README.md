# DevOps

This repository contains coursework for the DevOps module. The main project, `music-unit-test-demo`, is a small Node.js web application where a user can log in, upload MP3 files and play them in the browser. The application is intentionally simple so that the focus stays on DevOps practices: testing, continuous integration, documentation, logging and code quality.

## Team

| Name | Email |
| --- | --- |
| Yurong Guo | [L00180993@atu.ie](mailto:L00180993@atu.ie) |

## Contact

Please get in touch by email or Microsoft Teams. Responses may take 24 hours or longer.

## Definition of Done (DoD)

A change is considered done only when its code has been reviewed by two or more members of the team before it is merged.

## Branching Strategy

Every new feature is developed on its own development branch instead of directly on `main`. This keeps unfinished work away from the stable code and means each feature can be reviewed and tested on its own before it is merged.

## Getting Started

The project requires Node.js 20 or newer. From the `music-unit-test-demo` folder, run `npm install` once, then `npm run dev` to start the server at http://localhost:3000 (demo login: `demo` / `DemoPass123!`). Use `npm test` to run the tests and `npm run docs` to build and open the documentation.

## Code Comments

Every function has a short comment above it that explains what it does, and important lines, especially security checks, have a comment that explains why they are there. JSDoc-style comments (`/** ... */` with `@param` and `@returns`) are used so the same comments can be turned into documentation automatically. This approach was chosen because the code is reviewed by other team members, and clear comments make it quicker to understand and review.

## Logging

The server uses `console.log` to record normal events such as each request and its status code, logins, logouts and uploads, and `console.error` for unexpected server errors. Passwords, password hashes and session tokens are never logged. Extra debug messages in `logic.js` only appear when the `DEBUG` environment variable is set, so test output stays clean. This makes it easy to follow what the application is doing and to find problems without exposing sensitive data.

## Documentation

Documentation is generated with [documentation.js](https://documentation.js.org/), which reads the JSDoc comments in the code and builds an HTML website in the `docs/` folder. The `documentation.yml` file adds the project README to the front of the generated site. The `docs/` folder is not committed because it can be rebuilt at any time with `npm run docs`. Generating documentation from the code means it stays up to date whenever the code changes.

## Testing

Tests are written with Node.js's built-in test runner (`node --test`), so no extra testing library is needed. `tests/logic.test.js` contains unit tests for the functions in `logic.js`, such as password checking, filename cleaning and MP3 validation. `tests/server.test.js` is an integration test that starts a temporary server and checks the full login, upload and playback flow. Security cases such as wrong passwords, directory traversal in filenames, fake or oversized MP3s and access without logging in are tested on purpose, because these are the most important things the application must get right.

## Continuous Integration

A GitHub Actions workflow (`.github/workflows/Tests.yml`) runs the full test suite with Node.js 22 on every push and pull request. Its result is shown on each pull request, so broken code can be spotted before it is merged. This supports the Definition of Done by giving reviewers an automatic check alongside their manual review.

## Code Quality

The code is checked with SonarQube for IDE in Visual Studio Code. Its findings were fixed by splitting the large request handler into small, single-purpose route functions to reduce cognitive complexity, using `replaceAll()` instead of a global regular expression, and using an `<output>` element for status messages to improve accessibility. Keeping functions small and focused makes the code easier to read, test and change.

## Security

This is an educational demo and is not intended for public deployment. Passwords are stored as salted scrypt hashes, sessions use `HttpOnly` cookies, uploaded filenames are cleaned to block directory traversal, and files are checked to make sure they look like real MP3s. See `music-unit-test-demo/README.md` for more details and known limitations.
