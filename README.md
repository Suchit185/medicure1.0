# Medicure – Hospital Appointment & Queue System

Node.js + Express + MongoDB (Mongoose). The frontend is plain HTML/CSS/JS served from `public/`.

## Run it
1. Install Node.js (v18+) and MongoDB (local) or create a free MongoDB Atlas database.
2. In this folder:
   ```
   npm install
   cp .env.example .env      # on Windows: copy .env.example .env  (then edit MONGO_URI / JWT_SECRET)
   npm run seed              # creates demo admin, hospital and doctors
   npm start
   ```
3. Open http://localhost:3000

Demo logins: Admin `admin@medicure.test` / `admin123`; Hospital `citycare@medicure.test` / `hosp123`. Patients register on the site.

## Roles
- **Patient**: register (gets ID like P01), book appointment (gets token like T01), see people ahead, cancel.
- **Hospital**: manage today's queue (call next, complete, no-show), see appointments, search patients, manage doctors. Patient details are hidden until "Show details".
- **Admin**: approve or block hospitals, view or remove users, see totals.
- **Public queue board**: shows only token numbers and patient IDs.

## Project structure
```
server.js     Express app, JWT auth, role-based API routes
models.js     Mongoose schemas: User, Hospital, Doctor, Patient, Appointment, Counter
seed.js       demo data
public/       index.html (styles) + app.js (views and API calls)
```

## API summary
| Method | Route | Who |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | everyone |
| GET | /api/public?date=YYYY-MM-DD | everyone (tokens and IDs only) |
| GET | /api/bootstrap | signed in (data scoped by role) |
| POST | /api/appointments | patient |
| POST | /api/appointments/:id/cancel | patient, hospital |
| POST | /api/appointments/:id/status | hospital |
| POST | /api/queue/call-next | hospital |
| POST, DELETE | /api/doctors, /api/doctors/:id | hospital |
| POST | /api/hospitals/:id/status | admin |
| DELETE | /api/users/:id | admin |

## Security notes (good for your viva)
- Passwords are hashed with bcrypt; sessions use signed JWTs (12 h).
- Every route checks the user's role on the server, and each role only receives the data it needs.
- Tokens are numbered atomically per hospital per day using a counter collection.
