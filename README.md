<div align="center">

<img src="docs/banner.svg" alt="FAULTLINE 3D — Diagnostic & Counterfactual 3D Learning Studio" width="100%" />

<br />

<p>
  <strong>Build beyond the right answer.</strong><br />
  An interactive 3D diagnostic studio where students bet their confidence, watch their flawed mental model diverge side-by-side against real physics in 3D, deliberately break the governing laws, and repair conceptual understanding.
</p>

<p>
  <a href="https://github.com/zaidycodes/faultline3d"><img src="https://img.shields.io/badge/React-19.1-61DAFB?style=flat-square&logo=react&logoColor=08080A" alt="React 19" /></a>
  <a href="https://threejs.org/"><img src="https://img.shields.io/badge/Three.js%20%2F%20R3F-0.175%20%2F%20v9-F2B84B?style=flat-square&logo=threedotjs&logoColor=08080A" alt="Three.js and React Three Fiber" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" /></a>
  <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/Gemini%203%20Flash-Live%20%2B%20Offline%20Fallback-34D399?style=flat-square" alt="Gemini 3 Flash with Local Fallback" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-F5F5F7?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="#-live-showcase">Showcase</a> ·
  <a href="#-flagship-3d-labs">3D Labs</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-quick-start">Quick Start</a> ·
  <a href="#-deployment">Deploy</a>
</p>

</div>

---

## Why FAULTLINE 3D?

Most ed-tech tells students they're wrong and flashes a textbook paragraph. **FAULTLINE 3D** surfaces the exact fracture in a student's mental model before explaining anything:

1. **Predict & Bet** — Pick a hypothesis, stake your **Confidence (0–100%)**, and explain your reasoning by text or **Voice Viva** (Web Speech API). Hovering any option previews a translucent ghost trajectory live in 3D.
2. **Dual-Ghost 3D Divergence** — Every simulation renders two trajectories simultaneously:
   - **Tungsten Gold / Cobalt Solid (`REALITY`)** — actual math, physics, or runtime behavior.
   - **Signal Vermilion Wireframe (`YOUR HYPOTHESIS`)** — what would happen if your mental model were true.
3. **Misconception Autopsy & Bluff Detector** — No instant textbook spoiler. Names the fractured prerequisite node, highlights hand-waving jargon in the student's own explanation (`Clarity % vs. Bluff %`), and assigns a Socratic challenge.
4. **BreakLab & Conceptual Repair** — Drag live sliders and trip law-breaker switches to watch the system collapse in real time, then defend a revised causal model to heal the fractured node in the **Prerequisite Constellation**.

> **100% Judge-Proof Offline Fallback:** Powered by zero-bloat native `fetch` to **Gemini 3 Flash** (`gemini-3-flash-preview` with `gemini-3.5-flash-lite` backup) when `VITE_GEMINI_API_KEY` is provided. If omitted, rate-limited, or offline, it seamlessly falls back to a deterministic local diagnostic engine with zero crashes.

---

## Live Showcase

### Flagship 3D Hero Landing
<img src="docs/screenshots/hero.png" alt="FAULTLINE 3D Hero Landing over orbiting Gradient Descent sculpture" width="100%" />

### Dual Signature Themes — Obsidian Liquid-Glass & Warm Daylight Museum
<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/gradient-obsidian.png" alt="Gradient Descent in Obsidian Liquid-Glass theme" width="100%" />
      <p align="center"><sub><strong>Obsidian Liquid-Glass</strong> — Vision Pro × Spline 3D studio lighting</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/gradient-daylight.png" alt="Gradient Descent in Warm Daylight Museum theme" width="100%" />
      <p align="center"><sub><strong>Warm Daylight Museum</strong> — 1-click alabaster ceramic mode with ContactShadows</sub></p>
    </td>
  </tr>
</table>

### Interactive 3D Labs, Prerequisite Constellation & Telemetry
<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/orbital-gravity.png" alt="Orbital Gravity Well with Knowledge Constellation drawer open" width="100%" />
      <p align="center"><sub><strong>02 Orbital Gravity</strong> — Live Constellation drawer &amp; force vectors</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/recursion-stack.png" alt="Recursion Call-Stack Tower with frosted-glass stack frames" width="100%" />
      <p align="center"><sub><strong>03 Recursion Stack</strong> — Frosted-glass chamber &amp; O(∞) overflow trap</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/dc-circuit.png" alt="DC Circuit Electron Stage with brushed battery and glass resistors" width="100%" />
      <p align="center"><sub><strong>04 DC Circuit</strong> — Voltage curtains &amp; uniform series current</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/eval-telemetry.png" alt="Evaluation and Educator Cohort Telemetry modal with Calibration Scatter" width="100%" />
      <p align="center"><sub><strong>Evaluation &amp; Cohort</strong> — Calibration scatter, repair log &amp; N=128 fault-map</sub></p>
    </td>
  </tr>
