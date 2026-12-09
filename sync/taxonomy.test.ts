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

test("start period from titles", async () => {
  const { startFromTitle, startFromType, fillStart } = await import("./taxonomy");
  const L = (t: string, type?: string) => startFromTitle(t, type).label;
  assert.equal(L("Q1 2028 Internship Programme (Frankfurt)"), "Q1 2028");
  assert.equal(L("M&A Intern | Q3 & Q4 2027"), "Q3–Q4 2027");
  assert.equal(L("Zurich Investment Intern Q4 2027 & Q1 2028"), "Q4 2027");
  assert.equal(L("Intern H1 2027"), "H1 2027");
  assert.equal(L("Praktikant M&A (m/w/d) - ab Februar 2027"), "Feb 2027");
  assert.equal(L("Join the team as an Analyst in January 2027!"), "Jan 2027");
  assert.equal(L("2027 | EMEA | Frankfurt | Investment Banking, Classic | Seasonal/Off Cycle Internship, Jan - March"), "Jan–Mar 2027");
  assert.equal(L("2027 | EMEA | Frankfurt | Investment Banking, Classic | Seasonal/Off Cycle Internship, July - September"), "Jul–Sep 2027");
  assert.equal(L("Investments Summer Analyst 2027"), "Summer 2027");
  assert.equal(L("2027 Spring Insight Programme"), "Spring 2027");
  assert.equal(L("RCM Internship Programme 2027", "Summer"), "Summer 2027");
  assert.equal(L("2027 Graduate Programme - Fund Accounting", "Graduate"), "2027");
  assert.equal(L("Marketing Transformation Intern"), null);
  assert.equal(L("Risk Associate", "Graduate"), null);
  assert.equal(L("Markets Intern 2027"), null, "a bare year on an off-cycle says nothing about the start");
  assert.equal(startFromType("Summer", { opensAt: "2026-10-01" }).label, "Summer 2027");
  assert.equal(startFromType("Summer", { opensAt: "2027-02-01" }).label, "Summer 2027");
  assert.equal(startFromType("Graduate", { season: 2027 }).label, "2027");
  assert.equal(startFromType("Off-cycle", { season: 2027 }).label, null);
  const l = fillStart<Parameters<typeof fillStart>[0]>({ title: "Summer Intern, Economics", jobType: "Summer", startPeriod: null, startMonth: null, opensAt: null, season: 2027 });
  assert.deepEqual([l.startPeriod, l.startMonth, l.startEstimated], ["Summer 2027", "2027-06", true]);
  const kept = fillStart({ title: "x Q2 2027", jobType: "Off-cycle", startPeriod: "Q1 2027", startMonth: "2027-01", opensAt: null });
  assert.equal(kept.startPeriod, "Q1 2027");
});

test("review fixes", async () => {
  const t = await import("./taxonomy");
  const { trakviaJobType } = await import("./sources/trakvia");
  // companies
  assert.equal(t.companyKey("Rothschild & Co."), t.companyKey("Rothschild"));
  assert.equal(t.companyKey("Moelis & Company"), t.companyKey("Moelis & Co"));
  assert.equal(t.companyKey("The Carlyle Group"), "carlyle");
  assert.equal(t.companyKey("JPMorganChase"), t.companyKey("J.P. Morgan"));
  assert.equal(t.companyKey("Société Générale S.A."), "societe generale");
  assert.equal(t.companyKey("Großbank AG"), "grossbank");
  assert.notEqual(t.companyKey("Partners Group"), "");
  // dates
  assert.equal(t.isoDate("2026-02-30"), null);
  assert.equal(t.isoDate("2026-02-28T00:00:00Z"), "2026-02-28");
  const now = new Date("2026-12-10T00:00:00Z");
  assert.equal(t.saneDates("2026-12-01", "2126-12-03", now).closesAt, null);
  assert.equal(t.saneDates("2026-12-01", "2026-11-30", now).closesAt, null);
  assert.equal(t.saneDates("2026-12-01", "2027-02-01", now).closesAt, "2027-02-01");
  // text
  assert.equal(t.jobTypeFromTitle("International Tax Trainee", "Other"), "Graduate");
  assert.equal(t.jobTypeFromTitle("Global Graduate Programme - Internal Audit", "Other"), "Graduate");
  assert.equal(t.categoryFromText("Intern - UK Debt Capital Markets"), "Investment Banking");
  assert.equal(t.categoryFromText("Intern Private Markets Investment Specialists"), "Private Equity");
  assert.notEqual(t.categoryFromText("IT Infrastructure Intern"), "Real Assets");
  assert.equal(t.startFromTitle("Off-cycle Intern Jan-Jun 2027").label, "Jan–Jun 2027");
  assert.equal(t.startFromTitle("Internship January – March 2027").label, "Jan–Mar 2027");
  assert.equal(t.parseStartLabel("Spring 2027").month, "2027-03");
  assert.equal(t.parseStartLabel("Autumn 2027").label, "Autumn 2027");
  assert.equal(t.parseStartLabel("flexible").label, null);
  // Trakvia permanent roles
  assert.equal(trakviaJobType("off_cycle", "Financial Audit Intern", "Ingénieur Audit Financier SFE - Rouen F/H"), "Graduate");
  assert.equal(trakviaJobType("off_cycle", "Audit Intern", "Stage Audit Financier - Paris F/H"), "Off-cycle");
  assert.equal(trakviaJobType("off_cycle", "M&A Intern", "Investment Banking Internship - Paris"), "Off-cycle");
});
