import jsQR from "jsqr";
import { expect, test } from "vitest";
import { qrMatrix, rasterize, readPayload, vcard, wifiPayload } from "../src/tools/_lib/qr";

const roundTrip = async (text: string, ecc = "M") => {
  const img = rasterize(await qrMatrix(text, ecc));
  return jsQR(img.data, img.width, img.height)?.data;
};

test("codes decode back with an independent reader", async () => {
  expect(await roundTrip("https://example.com")).toBe("https://example.com");
  expect(await roundTrip("नमस्ते, Grüße", "H")).toBe("नमस्ते, Grüße");
  const w = wifiPayload("Home; net", "p:ss,word", "WPA", true);
  expect(w).toBe("WIFI:T:WPA;S:Home\\; net;P:p\\:ss\\,word;H:true;;");
  expect(await roundTrip(w)).toBe(w);
});

test("payloads read back", () => {
  expect(readPayload(wifiPayload("Home; net", "p:ss,word", "WPA", false)).rows).toEqual([
    ["Network", "Home; net"],
    ["Password", "p:ss,word"],
    ["Security", "WPA"],
  ]);
  const card = vcard({
    first: "Asha",
    last: "Rao",
    org: "Rao, Sons",
    title: "",
    phone: "+91 1",
    work: "",
    email: "a@b.co",
    url: "",
    street: "1 MG Rd",
    city: "Pune",
    region: "",
    zip: "",
    country: "IN",
    note: "",
  });
  expect(readPayload(card).rows).toEqual([
    ["Name", "Asha Rao"],
    ["Organisation", "Rao, Sons"],
    ["Phone", "+91 1"],
    ["Email", "a@b.co"],
    ["Address", "1 MG Rd, Pune, IN"],
  ]);
  expect(readPayload("https://x.org/a").kind).toBe("Web link");
  expect(readPayload("mailto:a@b.co?subject=Hi").rows).toEqual([
    ["To", "a@b.co"],
    ["Subject", "Hi"],
  ]);
  expect(readPayload("hello").kind).toBe("Text");
});