</table>

---

## Flagship 3D Labs

| Lab | Concept & Trap | Interactive BreakLab Controls | Direct 3D Interaction |
| --- | --- | --- | --- |
| **`01` Gradient Descent** | High learning rate `η = 1.15` vs. overshoot divergence | `Learning Rate η`, `Momentum β`, `Non-Convex Trap` | Click anywhere on the loss basin to drop the orb |
| **`02` Orbital Gravity** | Continuous free-fall vs. "zero gravity in space" | `Gravity Law 1/rⁿ`, `Tangential Velocity`, `Cut Gravity to Zero` | Click the satellite to inspect velocity, `Fg`, and energy |
| **`03` Recursion Stack** | Missing base case & `O(∞)` call-stack overflow | `Delete Base Case`, `Recursion Depth N`, `Memoization Cache` | Hover any stack frame to inspect `n` and memory address |
| **`04` DC Circuit** | Series current conservation vs. "used up by R1" | `Resistor R1`, `Battery Voltage V`, `Open Circuit Switch` | Click Battery, `R1`, or `R2` to probe `ΔV`, `I`, and `W` |
| **`+` Custom AI Lab** | Paste any confusing STEM/CS paradox or problem | Topic-specific sliders & bounded valid metric ranges | 4 archetypes: bars, spacetime waves, nodes, basin |

---

## Key Features

- **60+ FPS Zero-Rerender Simulation Stage:** All physics, instanced trails, shockwaves, and particle bursts run inside `useFrame` via mutable refs and a lightweight pub/sub `telemetryBus` — zero React `setState` per frame.
- **Procedural Studio Reflections:** `<Environment>` uses 3 procedural `<Lightformer>` softbox strips with zero external HDR network fetches, paired with `meshPhysicalMaterial` clearcoat, satin ceramic, anodized PCB, and frosted-glass shaders.
- **GPU-Native 3D Labels (`LabelSprite`):** Pure `THREE.Sprite` canvas pill badges eliminate DOM portal z-index bleed over modals and React 19 unmount glitches.
- **1-Click Judge `AUTO-DEMO`:** Runs a guided 12-second sequence on Gradient Descent — misconception bet → dual-ghost explosion → fractured Constellation node → Bluff Detector highlight → stable recovery at `η = 0.18`.
- **Voice Viva & Micro-SFX:** Browser `SpeechRecognition` voice explanations paired with mutable synthesized Web Audio feedback.
- **Evaluation & Educator Cohort Modal:** Tracks Dunning-Kruger calibration gaps (`Stated Confidence` vs. `Verified Accuracy`), logs Pre → Post repair deltas, exports session reports as `.json` / printable view, and previews a simulated `N = 128` cohort fault-map with next-lecture priorities.
- **Math Formatting Safety:** `formatMathFormula` converts LaTeX tokens (`\eta`, `\nabla`, `\times`, `\infty`, `^{}`, `_{}`) into crisp Unicode so raw LaTeX never leaks into the UI.

---

## Architecture

```mermaid
flowchart LR
    subgraph UI["Liquid-Glass Studio UI (React 19 + Tailwind v4)"]
        HERO["HeroOverlay\n(Live Orbiting 3D Preview)"]
        TOP["TopBar\nLabs · Stepper · Theme · Auto-Demo"]
        KG["PrerequisiteGraph\nInteractive Constellation"]
        CON["DiagnosticConsole\nBet · Voice Viva · Autopsy · Repair"]
        DOCK["BreakLabBar\nSliders · Law-Breakers · f(x)"]
        EVAL["EvaluationModal\nScatter · Repair Log · Cohort N=128"]
    end

    subgraph STATE["State & High-Frequency Bus"]
        STORE["useFaultlineStore\n(Zustand v5)"]
        BUS["telemetryBus\n(60 FPS Pub/Sub + Shockwaves)"]
    end

    subgraph STAGE["Persistent WebGL Stage (Three.js + R3F)"]
        CANVAS["StageCanvas\nLightformer Env · CameraRig"]
        LABS["01 Gradient · 02 Orbit\n03 Stack · 04 Circuit · Custom"]
        FX["ShockwavePulse · LabelSprite"]
    end

    subgraph AI["Diagnostic & Counterfactual Engine"]
        GEMINI["Gemini 3 Flash REST API\n(Structured JSON Schema)"]
        LOCAL["Deterministic Local Engine\n(Keyword · Bluff · Fallback)"]
    end

    HERO --> STORE
    TOP --> STORE
    CON --> STORE
    DOCK --> STORE
    KG --> STORE
    EVAL --> STORE

    STORE -->|"params, ghostMode, theme"| CANVAS
    CANVAS --> LABS
    LABS --> FX
    LABS -->|"60 FPS metrics"| BUS
    BUS -->|"HUD & rings"| CANVAS

    CON -->|"lockPrediction / submitRepair"| GEMINI
    GEMINI -->|"HTTP 429 / offline / no key"| LOCAL
    GEMINI --> STORE
    LOCAL --> STORE
```

