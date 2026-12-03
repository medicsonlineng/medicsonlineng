# MedicsOnline (Next.js)

Full-stack hospital, doctor, and patient appointment & investigation booking platform built with **Next.js 15**, **TypeScript**, **MongoDB (Mongoose)**, **Cloudflare R2**, and **Pusher**.

## Tech Stack

- **Framework**: Next.js 15 (App Router) + React 19 + TypeScript
- **Database**: MongoDB via Mongoose
- **Storage**: Cloudflare R2 (`@aws-sdk/client-s3`)
- **Realtime & Push**: Pusher Channels + Pusher Beams
- **Authentication**: `jose` JWT + `bcryptjs` + TOTP 2FA (`otpauth`)

## Environment Setup

Copy `.env.example` to `.env.local` and fill in your credentials before running locally or deploying to Vercel:

```bash
cp .env.example .env.local
```

## Scripts

```bash
npm install
npm run dev        # Start local development server
npm run build      # Production build
npm run start      # Start production server
npm run typecheck  # Run TypeScript type check
npm run seed:demo  # Seed demo database records
```
