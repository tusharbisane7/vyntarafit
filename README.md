# Vyntarafit — Phase 1

Multi-tenant gym management SaaS starter.

## Stack
- API: Node.js, Express, Mongoose
- Authentication: bcryptjs + JWT
- Frontend: React + Vite
- Database: MongoDB Atlas

## Prerequisites
- Node.js 20+
- MongoDB Atlas database
- npm

## 1. Configure the API

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Set `MONGODB_URI` and a long random `JWT_SECRET` in `server/.env`.
API defaults to `http://localhost:4000`.

## 2. Configure the dashboard

In another terminal:

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Open the Vite URL shown in the terminal.

## 3. First use
1. Register a gym owner using the dashboard.
2. Sign in.
3. Create a membership plan and set its real price.
4. Add members and assign a plan.

The API stores prices as integer paise to avoid floating-point currency errors.
For example, ₹999 is `99900` paise.

## API endpoints

All endpoints are prefixed with `/api`.

### Public
- `GET /health`
- `POST /auth/register`
- `POST /auth/login`

### Authenticated
- `GET /auth/me`
- `GET /plans`
- `POST /plans`
- `GET /members`
- `POST /members`

The authenticated gym identity is derived from the JWT, never accepted from the browser as a `gymId`.

## Multi-tenant safety
- Every gym-owned record has a `gymId`.
- Every read/write query is scoped to the authenticated user's `gymId`.
- Member phone numbers are unique within a gym, not globally.
- Do not expose MongoDB credentials or JWT secrets in the React app.
- Use HTTPS in production.
- Add rate limiting, email/phone verification, audit logs, backups and production monitoring before launch.

## Notes
This is a development starter, not a production-certified SaaS. Registration is open for local development. Before public deployment, add invitation/approval controls, account verification, rate limits, stronger operational monitoring and a formal privacy/security review.
