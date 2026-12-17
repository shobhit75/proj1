import test from "node:test";
import assert from "node:assert/strict";
import { parseCSV, toCSV, intervalsOverlap, canActivateLease, deriveMetrics, cloneDefaultState } from "../public/domain.js";

test("CSV parser preserves quoted commas, escaped quotes and multiline cells",()=>{
  const rows=parseCSV('id,title,notes\n1,"Lake, View","He said ""hello"""\n2,Plain,"line one\nline two"');
  assert.equal(rows[0].title,"Lake, View");
  assert.equal(rows[0].notes,'He said "hello"');
  assert.equal(rows[1].notes,"line one\nline two");
});

test("CSV serializer and parser round-trip user-entered fields",()=>{
  const rows=[{id:"1",title:"A, B",notes:'quote " text'},{id:"2",title:"Newline",notes:"first\nsecond"}];
  const csv=toCSV(rows,["id","title","notes"]);
  assert.deepEqual(parseCSV(csv),rows.map(x=>({id:x.id,title:x.title,notes:x.notes})));
});

test("date ranges treat an end date as exclusive for adjacent leases",()=>{
  assert.equal(intervalsOverlap("2026-01-01","2027-01-01","2027-01-01","2028-01-01"),false);
  assert.equal(intervalsOverlap("2026-01-01","2027-02-01","2027-01-01","2028-01-01"),true);
});

test("lease activation blocks an overlapping active lease for the same property",()=>{
  const state=cloneDefaultState();
  const lease={id:"LSE-NEW",propertyId:"PS-1004",startDate:"2027-01-01",endDate:"2027-12-31",status:"Draft"};
  assert.equal(canActivateLease(state,lease),false);
  lease.propertyId="PS-1002";
  assert.equal(canActivateLease(state,lease),true);
});

test("portfolio analytics are derived from the loaded sample data",()=>{
  const metrics=deriveMetrics(cloneDefaultState(),"2026-12-17");
  assert.equal(metrics.totalProperties,6);
  assert.equal(metrics.available,4);
  assert.equal(metrics.occupied,1);
  assert.equal(metrics.monthlyRent,28500);
  assert.equal(metrics.pendingApplications,1);
});
