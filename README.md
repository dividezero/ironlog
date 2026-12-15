# Ironlog

A free, offline 5x5 strength workout tracker for Android (iOS later), built with React Native and Expo.

Design doc: https://claude.ai/artifact/QGK5v6nu777fSJJt2brCwb

## What's here

- `src/domain/program.ts`: the five lifts and the A/B workout rotation
- `src/domain/progression.ts`: weight increases, misses and deloads; the set-chip tap cycle
- `src/domain/units.ts`: kg/lb conversion (weights are stored as grams) and plates per side
- `src/domain/accessories.ts`: optional extra exercises (lat pulldowns, curls...) logged after the main lifts; they never affect progression
- `src/db/`: SQLite schema and migrations (`expo-sqlite`, WAL mode)

## Run it

```bash
npm install
npm start          # then press "a" for an Android emulator, or scan the QR code with Expo Go
npm test           # unit tests
npm run typecheck
```
