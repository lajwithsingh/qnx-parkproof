import {fileURLToPath} from "node:url"
import {writeFile,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {vehicle as v} from '../scenarios/demo/vehicle.mjs'
import {deliver} from '../api/core/messages.mjs'
import {plan} from '../api/core/planner.mjs'

// Compile routing data, never the expected message trace or electrical faults.
const names=[...v.names,'Charger','Driver']
const kinds=v.idempotent
function index(list,item){
  const i=list.indexOf(item)
  if(i<0) throw Error('Unknown identifier '+item)
  return i
}
const work=v.inputs.map(e=>[e.tick,index(['R1','R2'],e.request),index(kinds,e.kind),index(names,e.from),index(v.names,e.to)])
const rules=[]
for(const [mask,edges] of [[1,v.routes.slow],[2,v.routes.fast],[3,v.common],[4,[v.regression]]]){
  for(const [from,kind,to,tick,next=kind] of edges)
    rules.push([mask,index(v.names,from),index(kinds,kind),index(v.names,to),tick,index(kinds,next)])
}
const winner=plan(v,12).winner
if(v.names.length!==6||kinds.length!==4||winner.route!=='fast'||work.length!==2||rules.length>16)
  throw Error('Unsupported guest configuration')
const rows=a=>a.map(row=>'{'+row.join(',')+'}').join(',\n')
const config=`static const Work inputs[]={${rows(work)}};
static const Rule rules[]={${rows(rules)}};
static const int off_ticks[][6]={${rows([deliver(v,'slow').ready,deliver(v,'fast').ready,winner.off])}};
`
const hash=s=>createHash('sha256').update(s).digest('hex')
export const identity={build:hash(config+await readFile(new URL('../guest/runner.c',import.meta.url),'utf8')),model:hash(JSON.stringify(v))}
if(process.argv[1]===fileURLToPath(import.meta.url)) await writeFile(process.argv[2],config+'#define BUILD "'+identity.build+'"\n#define MODEL "'+identity.model+'"\n')
