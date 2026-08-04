# Gatekeep — Attendance Check-In/Check-Out System

A web-based attendance system with role-based access for **students**, **advisers**, and **admins** — built on Firebase (Authentication + Firestore) and vanilla JavaScript.

🔗 **Live app:** https://check-in-and-check-out-c675f.web.app

## Features

- **Students** — check in / check out with a selected location, view their own status for the day
- **Advisers** — view attendance logs for only their assigned students
- **Admins** — view all logs, search, filter by date, export CSV, edit or delete records, manage locations, and manage user accounts (roles, adviser assignment, enable/disable)
- **Self-registration** — anyone can create an account and verify their email; new accounts stay inactive until an admin approves them
- **Password reset** via email

## Tech stack

- Vanilla HTML/CSS/JavaScript (no framework, no build step)
- Firebase Authentication (email/password)
- Firebase Firestore (attendance records, user profiles, locations)
- Firebase Hosting

## Project structure
index.html Login, registration, gate, and dashboard views
css/styles.css All styling
js/firebase-config.js Firebase project config (not committed — see below)
js/auth.js Login, registration, password reset, role checks
js/attendance.js Check-in / check-out logic
js/logs.js Log queries, search, CSV export, bulk delete
js/users.js Admin account management
js/locations.js Manage check-in locations
create-user.js Admin CLI script for provisioning accounts
firestore.rules Firestore security rules                                                                                                                                                                                ## Setup

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com), enabling **Authentication (Email/Password)** and **Firestore**.
2. Copy your Firebase web config into `js/firebase-config.js`.
3. Publish `firestore.rules` to Firestore Database → Rules in the console.
4. Provision your first accounts (see below).
5. Deploy: `firebase deploy --only hosting`

## Creating accounts from the command line

```bash
npm install firebase-admin
node create-user.js --id admin01 --name "Admin" --password "yourpassword" --role admin
```

You'll need a `service-account.json` key from Firebase Console → Project Settings → Service Accounts — **never commit this file**, it grants full admin access to the project.

## Security note 

`service-account.json` and `node_modules/` are excluded via `.gitignore` and must never be committed to this repository.
