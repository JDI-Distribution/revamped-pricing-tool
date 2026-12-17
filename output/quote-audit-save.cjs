const fs=require('fs'),zlib=require('zlib'),assert=require('node:assert/strict');
const base='C:/Users/JDID Employee/AppData/Roaming/npm/node_modules/zcatalyst-cli/lib';require(base+'/command_needs/auth').default();const Z=require(base+'/endpoints/lib/zcql').default,API=require(base+'/internal/api').default;
const project='56569000000131004',opts={envId:'914416811',env:'Development'},api=new API(opts),zcql=new Z(project,opts);
const original=JSON.parse(fs.readFileSync('output/quote-audit/original-quotes.json','utf8')),next=JSON.parse(fs.readFileSync('output/quote-audit/corrected-quotes.json','utf8'));
const decode=v=>JSON.parse(v.startsWith('jdi:gzip:v1:')?zlib.gunzipSync(Buffer.from(v.slice(12),'base64')).toString():v);
(async()=>{
// Verify every original before performing any update. Never overwrite a coworker's edits.
for(let i=0;i<original.length;i++){const r=original[i],d=await zcql.query(`SELECT ROWID, quote_name, quote_data, MODIFIEDTIME FROM Quotes WHERE ROWID = ${r.ROWID}`),live=d[0].Quotes;assert.equal(live.MODIFIEDTIME,r.MODIFIEDTIME,'Quote changed since backup: '+r.ROWID);assert.deepEqual(decode(live.quote_data),r.quote_data);}
const tables=await api.get(`/baas/v1/project/${project}/table`);const table=tables.body.data.find(t=>t.table_name==='Quotes');if(!table)throw Error('Quotes table not found');
console.log('Read checks passed; table '+table.table_id);const log=[];
for(const r of next){const data='jdi:gzip:v1:'+zlib.gzipSync(JSON.stringify(r.quote_data)).toString('base64');console.log('Updating Development quote '+r.ROWID);const response=await new API(opts).patch(`/baas/v1/project/${project}/table/${table.table_id}/row`,{headers:{Accept:"application/json",Environment:"Development"},body:[{ROWID:r.ROWID,quote_name:r.quote_name,quote_data:data}],log:{skipReqBody:true,skipRespBody:true}});if(response.body.status!=='success')throw Error('Update failed '+JSON.stringify(response.body));const check=(await zcql.query(`SELECT quote_name, quote_data, MODIFIEDTIME FROM Quotes WHERE ROWID = ${r.ROWID}`))[0].Quotes;assert.deepEqual(decode(check.quote_data),r.quote_data);assert.equal(check.quote_name,r.quote_name);log.push({id:r.ROWID,name:check.quote_name,modified:check.MODIFIEDTIME,verified:true});fs.writeFileSync('output/quote-audit/update-receipts.json',JSON.stringify(log,null,2));console.log(r.ROWID+' updated and read-back verified.');}
})().catch(e=>{console.error(e.message);process.exitCode=1});



