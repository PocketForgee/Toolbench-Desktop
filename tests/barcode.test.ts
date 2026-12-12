import { expect, test } from "vitest";
import { code128, code39, CODE128_TABLE, ean13, ean8, gs1Check, upcA } from "../src/tools/_lib/barcode";

// Reference module strings produced by JsBarcode 3 (MIT) for the same inputs.
const REF = {
  c128b:
    "11010010000111010001101000011010011000010010100001101001010011110010110010000100001001101000011010010010110000111100100101100011101011",
  c128c: "11010011100101100111001000101100011100010110100011011101100011101011",
  c39: "10001011101110101110111010001010111010111010001010101110001011101110101110001010100011101011101011101110001010101011100010111010100010111011101",
  ean13: "10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101",
  ean8: "1010001011010111101111010110111010101001110111001010001001011100101",
  upc: "10100011010111101010111100011010001101000110101010110110011101001100110101110010011101101100101",
};

test("barcodes match an independent encoder", () => {
  expect(code128("Wikipedia").bits).toBe(REF.c128b);
  expect(code128("123456").bits).toBe(REF.c128c);
  expect(code39("code 39").bits).toBe(REF.c39);
  expect(ean13("590123412345").bits).toBe(REF.ean13);
  expect(ean8("9638507").bits).toBe(REF.ean8);
  expect(upcA("03600029145").bits).toBe(REF.upc);
});

test("Code 128 table: every symbol is 11 modules with an even bar total", () => {
  expect(CODE128_TABLE).toHaveLength(107);
  for (const w of CODE128_TABLE.slice(0, 106)) {
    expect([...w].reduce((a, n) => a + +n, 0)).toBe(11);
    expect((+w[0]! + +w[2]! + +w[4]!) % 2).toBe(0);
  }
});

test("GS1 check digits", () => {
  expect(gs1Check("400638133393")).toBe("1");
  expect(gs1Check("03600029145")).toBe("2");
});
