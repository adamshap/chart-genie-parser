import assert from 'node:assert/strict';
import parser from '../browser-parser.mjs';
for(const phrase of ['ISM','show ISM','manufacturing ISM','plot ISM manufacturing PMI','add ISM prices paid','services ISM'])
 assert.deepEqual(parser.parse(phrase),{action:'licensedSeriesUnavailable',provider:'ISM'},phrase);
assert.notEqual(parser.parse('show ISMI').action,'licensedSeriesUnavailable');
for(const phrase of ['show scatter','show a scatter','show scatter plot','show as scatter'])
 assert.deepEqual(parser.parse(phrase),{action:'scatterPlot',regression:false},phrase);
for(const [text,annualize]of [['make it non annualized',false],['unannualize this',false],['annualize it',true],['make that annualized',true]])
 assert.deepEqual(parser.parse(text),{action:'annualizeChartGrowth',annualize},text);
for(const text of ['now set the vertical tick labels to 16 px','y axis tick font size 16'])assert.equal(parser.parse(text).size,16,text);
assert.equal(parser.parse('now have the left axis go from -3 to 8').min,-3);
assert.equal(parser.parse('restore default y-axis bounds').reset,true);
assert.equal(parser.parse('make the target 3%').level,3);
assert.equal(parser.parse('fit a degree 4 polynomial').regressionDegree,4);
assert.equal(parser.parse('show bank C and I loans').series,'[busloans]');
assert.equal(parser.parse('remove consumer price index').series,'[cpi]');
assert.equal(parser.parse('show CPI less food and energy').action,'cpiBasket');
console.log('Round two aliases, annualization, axes, targets and polynomial fits passed.');
