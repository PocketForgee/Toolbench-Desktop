# Phase 4 · Calculators, converters and everyday numbers

**Goal:** 270 number tools that people trust with money, health and building materials. Correctness is the whole job here.

| Group | Tools |
|---|---|
| Utilities | 71 |
| Finance | 51 |
| Math | 30 |
| Student | 28 |
| Business | 22 |
| Health | 19 |
| Home & DIY | 18 |
| Productivity | 11 |
| Travel | 11 |
| Kitchen | 9 |

**Tools:** 270, listed in `tools/phase-04.json`. By template: calculator 130, text 88, converter 35, generator 17.
**Depends on:** phase 2 · **Size:** 8–12 sessions

## Prompt

```
Start (or continue) phase 4 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-04.md and context/LOG.md, then open context/TOOLS.md at "Phase 4". Take the next ~20 unticked tools in the batch order below. Every formula needs a cited reference and a cross-check test. Update context/LOG.md at the end of the session.
```

## Batch order

1. **Unit converters** (one engine): length, weight, temperature, speed, area, volume, bytes, pressure, energy, power, force and torque, density, data rate, fuel economy, cooking (cups ↔ grams per ingredient), oven, land area (bigha/gaj/acre/hectare, with regional variants written down), shoe/clothing/ring sizes, lakh/crore.
   - **One factor table** in `src/tools/_lib/units.ts`, with the source of each factor (NIST/BIPM).
   - Round-trip tests for every pair. Display precision is set per unit.
2. **Everyday maths:** percentage, ratio, average, time and date differences, age, scientific calculator (`mathjs`, lazy), fractions, roman numerals, number to words (en, plus Indian numbering).
3. **Finance:** EMI, loan comparison and prepayment, amortization schedule (exportable CSV), SIP / step-up SIP / lumpsum / SWP, FD/RD, PPF/EPF/NPS, XIRR, NPV and IRR, CAGR, inflation, FIRE, retirement, net worth, debt payoff (snowball/avalanche), credit card payoff, tax estimators:
   - India old vs new regime;
   - US federal;
   - UK take-home and Stamp Duty.

   **Rules for money:**
   - Decimal arithmetic (`decimal.js`), never float, for anything shown as money.
   - The rounding rule is written down per tool.
   - Tax tables are versioned by financial year inside the tool, e.g. `FY2026-27`. The tool says which year it uses.
   - Every finance tool has ≥ 3 cross-checks against a worked example from an official or bank calculator. Cite the source in a comment.
4. **Health:** BMI, TDEE, macros, body fat (Navy), ideal weight, heart rate zones, one-rep max, MET calories, water, sleep cycles, pregnancy due date, ovulation, caffeine half-life.
   - The formula name is shown on screen ("Mifflin-St Jeor").
   - Show one quiet line, never a modal: "This is an estimate, not medical advice."
5. **Student and Math:**
   - GPA/CGPA, attendance, final grade needed, citations (APA/MLA/Chicago/Harvard/IEEE: test against the style guides' own examples).
   - Equation solvers, matrix, vectors, derivatives and integrals (`mathjs` / `nerdamer`-free numeric methods with stated tolerance), statistics (t-test, chi-square, regression, distributions against known tables), geometry solvers, prime factorization, long division with steps.
6. **Home & DIY, Kitchen, Travel:** paint, tile, flooring, wallpaper, concrete, brick, gravel, stairs, fence, AC size, solar, wire gauge/voltage drop, LED resistor, battery and UPS backup, tank volume, recipe scaler, coffee ratio, dough, pan size, trip cost, EV charging, speed/distance/time, coordinates, Schengen 90/180, sunrise/sunset and moon phase (astronomy maths, tested against published tables).
7. **Business and Productivity numbers:** margins, markup, break-even, ROAS, CTR, commission, SaaS metrics, EOQ, runway, meeting cost, time zone planner, decision matrix, Eisenhower and pros/cons (text template).

## Phase-specific rules

- **The Calculator template recomputes on every input change.** There is no "Calculate" button unless the work is heavy (an amortization table with more than 600 rows goes to a Worker).
- **Invalid input is explained on the field:** "Rate must be between 0 and 50%". Never show NaN, Infinity or a blank result.
- **Locale:** numbers display in the device locale. Indian grouping (12,34,567) is used when the locale is `en-IN` or the user picks it. Input accepts both `.` and `,` decimals where the locale says so.
- **Results that can be exported** (schedules, tables) offer Copy, Save CSV and Send to (CSV Studio, when phase 7 is done).

## Gate (adds to 00-RULES §7)

- [ ] All 270 are ticked. Every formula has a cited source and a cross-check test.
- [ ] No floating-point leak: a test sweeps every money tool with 1,000 random inputs and checks that every shown amount has exactly the stated decimals.
- [ ] The user reviews 10 finance and 5 health results picked at random against their own trusted calculator.
