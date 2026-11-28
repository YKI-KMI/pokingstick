# pokingstick

**A Texas Hold'em probability lab you can actually play.** Sit at a felt table with 1–8 AI opponents, play real no-limit hands, and watch live equity, outs, pot odds and EV update as the hand unfolds. Everything runs 100% in your browser: no backend, no accounts, no API keys.

![pokingstick table](screenshot.png)

## Features

### Playable table
- Oval felt table with 2–9 seats, dealer button, blinds, chips in front of each seat and a central pot
- A fresh shuffled deck every hand, so every game is different
- Full no-limit betting: fold / check / call / bet / raise, with a slider and ½-pot, ¾-pot, pot and all-in shortcuts
- All-ins, side pots, uncalled-bet returns and showdown reveals
- Fast-forward button to resolve the rest of a hand once you've folded or are all-in
- Session tracking with buy-back when you bust

### Opponent discipline dial
Opponents decide using the same equity engine as the analysis tab. The **discipline slider (0–100%)** controls how closely they follow pot odds:
- **0%** – loose and reckless
- **100%** – tight, noise-free and ruthless

### Analysis tab
The game keeps running while you switch tabs.
- Live hero **Win / Tie / Loss %**
- **Required equity** vs. actual equity, with chip **EV** and a call/fold verdict
- **Outs** categorized by the hand they complete
- **Final hand-strength distribution** (hero vs. average opponent) as a Recharts chart
- Session totals

### Poker math engine
- Dependency-free 7-card evaluator, High Card through Royal Flush, with correct kickers (wheel straights, two-trip full houses, quad kickers, flush kickers)
- **Hybrid equity calculator:**
  - Pre-flop / flop: Monte Carlo (default 15,000 iterations, configurable, seedable)
  - Turn / river: exact exhaustive enumeration
  - Exact when all villain hole cards are known
- Split pots handled properly (hero gets 1/k of a k-way tie)
- Runs in a dedicated **Web Worker**, so simulation never blocks the UI

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Charts | Recharts |
| Animation | Framer Motion |
| Icons | Lucide React |
| Deployment | Vercel (static, zero config) |

## Getting started

```bash
git clone https://github.com/YKI-KMI/pokingstick
cd pokingstick
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build (static output) |
| `npm run start` | Serve the production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |

## Project structure

```
src/
├── app/
│   ├── page.tsx              # Session shell, tabs, AI turn loop, controls
│   └── globals.css
├── components/
│   ├── PokerTable.tsx        # Felt table, seats, board, pot, dealer button
│   ├── ActionBar.tsx         # Hero betting controls
│   ├── AnalysisPanel.tsx     # Live stats tab (equity, EV, outs, distribution)
│   └── PlayingCard.tsx       # Vector cards, card backs, 4-color deck
├── lib/
│   ├── pokerEngine.ts        # Hand evaluator + equity / outs / pot odds
│   ├── gameEngine.ts         # Immutable no-limit Hold'em game engine + opponent policy
│   └── pokerClient.ts        # Promise-based client for the Web Worker
└── workers/
    └── poker.worker.ts       # Runs the equity engine off the main thread
```

## How the math works

- **Equity** is the share of the pot Hero wins on average: wins plus a proportional share of ties.
- **Monte Carlo** (pre-flop, flop): the unseen cards are dealt out randomly many thousands of times and the results are averaged. More iterations means less noise.
- **Exact enumeration** (turn, river): few enough cards remain that every possible runout can be checked, so the answer has no sampling error.
- **Outs** are unseen cards that improve Hero's hand, tagged by the hand they complete (flush, straight, trips, and so on).
- **Pot odds:** required equity = `bet to call / (pot + bet to call)`. If Hero's equity is above that, calling is **+EV**.
- **EV** = `equity × (pot + call) − call`, in chips.

Reference checks the engine matches: AA vs KK ≈ 81.8%, AA vs a random hand ≈ 85.2%, AKs vs a random hand ≈ 67.0%, 72o vs a random hand ≈ 34.8%.

## Deploying to Vercel

pokingstick is fully client-side, so no environment variables or server config are needed.

1. Push the repo to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Keep the detected **Next.js** framework preset and the default build settings.
4. Click **Deploy**.

Or with the CLI:

```bash
npm i -g vercel
vercel
```

## Roadmap

- [ ] Street-by-street equity timeline
- [ ] Interactive outs and remaining-deck matrix (4×13 grid)
- [ ] Pot odds vs. equity decision meter
- [ ] 13×13 pre-flop starting-hand heatmap
- [ ] "How the Math Works" in-app modal
- [ ] Responsive and animation polish pass

## Disclaimer

pokingstick is an educational tool for exploring poker probability. It uses play chips only and involves no real money or gambling.

## License

MIT
