import { describe, expect, it } from "vitest";
import { betaI, chi2Cdf, gammaP, lgamma, normCdf, normInv, tCdf, tInv } from "../src/tools/_lib/stats";

// Reference values from standard tables (and R: pnorm, qnorm, pt, qt, pchisq, pbeta).
describe("distribution functions", () => {
  it("log-gamma", () => {
    expect(lgamma(10)).toBeCloseTo(Math.log(362880), 10);
    expect(lgamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 12);
  });
  it("normal", () => {
    expect(normCdf(1.96)).toBeCloseTo(0.9750021048517795, 12);
    expect(normCdf(-1)).toBeCloseTo(0.15865525393145707, 12);
    expect(normInv(0.975)).toBeCloseTo(1.959963984540054, 10);
    expect(normInv(0.001)).toBeCloseTo(-3.090232306167813, 9);
  });
  it("Student's t", () => {
    expect(tCdf(2, 5)).toBeCloseTo(0.9490302605850709, 10);
    expect(tInv(0.975, 10)).toBeCloseTo(2.228138851986274, 9);
    expect(tInv(0.995, 1)).toBeCloseTo(63.65674116287399, 6);
  });
  it("chi-square and the incomplete functions", () => {
    expect(1 - chi2Cdf(3.841458820694124, 1)).toBeCloseTo(0.05, 10);
    expect(chi2Cdf(11.0705, 5)).toBeCloseTo(0.95, 5);
    expect(gammaP(3, 2)).toBeCloseTo(0.3233235838169366, 12);
    expect(betaI(0.3, 2, 5)).toBeCloseTo(0.579825, 6);
  });
});
