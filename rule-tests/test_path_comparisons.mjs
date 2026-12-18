import assert from "node:assert/strict";
import test from "node:test";
import parser from "../browser-parser.mjs";

test("20,000 distinct path comparisons with independently specified date targets",()=>{
  const dates=[
    ...["June 13, 2025","Jun 13 2025","13 June 2025","13th of June 2025","6/13/2025","2025-06-13","2025/6/13","June 13th, 2025"].map(t=>[t,{asOf:"2025-06-13"}]),
    ...["Feb. 29, 2024","29 February 2024","2/29/2024","2024-02-29"].map(t=>[t,{asOf:"2024-02-29"}]),
    ...["September 2023","Sept 2023","Sep. 2023","2023-09","the end of September 2023","the end of Q3 2023"].map(t=>[t,{asOf:"2023-09"}]),
    ["year-end 2022",{asOf:"2022-12"}],["the end of 2019",{asOf:"2019-12"}],
    ["last month",{months:1}],["a month ago",{months:1}],["two months ago",{months:2}],
    ["three months ago",{months:3}],["six months back",{months:6}],["12 months ago",{months:12}],
    ["one quarter ago",{months:3}],["two quarters ago",{months:6}],["last year",{months:12}],
    ["a year ago",{months:12}],["two years earlier",{months:24}],["5 years ago",{months:60}],
    ["yesterday",{days:1}],["a week ago",{days:7}],["two weeks back",{days:14}],
    ["last week",{days:7}],["six weeks ago",{days:42}],["90 days ago",{days:90}],
    ["30 days prior",{days:30}],["the previous trading day",{days:1}]
  ];
  const frames=[
    "compare with @","compare to @","compare against @","compare it to @","compare this with @",
    "compare today with @","compare now to @","compare the current path with @","compare the latest path against @",
    "compare today's path to @","use @ as the comparison","use @ for the previous path",
    "use @ as my baseline","use @ for the second line","use @ for the comparison date",
    "change the comparison date to @","set the previous path to @","set the prior date to @",
    "switch the comparison to @","adjust the second line to @","update the reference date to @",
    "move the comparison date to @","change the old path to @","set my baseline to @","change the previous curve to @",
    "show the path from @","overlay the path from @","plot the previous path as of @","display the curve for @",
    "add the path from @","show the comparison line for @","use the prior curve from @",
    "compare the fed funds path to @","compare the federal funds path with @","compare the implied policy path against @",
    "show the market-implied path vs @","show the fed funds path versus @","plot the market implied rate path against @",
    "chart the implied fed funds path compared with @","show the implied rate path relative to @",
    "compare the latest market-implied path with @","compare today's fed funds path against @",
    "display the federal funds path vs. @","graph the market-implied policy path compared to @",
    "show me the implied path versus @","plot the current fed funds path vs @",
    "compare the market implied short rate path with @","compare the implied interest rate path to @",
    "compare the policy rate path against @","show the funds path vs @"
  ];
  const requests=new Set();
  for (const [date,target] of dates) for (const [i,frame] of frames.entries())
    for (const form of ["%","please %","can you %?","could you % for me?","would you % please?",
      "I'd like to %","I want to %","let's %","now %","pls % instead"]) {
      const text=form.replace("%",frame.replace("@",date));
      const expected={action:"pathComparison",...target,...(/^(?:overlay|add) /.test(frame)?{append:true}:{})};
      requests.add(text.toLowerCase());
      assert.deepEqual(parser.pathComparison(text,true),expected,text);
      if (i>=32) {
        assert.deepEqual(parser.split(text),[text],text);
        assert.deepEqual(parser.parse(text),expected,text);
      } else assert.equal(parser.pathComparison(text,false),undefined,text);
    }
  assert.equal(requests.size,20000);
});
test("context, short requests, mixed intents and safeguards",()=>{
  for (const t of ["compare CPI with June 2024","plot fed funds since 2020","show the last 12 months",
    "change the previous line to blue","title this chart Fed funds path vs June 2025","as of next Friday",
    "move the first line to the right axis","compare with 2020 to 2024","compare with another chart",
    "compare with three years ago and add CPI","compare with six bananas ago","compare with 3 months ahead"])
    assert.equal(parser.pathComparison(t,true),undefined,t);
  for (const [t,v] of [["vs. 3mo ago",{months:3}],["go back 2 weeks",{days:14}],
    ["move the comparison back six weeks",{days:42}],["as of 2025-06-15",{asOf:"2025-06-15"}],
    ["how does this compare to a year ago?",{months:12}],["reset the comparison",{months:1}]])
    assert.deepEqual(parser.pathComparison(t,true),{action:"pathComparison",...v},t);
});

test("multiple dates, grouped horizons, and additions stay together",()=>{
  const expected={action:"pathComparison",comparisons:[{months:1},{months:3},{months:6}]};
  for (const text of ["compare the fed funds path with 1, 3 and 6 months ago",
    "market implied path vs a month ago, three months ago, and six months ago",
    "compare fed funds paths from one, three and six months ago"]) {
    assert.deepEqual(parser.split(text),[text]);
    assert.deepEqual(parser.parse(text),expected);
  }
  assert.deepEqual(parser.pathComparison("add June 13, 2025 and Feb. 29, 2024",true),
    {action:"pathComparison",append:true,comparisons:[{asOf:"2025-06-13"},{asOf:"2024-02-29"}]});
  assert.deepEqual(parser.pathComparison("also add a year ago",true),{action:"pathComparison",append:true,months:12});
  assert.equal(parser.pathComparison("add three months ago",false),undefined);
  assert.equal(parser.pathComparison("compare with last month and add CPI",true),undefined);
});
