import { expect, test } from "vitest";
import { normalUrl, parseBookmarksHtml, search, toBookmarksHtml, type Item } from "../src/studios/saved/model";

const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3 ADD_DATE="1">Bookmarks bar</H3>
  <DL><p>
    <DT><A HREF="https://example.com/" ADD_DATE="1700000000">Example &amp; Co</A>
    <DT><H3>Recipes</H3>
    <DL><p>
      <DT><A HREF="https://food.example/dal">Dal</A>
      <DT><A HREF="javascript:alert(1)">Bookmarklet</A>
    </DL><p>
  </DL><p>
</DL><p>`;

test("browser bookmark files: folders become tags, scripts are skipped", () => {
  const got = parseBookmarksHtml(html, 5);
  expect(got.map((g) => [g.title, g.body, g.tags.join()])).toEqual([
    ["Example & Co", "https://example.com/", ""],
    ["Dal", "https://food.example/dal", "recipes"],
  ]);
  expect(got[0]!.at).toBe(1700000000000);
});

test("export round-trips", () => {
  const items = parseBookmarksHtml(html, 5);
  expect(parseBookmarksHtml(toBookmarksHtml(items), 5).map((i) => i.body)).toEqual(items.map((i) => i.body));
});

test("search by words and #tags", () => {
  const items: Item[] = [
    { id: "1", title: "Reply", body: "Thanks for the invoice", tags: ["work"], at: 1 },
    { id: "2", title: "Address", body: "12 MG Road", tags: ["home"], at: 2 },
  ];
  expect(search(items, "invoice").map((i) => i.id)).toEqual(["1"]);
  expect(search(items, "#home").map((i) => i.id)).toEqual(["2"]);
  expect(search(items, "#work road")).toEqual([]);
});

test("typed addresses", () => {
  expect(normalUrl("example.com/docs")).toBe("https://example.com/docs");
  expect(normalUrl("not a link")).toBeNull();
  expect(normalUrl("javascript:alert(1)")).toBeNull();
});
