# Unique-ID Letter Management Portal

React + Spring Boot + MySQL application for registering letters under administrator-defined unique IDs. Admins can upload PDFs or generate PDFs from a template; recipients can look up a letter by ID and view/download it.

## Requirements
- Java 17+
- Maven 3.9+
- Node.js 20+
- Docker + Docker Compose (recommended)

## Quick start
1. Copy `.env.example` to `.env` and change `JWT_SECRET` and `ADMIN_PASSWORD`.
2. Start MySQL: `docker compose up -d mysql`
3. Start backend:
   ```bash
   cd backend
   mvn spring-boot:run
   ```
4. Start frontend in another terminal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Open http://localhost:5173. Admin sign-in is at `/admin`.
6. Default admin username/password are configured by `ADMIN_USERNAME` and `ADMIN_PASSWORD` environment variables. Change them before deployment.

## Configuration
The backend reads:
- `DB_URL` (default `jdbc:mysql://localhost:3306/letter_portal`)
- `DB_USERNAME` (default `letters`)
- `DB_PASSWORD` (default `letters_dev_password`)
- `JWT_SECRET` (must be a long random secret in production)
- `ADMIN_USERNAME` / `ADMIN_PASSWORD` (used only to create the first database admin account)
- `CORS_ORIGIN` (default `http://localhost:5173`; `https://eco-docx.vercel.app` is also allowed)
- `UPLOAD_DIR` (default `./private-uploads`)

Set the same variables in your deployment environment. Do not commit real secrets. Admin credentials are stored in the database as a BCrypt password hash; after the first startup, change them from the signed-in admin dashboard. Later environment-variable changes do not overwrite the saved account. The Docker Compose MySQL volume preserves local records across restarts; production deployments should use a persistent MySQL database.

## Main API
- `POST /api/auth/login` — admin login; returns a JWT.
- `POST /api/auth/credentials` — update the signed-in admin username and password; requires `Authorization: Bearer <token>` and the current password.
- `POST /api/admin/letters/upload` — multipart PDF upload; requires `Authorization: Bearer <token>`.
- `POST /api/admin/letters/generate` — generate a letter PDF from submitted fields; requires admin token.
- `GET /api/admin/letters` — list letters; requires admin token.
- `DELETE /api/admin/letters/{id}` — delete registry entry and its stored PDF; requires admin token.
- `GET /api/public/letters/{letterId}` — public metadata lookup.
- `GET /api/public/letters/{letterId}/pdf` — stream the PDF for viewing/downloading.

## Security notes before public deployment
- This project supports one database-backed administrator. For multiple administrators, add managed users, rate limiting, audit logs, and password reset.
- Use HTTPS and a strong random `JWT_SECRET`.
- Keep `UPLOAD_DIR` outside the public web root and restrict filesystem permissions.
- Public IDs act as lookup keys. If letters contain sensitive information, use an additional recipient verification step (e.g. OTP) instead of relying on an ID alone.
- Configure backups and retention/deletion policies.