### Project Structure

```text
faultline-3d/
├── docs/
│   ├── banner.svg                 # Custom obsidian & topographic SVG banner
│   └── screenshots/               # Live 1440×900 showcase captures
├── public/
│   └── favicon.svg                # Geometric seismic FaultlineMark icon
├── src/
│   ├── ai/
│   │   └── diagnosticEngine.ts    # Gemini 3 Flash REST client + Local Engine fallback
│   ├── audio/
│   │   └── soundFx.ts             # Synthesized Web Audio micro-SFX
│   ├── components/
│   │   ├── analytics/             # EvaluationModal (Scatter, Log, Cohort N=128)
│   │   ├── console/               # DiagnosticConsole (Predict, Autopsy, BreakLab, Repair)
│   │   ├── graph/                 # PrerequisiteGraph (Interactive Constellation)
│   │   ├── hero/                  # HeroOverlay (Interactive 3D Landing)
│   │   ├── icons/                 # Bespoke minimal geometric SVG marks
│   │   ├── layout/                # TopBar (Labs, Stepper, Theme, Auto-Demo, Status)
│   │   ├── modals/                # CustomLabModal ("Paste Any Confusion")
│   │   └── viewport/              # StageCanvas, 4 Flagship Labs, CustomConceptLab, BreakLabBar
│   ├── data/
│   │   └── labs.ts                # Curated lab configs, prerequisite graphs & cohort data
│   ├── store/
│   │   ├── telemetryBus.ts        # Zero-rerender 60 FPS telemetry & shockwave bus
│   │   └── useFaultlineStore.ts   # Zustand app, theme, demo & calibration store
│   ├── types/
│   │   └── faultline.ts           # Strict TypeScript domain models
│   ├── utils/
│   │   └── formatMath.ts          # LaTeX-to-Unicode sanitizer
│   ├── App.tsx
│   ├── index.css                  # Dual-theme liquid-glass tokens & sliders
│   └── main.tsx
├── .env.example
├── vercel.json                    # SPA rewrites & immutable asset caching headers
├── vite.config.ts                 # Port 5176 + manual Three.js / R3F chunk splitting
└── LICENSE                        # MIT
```

---

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/zaidycodes/faultline3d.git
cd faultline3d
npm install
```

### 2. Optional: Enable Live Gemini 3 Flash

Copy `.env.example` to `.env` and add your Gemini API key. **Never commit `.env`**.

```bash
cp .env.example .env
```

```env
VITE_GEMINI_API_KEY=your_gemini_api_key_here
```

> Skip this step entirely to run in **Local Engine** mode — all 4 labs, `AUTO-DEMO`, Bluff Detection, Repair Grading, Evaluation & Cohort analytics, and Custom AI Lab generation still work offline.

### 3. Run Locally

```bash
npm run dev
```

Open **[http://localhost:5176](http://localhost:5176)**.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server on port `5176` |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run build` | Type-check and build optimized production bundle to `dist/` |
| `npm run preview` | Preview the production build locally on port `5176` |

---

## Deployment

Includes a pre-configured [`vercel.json`](vercel.json) with SPA rewrites, immutable `/assets/*` caching, and security headers.

1. Import `zaidycodes/faultline3d` into **Vercel**.
2. Framework preset is auto-detected as **Vite** (`npm run build` → `dist/`).
3. *(Optional)* Add `VITE_GEMINI_API_KEY` under **Project Settings → Environment Variables**.
4. Deploy.

> **Security Note:** Because Vite exposes `VITE_*` variables to client bundles, use a key restricted by HTTP referrer / free-tier quota for public demos, or omit it to default visitors to the deterministic Local Engine.

---

## License

Released under the [MIT License](LICENSE) — © 2026 **Md Zaid Ahmed** ([@zaidycodes](https://github.com/zaidycodes)).
