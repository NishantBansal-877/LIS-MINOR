# LIS — Lab Information Service · Backend

A Node.js + Express + SQLite backend for the Railway Lab non-patient portal.

---

## 📁 Project Structure

```
lis-backend/
├── server.js              # Express app entry point
├── db.js                  # SQLite database + schema + admin seed
├── .env                   # Environment variables
├── package.json
├── middleware/
│   └── auth.js            # JWT auth + admin guard
├── routes/
│   ├── auth.js            # Register, Login, /me, /patients
│   ├── reports.js         # CRUD for all lab reports
│   └── pdf.js             # PDF generation & download
└── public/                # Your frontend HTML/CSS files
    ├── index.html
    ├── login.html
    ├── register.html
    ├── admin-dashboard.html
    ├── user-dashboard.html
    ├── upload.html
    ├── select-tests.html
    ├── cvc.html / lft.html / kft.html / infections.html
    ├── report-detail.html
    ├── styles.css
    └── js/
        ├── api.js            # Shared fetch helper + auth utils
        ├── login.js
        ├── register.js
        ├── admin-dashboard.js
        ├── user-dashboard.js
        ├── upload.js
        ├── test-form.js      # Used by cvc/lft/kft/infections pages
        └── report-detail.js
```

---

## 🚀 Setup & Run

### Prerequisites
- Node.js v18+ (download from https://nodejs.org)

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Open in browser
# http://localhost:3000
```

The SQLite database (`lis.db`) is created automatically on first run.

---

## 🔑 Default Admin Login

| Field    | Value         |
|----------|---------------|
| Phone    | 9999999999    |
| Password | Admin@1234    |

**Change the admin password** after first login (via the DB directly for now):
```bash
node -e "
const db = require('./db');
const bcrypt = require('bcryptjs');
db.prepare(\"UPDATE users SET password=? WHERE role='admin'\").run(bcrypt.hashSync('NewPassword123', 10));
console.log('Password updated');
"
```

---

## 🔌 API Reference

### Auth
| Method | Endpoint             | Description              | Auth     |
|--------|----------------------|--------------------------|----------|
| POST   | /api/auth/register   | Register new patient     | None     |
| POST   | /api/auth/login      | Login → returns JWT      | None     |
| GET    | /api/auth/me         | Get current user info    | Required |
| GET    | /api/auth/patients   | List all patients        | Admin    |

### Reports
| Method | Endpoint             | Description              | Auth     |
|--------|----------------------|--------------------------|----------|
| GET    | /api/reports         | List reports             | Required |
| GET    | /api/reports/stats   | Dashboard stats          | Admin    |
| GET    | /api/reports/:id     | Get single report        | Required |
| POST   | /api/reports         | Create report            | Admin    |
| PUT    | /api/reports/:id     | Update report            | Admin    |
| DELETE | /api/reports/:id     | Delete report            | Admin    |

### PDF
| Method | Endpoint             | Description              | Auth     |
|--------|----------------------|--------------------------|----------|
| GET    | /api/pdf/:reportId   | Download report as PDF   | Required |

---

## 🔒 Security Features

- **Passwords** hashed with bcrypt (10 rounds)
- **JWT tokens** expire after 7 days
- **Role-based access** — patients see only their own reports
- **Rate limiting** on auth routes (20 req / 15 min)
- **SQLite foreign keys** enforced for data integrity

---

## 🌐 Deployment (Free Options)

### Option A: Railway.app (Recommended)
1. Push code to GitHub
2. Connect repo to [railway.app](https://railway.app)
3. Set `JWT_SECRET` in environment variables
4. Done — free tier available

### Option B: Render.com
1. Push code to GitHub
2. Create a new Web Service on [render.com](https://render.com)
3. Set build command: `npm install`
4. Set start command: `npm start`
5. Add `JWT_SECRET` env variable

### ⚠️ Before deploying:
- Change `JWT_SECRET` in `.env` to a long random string
- Change the default admin password
- In `server.js`, restrict CORS to your actual domain

---

## 📝 Test Types & Parameters

| Test        | Parameters                                                  |
|-------------|-------------------------------------------------------------|
| CVC         | Hemoglobin, Hematocrit, MCV, MCH, MCHC, RBC, WBC, etc.   |
| LFT         | Bilirubin, AST, ALT, ALP, Electrolytes, Lipid Profile      |
| KFT         | Urea, Creatinine, Uric Acid, Total Protein, Albumin        |
| Infections  | Malaria, HIV, HBsAg, VDRL, Dengue (Positive/Negative)      |
