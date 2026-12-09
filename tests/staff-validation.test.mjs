import test from "node:test";
import assert from "node:assert/strict";
import { validStaffCount, validStaffDate } from "../lib/staff-validation.mjs";
test("staff counts are bounded positive decimal integers",()=>{
 for(const n of ["1","999999"]) assert.equal(validStaffCount(n),true);
 for(const n of ["0","01","1.5","1e2","1000000","-1","1 ","",1,null]) assert.equal(validStaffCount(n),false);
});
test("staff dates must round-trip as real calendar dates",()=>{
 for(const d of ["2028-02-29","2026-12-09","0001-01-01"]) assert.equal(validStaffDate(d),true);
 for(const d of ["2027-02-29","2026-02-30","2026-04-31","2026-13-01","2026-00-01","0000-01-01","2026-1-01","2026-12-09T00:00:00Z","",null]) assert.equal(validStaffDate(d),false);
});
