import test from "node:test";import assert from "node:assert/strict";import {todayUK,validDate,sensitive} from "../src/archive.js";
test("UK date follows summer time",()=>assert.equal(todayUK(new Date("2026-07-01T23:15:00Z")),"2026-07-02"));
test("strict calendar dates",()=>{assert.equal(validDate("2026-02-30"),false);assert.equal(validDate("2026-12-11"),true);assert.equal(validDate("2026-13-01"),false);});
test("student-name prompts remain protected",()=>{for(const q of ["Name someone who is/was in our year (2026 leavers year)","Name someone who won an award at Prom"])assert.equal(sensitive({qs:[{q}]}),true);assert.equal(sensitive({qs:[{q:"Name a teacher who joined or left The Roseland during our time there"}]}),false);});
