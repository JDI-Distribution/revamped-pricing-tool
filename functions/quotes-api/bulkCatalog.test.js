const {test}=require('node:test'),assert=require('node:assert/strict');
const {validateBulkProduct}=require('./bulkCatalog');
const product=()=>({sku:'SALT',name:'Salt',landedCost:'2.25',moq:'100',formats:[{id:'bag',name:'25 lb bag',pounds:'25',incrementPackages:'2'}]});
test('supports products sold by weight without packaging setup',()=>{const p=validateBulkProduct({...product(),formats:[]},'by-weight');assert.deepEqual(p.formats,[]);});
test('validates and normalizes a product without accepting extra fields',()=>{const p=validateBulkProduct({...product(),quote_name:'injected'},'product-1');assert.equal(p.landedCost,'2.25');assert.equal(p.formats[0].incrementPackages,'2');assert(!p.quote_name);assert(p.modifiedAt)});
test('rejects invalid cost, format weights, increments and unsafe IDs',()=>{for(const p of [{...product(),landedCost:-1},{...product(),formats:[{id:'bag',name:'Bag',pounds:0,incrementPackages:1}]},{...product(),formats:[{id:'bag',name:'Bag',pounds:25,incrementPackages:1.5}]}])assert.throws(()=>validateBulkProduct(p,'p'),e=>e.status===400);assert.throws(()=>validateBulkProduct(product(),"x' OR 1=1"));});
test('preserves pending costs and source metadata distinctly from confirmed zero',()=>{
  const pending=validateBulkProduct({...product(),landedCost:null,costStatus:'estimated',costNote:'Supplier quote pending'},'p');assert.equal(pending.landedCost,'');assert.equal(pending.costStatus,'estimated');assert.equal(pending.costNote,'Supplier quote pending');
  const zero=validateBulkProduct({...product(),landedCost:'0',costStatus:'confirmed'},'p');assert.equal(zero.landedCost,'0');assert.equal(zero.costStatus,'confirmed');
  assert.throws(()=>validateBulkProduct({...product(),costStatus:'approved'},'p'));
});
test('preserves nested packaging and its derived net package weight in the catalog',()=>{
  const p=product();p.formats=[{id:'case',name:'Case',pounds:'2.0625',incrementPackages:'2',structure:[{id:'unit',name:'Shaker',pounds:'0.34375',units:''},{id:'case',name:'Case',pounds:'',units:'6'}]}];
  const result=validateBulkProduct(p,'nested');assert.deepEqual(result.formats,p.formats);
  p.formats[0].structure[1].units='2.5';assert.throws(()=>validateBulkProduct(p,'nested'));
  p.formats[0].structure[1].units='6';p.formats[0].pounds='3';assert.throws(()=>validateBulkProduct(p,'nested'));
});
test('preserves database component snapshots, filters and optional inclusion without trusting arbitrary metadata',()=>{
  const p=product();p.formats[0].structure=[{id:'bag',name:'Bag',pounds:'25',units:'',category:'Packaging',subcategory:'Bags',includeCost:true,component:{id:'db-bag',itemName:'Bag',category:'Packaging',subcategory:'Bags',vendor:'Supplier',moq:'100',description:'Food grade',landedCostEa:.13,modifiedAt:'2026-11-09',untrusted:'ignore'}}];
  const f=validateBulkProduct(p,'snapshot').formats[0];assert.equal(f.structure[0].component.landedCostEa,.13);assert.equal(f.structure[0].component.id,'db-bag');assert.equal(f.structure[0].includeCost,true);assert(!('untrusted' in f.structure[0].component));
  p.formats[0].structure[0].component.landedCostEa=-1;assert.throws(()=>validateBulkProduct(p,'snapshot'));
});

test('validates fill UOM metadata and explicit unit weight without losing catalog settings',()=>{
  const p=product(),level={id:'bag',name:'Bag',pounds:'25',units:'',fillQuantity:'25',fillUom:'units',unitWeight:'16',unitWeightUom:'oz'};
  p.formats[0].structure=[level];assert.deepEqual(validateBulkProduct(p,'unit-fill').formats[0].structure[0],level);
  level.unitWeight='';assert.throws(()=>validateBulkProduct(p,'unit-fill'));
  level.unitWeight='8';assert.throws(()=>validateBulkProduct(p,'unit-fill'));
  level.fillUom='oz';level.fillQuantity='400';const saved=validateBulkProduct(p,'unit-fill').formats[0].structure[0];assert.equal(saved.fillUom,'oz');assert.equal(saved.fillQuantity,'400');
  level.fillUom='mystery';assert.throws(()=>validateBulkProduct(p,'unit-fill'));
});
