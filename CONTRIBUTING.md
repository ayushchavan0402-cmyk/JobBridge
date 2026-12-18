# Contributing to JobBridge

Thank you for your interest in contributing to JobBridge!

## Getting Started

1. Fork the repository and create a feature branch from `main`.
2. Copy `.env.example` to `.env` and install dependencies with `npm install`.
3. Run the seed script (`npm run seed`) to load demo data locally.
4. Make your changes with clear, readable code and comments where logic isn't obvious.

## Code & Security Guidelines

- Keep all database queries parameterised using `better-sqlite3` prepared statements.
- Escape all user-provided values in EJS templates with `<%= %>`.
- Enforce authentication, role checks, ownership checks, and CSRF protection on state-changing routes.
- Add or update Jest + Supertest tests in `tests/` for any new routes or bug fixes.

## Running Tests

```bash
npm test
```

Ensure all tests pass before opening a pull request.
