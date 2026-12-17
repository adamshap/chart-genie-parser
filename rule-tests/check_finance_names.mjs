import fs from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import parser from '../browser-parser.mjs';
const rows=JSON.parse(fs.readFileSync(new URL('./finance-series.json',import.meta.url),'utf8'));
const catalog=JSON.parse(fs.readFileSync(new URL('../catalog.json',import.meta.url),'utf8'));
const words=new Set(catalog.flatMap(row=>row.labels.flatMap(s=>s.toLowerCase().match(/[a-z]+/g)||[])));
const total=Number(process.env.CASES_PER_SERIES||2000);
const prefixes=['','show ','plot ','graph ','chart ','display ','show me ','pull up ','please show ','add ','please plot ',
  'can you show ','could you plot ','let me see ','give me a chart of ','show the ','plot the ','display the ',
  'please graph ','can you graph ','could you show me ','show us ','look up ','find ','include '];
const suffixes=['',' series',' data',' history',' over time',' time series',' historical data',' readings',' numbers',' values'];
const extra={excess_bond_premium:['bond premium','excess bond premium','EBP','bond risk premium','GZ EBP','Gilchrist Zakrajsek excess bond premium'],
  gz_credit_spread:['GZ spread','Gilchrist Zakrajsek credit spread'],
  iorb:['interest on reserve balances','interest rate on reserves','IORB rate'],
  sofr:['secured overnight financing rate','SOFR rate'],
  m2sl:['M2','M2 money supply','broad money stock'],
  busloans:['C&I loans','commercial and industrial bank loans']};
function* requests(row){
  const names=new Set([row.name,...row.aliases||[],...extra[row.id]||[]]);
  for(const name of [...names]){
    names.add(name.replaceAll(' · ',' ').replaceAll('–','-').replaceAll('&',' and ').replace(/\s+/g,' '));
    for(const [from,to] of [[/\bTreasury\b/gi,'UST'],[/\bbillion\b/gi,'bn'],[/\bcommercial and industrial\b/gi,'C&I'],[/\bU\.S\./g,'US'],[/\bFederal Reserve\b/gi,'Fed']]){
      if(from.test(name))names.add(name.replace(from,to));
    }
  }
  const bases=[...names],variants=new Set(bases);
  for(const name of bases)for(const word of name.matchAll(/[A-Za-z]{5,}/g)){
    for(let i=0;i<word[0].length;i++){
      const at=word.index+i;
      const missing=word[0].slice(0,i)+word[0].slice(i+1);
      if(!words.has(missing.toLowerCase()))variants.add(name.slice(0,at)+name.slice(at+1));
      if(i+1<word[0].length&&name[at]!==name[at+1]){
        const swapped=word[0].slice(0,i)+word[0][i+1]+word[0][i]+word[0].slice(i+2);
        if(!words.has(swapped.toLowerCase()))variants.add(name.slice(0,at)+name[at+1]+name[at]+name.slice(at+2));
      }
    }
  }
  const labels=[...variants],seen=new Set();
  for(let rank=0;rank<prefixes.length*suffixes.length;rank++)for(const label of labels){
    const q=prefixes[rank%prefixes.length]+label+suffixes[Math.floor(rank/prefixes.length)];
    if(seen.has(q))continue;seen.add(q);yield q;
    if(seen.size===total)return;
  }
  throw Error('Insufficient independent name variations: '+row.id);
}
const key=s=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[^a-z0-9]+/g,' ').trim();
const unique=new Map();
for(const row of rows)for(const name of [row.name,...row.aliases||[]]){
  const k=key(name);unique.set(k,unique.has(k)&&unique.get(k)!==row.id?null:row.id);
}
function identified(command,id){
  if(id.startsWith('trade_balance_ex_gold')&&command?.action==='compare'&&command.series==='[bopgstb]'&&command.other==='['+id+']')return true;
  if(['range','select','addChartSeries'].includes(command?.action))
    return command.series==='['+id+']'||unique.get(key(command.series||''))===id;
  return command?.action==='stockIndex'&&command.indexes?.length===1&&command.indexes[0]===id;
}
if(isMainThread){
  for(const row of rows){let count=0;for(const _ of requests(row))count++;if(count!==total)throw Error('Wrong request count');}
  const chunks=Array.from({length:8},()=>[]);rows.forEach((row,i)=>chunks[i%8].push(row));
  const results=(await Promise.all(chunks.map(group=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:group});worker.once('message',resolve);worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(Error('worker exited '+code));});
  })))).flat();
  const summary={series:rows.length,requests:0,correct:0,clarification:0,miss:0};
  for(const row of results)for(const field of ['requests','correct','clarification','miss'])summary[field]+=row[field];
  fs.writeFileSync(process.argv[2],JSON.stringify({summary,rows:results},null,2));console.log(summary);
  if(summary.miss)process.exitCode=1;
}else{
  const results=[];
  for(const row of workerData){
    const result={id:row.id,requests:0,correct:0,clarification:0,miss:0,examples:[]};
    for(const q of requests(row)){
      const command=parser.parse(q);result.requests++;
      if(identified(command,row.id))result.correct++;
      else if(command?.action==='catalogSeriesChoice'&&command.candidates?.includes(row.id))result.clarification++;
      // Deleting 'e' from wheat creates the ordinary question 'what'. It needs a generic clarification.
      else if(q==='what'&&row.id==='commodity_wheat'&&command?.action==='clarifyChartEdit')result.clarification++;
      else{result.miss++;if(result.examples.length<8)result.examples.push({q,command});}
    }
    results.push(result);
  }
  parentPort.postMessage(results);
}
