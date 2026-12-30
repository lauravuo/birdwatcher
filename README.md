# Birdwatcher

A mobile-first web application for birdwatchers to track and share their sightings within groups.

## Features

- **Authentication**: Sign in with Google.
- **Group Management**: Create or join birdwatching groups.
- **Recognitions**: Log bird sightings with month validation.
- **Statistics**: View monthly and yearly stats for yourself and your group.
- **Annual Wrapped**: Open the seasonal entry on the home page (current-year snapshot first, previous year as fallback), or visit `/wrapped/:year` (add `?group=<groupId>` to choose a group). You must be signed in, belong to the group, and have a generated snapshot for that year.
- **Mobile-First Design**: Optimized for use in the field.

## Tech Stack

- **Framework**: React + Vite + TypeScript
- **Styling**: Vanilla CSS (Nature-inspired theme)
- **Backend**: Firebase (Auth, Firestore, Hosting)
- **Tooling**:
  - Linting/Formatting: Biome
  - Unit Testing: Vitest
  - E2E Testing: Playwright
  - CI/CD: GitHub Actions

## Getting Started

1.  Clone the repository.
2.  Install dependencies: `npm install`
3.  Set up environment variables in `.env` (see `.env.example`).
4.  Read the **[Testing Guide](docs/TESTING.md)** for detailed local development and testing instructions.
5.  Start dev server: `npm run dev`
