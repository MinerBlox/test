import test from "node:test";import assert from "node:assert/strict";import {submitAnswer} from "../src/logic.js";
const game={qs:[{q:"Name a course",a:[{t:"Physics",k:"p",al:["Phys"],suggest:[],quip:""},{t:"Law",k:"s",al:[],suggest:[],quip:""}]}]};
test("native submit hit returns the expected tier and points",()=>assert.deepEqual(submitAnswer(game,{promptId:"p1",answer:"Physics"}),{accepted:true,tier:"plankton",score:10,answer:"Physics",displayAnswer:"Physics",quip:""}));
test("alias gives confirmation rather than points",()=>assert.deepEqual(submitAnswer(game,{promptId:"p1",answer:"Phys"}),{accepted:false,correction:"Physics"}));
test("wrong, empty and malformed answers return a miss",()=>{for(const body of [{promptId:"p1",answer:"Zebra"},{promptId:"p1",answer:""},{promptId:"p8",answer:"Physics"},null])assert.deepEqual(submitAnswer(game,body),{accepted:false});});
