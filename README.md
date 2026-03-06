# Flora Server

Backend service for Flora Suite, providing cloud capabilities for Flora Web/Desktop applications.

> **WARNING:** This codebase is unstable and may undergo major changes. Do not use it in production.

## Tech Stack

- **Runtime**: [Bun](https://bun.sh/)
- **Framework**: [Hono](https://hono.dev/)
- **Database**: PostgreSQL + [Drizzle ORM](https://orm.drizzle.team/)
- **Validation**: [Zod](https://zod.dev/)
- **Authentication**: JWT (Access + Refresh Token)

## Quick Start

### Prerequisites

- [Bun](https://bun.sh/) >= 1.1
- [Docker](https://www.docker.com/) (for database)

### Installation

```bash
# Install dependencies
bun install

# Copy environment variables
cp .env.example .env
# Edit .env with your configuration
```

### Development

```bash
# Start database services (PostgreSQL + Redis)
bun run docker:dev:db

# Push database schema
bun run db:push

# Start development server (with hot-reload)
bun run dev
```

Server will be available at http://localhost:3000

### Full Docker Development

```bash
# Start all services (app + database + redis + minio)
bun run docker:dev

# View logs
bun run docker:dev:logs

# Stop all services
bun run docker:dev:down
```

## API Endpoints

### Health Check

```
GET /api/health
```

### Authentication

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/api/auth/register` | Register new user | No |
| POST | `/api/auth/login` | User login | No |
| POST | `/api/auth/refresh` | Refresh access token | No |
| POST | `/api/auth/logout` | Logout (invalidate token) | No |
| GET | `/api/auth/me` | Get current user | Yes |

## Project Structure

```
flora-server/
├── src/
│   ├── index.ts          # Entry point
│   ├── app.ts            # Hono app configuration
│   ├── config/           # Environment configuration
│   ├── db/               # Database (Drizzle ORM)
│   │   └── schema/       # Table definitions
│   ├── middleware/       # Middlewares (auth, cors, error, logger)
│   ├── repositories/     # Data access layer
│   ├── routes/           # API routes
│   ├── services/         # Business logic
│   ├── types/            # TypeScript types
│   └── utils/            # Utility functions
├── docker/               # Docker configurations
├── drizzle.config.ts     # Drizzle configuration
└── package.json
```

## Scripts

```bash
# Development
bun run dev              # Start dev server (hot-reload)
bun run start            # Start production server
bun run build            # Build for production

# Database
bun run db:generate      # Generate migrations
bun run db:migrate       # Run migrations
bun run db:push          # Push schema (dev only)
bun run db:studio        # Open Drizzle Studio

# Code Quality
bun run typecheck        # TypeScript check
bun run lint             # ESLint check
bun run lint:fix         # ESLint fix

# Docker
bun run docker:dev       # Start dev environment
bun run docker:dev:db    # Start database only
bun run docker:dev:down  # Stop dev environment
bun run docker:build     # Build production image
bun run docker:prod      # Start production environment
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3000` | Server port |
| `NODE_ENV` | No | `development` | Environment |
| `DATABASE_URL` | Yes | - | PostgreSQL connection URL |
| `JWT_SECRET` | Yes | - | JWT signing secret (min 32 chars) |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token expiry |
| `JWT_REFRESH_EXPIRES_IN` | No | `7d` | Refresh token expiry |
| `CORS_ORIGINS` | No | `http://localhost:8080` | Allowed origins (comma-separated) |
| `LOG_LEVEL` | No | `info` | Log level (debug/info/warn/error) |

## Docker Services

### Development (`docker/docker-compose.yml`)

| Service | Port | Description |
|---------|------|-------------|
| `app` | 3000 | Flora Server (hot-reload) |
| `postgres` | 5432 | PostgreSQL database |
| `redis` | 6379 | Redis cache |
| `minio` | 9000/9001 | S3-compatible storage |
| `drizzle-studio` | 4983 | Database GUI (optional) |

### Production (`docker/docker-compose.prod.yml`)

Optimized for production with resource limits and security configurations.

## License

MIT
