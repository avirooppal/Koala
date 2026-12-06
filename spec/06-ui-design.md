# 06 — Neo-Brutalist UI Design Spec

## 1. Palette (CSS Variables)
- **Base**: `--bg-base: #FAF8F2` (off-white/cream), `--bg-surface: #FFFFFF`
- **Ink**: `--ink: #111111` (borders, text, hard shadows)
- **Accents (semantic)**:
  - `--accent-primary: #FDE047` (active step, primary CTA, match highlight)
  - `--status-verified: #4ADE80` (email verified / high match)
  - `--status-likely: #FDE047` (email likely / medium match)
  - `--status-guessed: #FB923C` (email guessed / warning)
  - `--status-unknown: #E5E7EB` (email unknown / neutral)

## 2. Typography
- **Display**: `Space Grotesk` (headings, steppers, scores)
- **Body / Mono**: `Space Mono` / system-mono (tables, emails, provenance, badges)
- **Scale**: `text-xs` (12px), `text-sm` (14px), `text-base` (16px), `text-xl` (20px), `text-2xl` (24px)

## 3. Borders, Shadows & Press Effect
- **Border**: `2px solid #111111` (cards, buttons, inputs, tables)
- **Radius**: `0px` (sharp neo-brutalist corners)
- **Shadow**: `4px 4px 0px #111111` (cards), `3px 3px 0px #111111` (buttons/badges) — zero blur.
- **Press effect**: `:hover` shifts `(-1px, -1px)` with `4px 4px 0 #111111`; `:active` shifts `(+2px, +2px)` with `1px 1px 0 #111111`.

## 4. Shared Primitives (build once, reuse everywhere)
`Button`, `Card`, `Badge/Sticker`, `Input/Textarea`, `Tabs`, `Stepper`, `Table row`, `Toast` — built on Radix/shadcn semantics restyled with `web/design-tokens.css`.

## 5. Five Hard Rules
1. No gradients.
2. No blur shadows.
3. No glassmorphism.
4. No emoji as icons (use `lucide-react`).
5. Keep contrast readable (dark ink `#111111` on light/saturated fills).
