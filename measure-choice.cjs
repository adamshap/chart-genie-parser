// Match a measure inside a single operand. A CPI on the other side of "vs" does not qualify it.
function measureChoice(text) {
  const phrases=/\b(shelter(?: cost| price)?|oer|owners?['’]? (?:equivalent|eqiuvalent) rent) (?:inflation|infaltion|inflaton|inflaiton)\b/ig;
  const boundary=/\b(?:and|versus|vs|against|alongside|with|to)\b/i;
  let resolved=text;
  for (const match of text.matchAll(phrases)) {
    const before=text.slice(0,match.index).split(boundary).pop();
    const after=text.slice(match.index+match[0].length).split(boundary)[0];
    if (/\b(?:ex|less|excluding|minus|without) +$/i.test(before)) continue;
    const [question,candidates]=measures[/^shelter/i.test(match[1]) ? "shelter" : "oer"];
    const prefix=before.match(/\b(cpi|pce|consumer price index|personal consumption expenditures)\s+$/i);
    const suffix=after.match(/^\s+(?:(?:in|from|using) (?:the )?)?(cpi|pce|consumer price index|personal consumption expenditures)\b/i);
    const index=(prefix || suffix)?.[1];
    if (!index) return {phrase:match[0],question,candidates};
    const id=candidates[/^(cpi|consumer)/i.test(index) ? 0 : 1];
    resolved=resolved.replace((prefix?.[0] || "")+match[0]+(suffix?.[0] || ""),"["+id+"]");
  }
  return resolved===text ? null : {selected:resolved};
}
const measures={"oer":["Which owners’ rent measure?",["cpi_oer","pce_detail_price_160"]],"shelter":["Which shelter measure?",["cpi_shelter","pce_detail_price_153"]]};
module.exports=measureChoice;
