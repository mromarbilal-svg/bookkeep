# Bookkeep

A private bookkeeping app for Android, built with Expo, React Native and Supabase.
I built it line by line to learn JavaScript, React and TypeScript, and I use it for my own real bookkeeping.

## Screenshots

<p>
  <img src="assets/screenshots/home.png" width="200" alt="Home screen with balance, income and expenses">
  <img src="assets/screenshots/new-transaction.png" width="200" alt="New transaction form">
  <img src="assets/screenshots/transactions.png" width="200" alt="Transactions grouped by month">
  <img src="assets/screenshots/settings.png" width="200" alt="Settings screen">
</p>

<sub>Screenshots show demo data.</sub>

## Features

- Log in with a remembered session (no typing your password every time)
- Add income and expenses with amount, category, description and date (native date picker)
- Attach receipt photos, stored privately per user
- Multi-currency: SEK, USD and AED with live exchange rates
- Monthly grouping with income, expenses and balance summary
- Close periods
- Export a month as PDF
- Export all transactions as CSV (opens in Google Sheets / Excel)
- Delete transactions with confirmation

## Tech Stack

- React Native + Expo (Expo Router)
- TypeScript
- Supabase: Auth, Postgres database, Storage
- EAS Build (Android APK)
- Exchange rates: [ExchangeRate-API](https://www.exchangerate-api.com)

## Security

- Row Level Security on every table: users can only read and write their own rows
- Private storage bucket with per-user folders and short-lived signed URLs for receipts
- Public sign-ups disabled (single-user app)
- Only the Supabase publishable key is in the code. It is safe to be public because access is enforced by RLS.

## Project Structure

```
src/
  app/          # Screens (Expo Router)
  components/   # Reusable components
  hooks/        # Custom hooks (live exchange rates)
  lib/          # Supabase client, CSV export, theme
```

## Running it yourself

1. Clone the repo and run `npm install`
2. Create your own Supabase project and put its URL and publishable key in `src/lib/supabase.ts`
3. `npx expo start`

## Status

In daily use on my own phone. Next up: over-the-air updates with EAS Update.