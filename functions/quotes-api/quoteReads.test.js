const {test}=require('node:test');
const assert=require('node:assert/strict');
const {quotePageOptions,readQuotePage,isDatastoreQuotaError,sendReadError}=require('./quoteReads');
test('validates cursors/limits before any query and does not interpolate untrusted SQL',()=>{
  for(const q of [{after:'1 OR 1=1'},{limit:'101'},{limit:'0'},{limit:'2.5'}])assert.throws(()=>quotePageOptions(q));
  assert.deepEqual(quotePageOptions({after:'56569000000131004',limit:'50',includeData:'1'}),{after:'56569000000131004',limit:50,includeData:true});
});
test('gets snapshots in bounded keyset pages without N detail queries, including large IDs',async()=>{
  const all=Array.from({length:325},(_,i)=>({Quotes:{ROWID:String(56569000000131004n-BigInt(i)),quote_name:'Quote '+i,quote_data:JSON.stringify({i})}}));let calls=0;const sqls=[];
  const execute=async sql=>{calls++;sqls.push(sql);const cursor=sql.match(/ROWID < (\d+)/)?.[1],limit=Number(sql.match(/LIMIT (\d+)/)[1]);return all.filter(r=>!cursor||BigInt(r.Quotes.ROWID)<BigInt(cursor)).slice(0,limit);};
  let after='',items=[];do{const page=await readQuotePage(execute,{includeData:'1',limit:'50',after},JSON.parse);items.push(...page.items);after=page.nextCursor;}while(after);
  assert.equal(calls,7);assert.equal(items.length,325);assert.equal(new Set(items.map(r=>r.id)).size,325);assert.deepEqual(items[324].quote_data,{i:324});assert.ok(sqls[0].endsWith('ORDER BY ROWID DESC LIMIT 51'));
});
test('filters reserved products, isolates a damaged snapshot, and terminates exact-size pages',async()=>{
  const rows=[{Quotes:{ROWID:'3',quote_name:'Valid',quote_data:'{}'}},{Quotes:{ROWID:'2',quote_name:'Broken',quote_data:'bad'}},{Quotes:{ROWID:'1',quote_name:'__JDI_BULK_PRODUCT__catalog',quote_data:'{}'}}];
  const result=await readQuotePage(async()=>rows,{includeData:'1',limit:'3'},JSON.parse);assert.equal(result.nextCursor,null);assert.equal(result.items.length,2);assert.equal(result.items[1].quote_data,null);assert.ok(result.items[1].quote_data_error);
  const names=await readQuotePage(async sql=>{assert.ok(!sql.includes('quote_data'));return rows;},{limit:'3'},JSON.parse);assert.ok(!('quote_data' in names.items[0]));
});
test('returns a meaningful quota error without misclassifying authentication or write limits',()=>{
  const error=new Error('You have exhausted the free tier allowance for Datastore - Fetch. Please set up a payment method.');assert.equal(isDatastoreQuotaError(error),true);assert.equal(isDatastoreQuotaError(new Error('You have exhausted the free tier allowance for Datastore - Insert')),false);assert.equal(isDatastoreQuotaError(new Error('Please sign in')),false);
  const res={set(k,v){this[k]=v;return this;},status(s){this.statusCode=s;return this;},json(data){this.data=data;return this;}};sendReadError(res,error);assert.equal(res.statusCode,503);assert.equal(res.data.code,'DATASTORE_QUOTA_EXCEEDED');assert.equal(res['Retry-After'],'300');
});
