"use strict";
const axisName="(?:(?:right(?:[- ]hand)?|secondary|left(?:[- ]hand)?|primary)(?: (?:y[- ]?)?axis| scale)|y2|y1|y[ -]?(?:axis|scale)|vertical (?:axis|scale)|x[ -]?axis|horizontal (?:axis|scale)|axis)";
const object="(?:the |my |this |that )?("+axisName+")";
const number="([-+]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|[-+]?\\.\\d+)";
function normalize(input){
  const value=String(input).trim(),quote=value.search(/["“]/),head=quote<0?value:value.slice(0,quote),tail=quote<0?"":value.slice(quote);
  return (head.replace(/\b(?:axix|aixs|axsi|axsis|axiz)\b/gi,"axis")
    .replace(/\bveritcal\b/gi,"vertical").replace(/\bhorizonal\b/gi,"horizontal")
    .replace(/[’]/g,"'").replace(/[−–—]/g,"-").replace(/\s+/g," ")+tail)
    .replace(/[.!?]+$/,"").replace(/(?:,? please| pls)$/i,"")
    .replace(/^(?:(?:please|pls|plz|kindly|now|then) |(?:can|could|would|will) (?:you|u) (?:please )?|(?:I want|I'd like|I would like) (?:you to )?)+/i,"").trim();
}
const side=name=>/^(?:right|secondary|y2)/i.test(name)?"right":/^(?:left|primary|y1)/i.test(name)?"left":"default";
const key=name=>/^(?:x|horizontal)/i.test(name)?"x":side(name)==="right"?"right":"y";
const numeric=value=>Number(value.replaceAll(",",""));
const expression=source=>new RegExp("^"+source+"$","i");
const ranges=[
  expression("(?:(?:have|make|let|set|change|adjust|put|show|use) )?"+object+"(?: (?:limits|range|bounds))? (?:to |should |must )?(?:(?:go|run|range|span) )?(?:from |between |to )?"+number+"(?:%| percent)? (?:to|through|until|and) "+number+"(?:%| percent)?"),
  expression("show "+number+" to "+number+" on "+object),
  expression(object+": "+number+" to "+number),
];
function request(input,{scatter=false}={}){
  const text=normalize(input);
  if(!/\b(?:axis|scale|xaxis|yaxis|y1|y2|axix|aixs|axsi)\b|\b(?:vertical|horizontal) tick labels\b/i.test(text))return null;
  for(let i=0;i<ranges.length;i++){
    const m=text.match(ranges[i]);if(!m)continue;
    const [name,a,b]=i===1?[m[3],m[1],m[2]]:[m[1],m[2],m[3]];
    if(key(name)==="x")continue;
    return {action:"yAxisBounds",axis:side(name),min:numeric(a),max:numeric(b)};
  }
  for(const [kind,words] of [["min","(?:start|begin|go down|bottom out)"],["max","(?:end|stop|go up|top out)"]]){
    const m=text.match(expression("(?:(?:have|make|let) )?"+object+" (?:to |should )?"+words+" (?:at|from|to) "+number)) ||
      text.match(expression((kind==="min"?"(?:start|begin|anchor)":"(?:end|stop|cap)")+" "+object+" (?:at|from|to) "+number)) ||
      text.match(expression("set the "+(kind==="min"?"bottom":"top")+" of "+object+" to "+number));
    if(m&&key(m[1])!=="x")return {action:"yAxisBounds",axis:side(m[1]),[kind]:numeric(m[2])};
  }
  const reset=text.match(expression("(?:reset|autoscale|auto-scale|clear|use automatic limits for|restore automatic scaling on) "+object+"(?: limits| range| bounds)?")) ||
    text.match(expression("(?:put|set|change|return) "+object+" (?:back )?to (?:auto|automatic|default)")) ||
    text.match(expression("(?:use automatic|restore default) "+object+" (?:limits|bounds|range)"));
  if(reset&&key(reset[1])!=="x")return {action:"yAxisBounds",axis:side(reset[1]),reset:true};
  let relative=text.match(expression("make "+object+" range (\\d+(?:\\.\\d+)?) ?(?:%|percent) (shorter|smaller|narrower|longer|larger|wider)")) ||
    text.match(expression("make the range of "+object+" (\\d+(?:\\.\\d+)?) ?(?:%|percent) (shorter|smaller|narrower|longer|larger|wider)"));
  if(relative&&key(relative[1])!=="x")return {action:"axisRangeScale",axis:side(relative[1]),factor:1+(/shorter|smaller|narrower/i.test(relative[3])?-1:1)*Number(relative[2])/100};
  relative=text.match(expression("(increase|expand|decrease|shrink|tighten) "+object+" range by (\\d+(?:\\.\\d+)?) ?(?:%|percent)"));
  if(relative&&key(relative[2])!=="x")return {action:"axisRangeScale",axis:side(relative[2]),factor:1+(/decrease|shrink|tighten/i.test(relative[1])?-1:1)*Number(relative[3])/100};
  const label=text.match(expression("(?:label|lable|rename|change|set|call|name|update|edit) "+object+"(?: (?:label|title))?(?: to read| with the text| to| as|:| =) ?[\"“](.*)[\"”]"));
  if(label)return {action:"chartText",key:key(label[1]),text:label[2]};
  const shortFont=text.match(expression(object+" tick font size (\\d+)(?: px| pixels?)?")) ||
    text.match(expression("set (?:the )?(vertical|horizontal) tick labels to (\\d+)(?: px| pixels?)?"));
  if(shortFont)return {action:"axisTickFont",key:key(shortFont[1]),size:Number(shortFont[2]),reset:false};
  const font=[
    expression("(?:set|change|make) "+object+" (label|title|numbers|ticks)(?: (?:font(?: size)?|size))? (?:to )?(\\d+)(?: px| pixels?)?"),
    expression("(?:set|change) (?:the )?font size of "+object+" (label|title|numbers|ticks) to (\\d+)(?: px| pixels?)?"),
    expression("(?:set|change) "+object+" tick font size to (\\d+)(?: px| pixels?)?"),
  ];
  for(let i=0;i<font.length;i++){
    const m=text.match(font[i]);if(!m)continue;
    return {action:i===2||/numbers|ticks/i.test(m[2])?"axisTickFont":"axisTitleFont",key:key(m[1]),size:Number(m[i===2?2:3]),reset:false};
  }
  const placed=text.match(expression("(?:put|move|shift|plot|assign|place|send|show|use|keep) (.+?) (?:on|onto|to) "+object));
  if(placed){
    if(key(placed[2])==="x")return {action:"scatterAxisEdit",axis:"x",series:placed[1]};
    if(scatter)return null; // Let the existing scatter parser distinguish its two Y variables.
    return {action:"axis",axis:side(placed[2])==="default"?"left":side(placed[2]),series:placed[1]};
  }
  const vague=text.match(expression("(?:make "+object+" (?:shorter|longer|smaller|bigger|larger)|(?:increase|reduce|extend) "+object+"|have "+object+" go|change "+object+" range)"));
  if(vague){const name=vague.slice(1).find(Boolean);return {action:"axisClarification",axis:side(name)};}
  return null;
}
module.exports={request,normalize};
