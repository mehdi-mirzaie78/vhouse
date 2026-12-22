# Vhouse deployment check

A fictional end-to-end deployment test. A single Node.js process serves a website and a real API, with no external dependencies, secrets, or database.

- Start: `npm start` (binds `0.0.0.0` and respects `PORT`)
- Health: `/api/health`
- Backend action: `POST /api/check` increments an in-memory counter
- Test: `npm test`

This directory was empty and had no Git repository at the start of the test.
