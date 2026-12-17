# MCT STRANGER

Random one-to-one text chat. No accounts, no database, messages are never saved.

## Run on your computer
1. Install Node.js (18 or newer) from nodejs.org
2. In this folder:  npm install   then   npm start
3. Open http://localhost:3000 in two browser windows to chat with yourself.

## Put it online
1. Upload these files to a GitHub repository (not node_modules).
2. On a Node host such as Render, create a "Web Service" from that repository.
3. Build command: npm install    Start command: npm start
4. Add environment variable TRUST_PROXY = 1 (only behind a proxy, as on Render).
5. Share the https link the host gives you.

Netlify, GitHub Pages and other static-only hosting will not work: chat needs a running server.

## Before you share it widely
- Strangers can send abuse. "Report & skip" blocks that person, and 3 reports from
  different addresses ban them for 1 hour. This is basic: no moderators, no word filter.
- The 18+ box is self-declared and does not verify age.
- People behind the same mobile network or Wi-Fi may share an address (limit: 5 connections,
  and a ban affects all of them).
- Messages are not stored by this app, but your host may log visitor IP addresses.
- Check your country's rules for running a public chat service.
