import { test } from "node:test";
import assert from "node:assert/strict";
import { companyKey, formatMonths, jobTypeFromTitle, parseStartLabel, splitLocation, trackrCategory, trakviaCategory, trakviaType } from "./taxonomy";
import { readAfter } from "./sources/seroval";
import { parseTrakviaPage } from "./sources/trakvia";
import { extractCompanies } from "./sources/emergers";

test("start periods", () => {
  assert.deepEqual(parseStartLabel("2027 Q1 Start"), { label: "Q1 2027", month: "2027-01" });
  assert.deepEqual(parseStartLabel("Q3 2027"), { label: "Q3 2027", month: "2027-07" });
  assert.deepEqual(parseStartLabel("Unspecified Start"), { label: null, month: null });
  assert.deepEqual(parseStartLabel("-"), { label: null, month: null });
  assert.deepEqual(parseStartLabel("2027-02"), { label: "Feb 2027", month: "2027-02" });
  assert.equal(parseStartLabel("Immediate Start").label, "Immediate");
  assert.equal(formatMonths(["2027-01", "2027-02", "2027-03"]).label, "Q1 2027");
  assert.equal(formatMonths(["2027-02", "2027-03", "2027-04", "2027-05", "2027-06"]).label, "Feb–Jun 2027");
  assert.equal(formatMonths(Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`)).label, "2027");
  assert.equal(formatMonths(["2026-11", "2026-12", "2027-01"]).label, "Nov 2026 – Jan 2027");
  assert.equal(formatMonths([]).label, null);
});

test("locations", () => {
  assert.deepEqual(splitLocation("Paris, France"), { city: "Paris", country: "France" });
  assert.deepEqual(splitLocation("Germany"), { city: null, country: "Germany" });
  assert.equal(splitLocation("Belfast BT1").country, "United Kingdom");
  assert.equal(splitLocation("Issy-les-Moulineaux").country, "France");
});

test("categories and types", () => {
  assert.equal(trackrCategory(["Finance|Private Markets|Venture Capital"], "x").category, "Venture Capital");
  assert.equal(trackrCategory(["Finance|Investment Banking|M&A"], "x").sub, "M&A");
  assert.equal(trackrCategory([], "Private Equity Intern").category, "Private Equity");
  assert.equal(trakviaCategory("Private Banking & Wealth Management", "x"), "Wealth Management");
  assert.equal(trakviaType("off_cycle", "x"), "Off-cycle");
  assert.equal(trakviaType("-", "Werkstudent Tax"), "Working student");
  assert.equal(jobTypeFromTitle("Summer Analyst 2027"), "Summer");
  assert.equal(companyKey("Rödl & Partner GmbH"), "rodl partner");
});

test("seroval reader", () => {
  const src = `x,pageJobs:$R[23]=[$R[24]={id:"x-1",title:"A \\"B\\" \\x3Cc",date_found:!0,n:3,locations_derived:$R[25]=["Paris, France"],ref:$R[2]}],listCount:8720,pageCount:166,`;
  const jobs = readAfter(src, "pageJobs") as Record<string, unknown>[];
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].title, 'A "B" <c');
  assert.equal(jobs[0].date_found, true);
  assert.deepEqual(jobs[0].locations_derived, ["Paris, France"]);
  assert.equal(jobs[0].ref, null);
  assert.equal(readAfter(src, "pageCount"), 166);
  const page = parseTrakviaPage(src);
  assert.equal(page.total, 8720);
});

test("emergers RSC extraction", () => {
  const payload = JSON.stringify(`1:["$","x",null,{"companies":[{"id":"c1","name":"A [B]","positions":[{"id":"p1","title":"x}"}]}],"user":null}]`);
  const html = `<script>self.__next_f.push([1,${payload}])</script>`;
  const cs = extractCompanies(html);
  assert.equal(cs[0].name, "A [B]");
  assert.equal(cs[0].positions[0].title, "x}");
});
