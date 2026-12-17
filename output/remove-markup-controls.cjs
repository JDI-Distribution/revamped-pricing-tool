const fs=require('fs'),ts=require('../app/node_modules/typescript');
const files=['CoPackingProcesses','PackagingStepWorkspace','DistributionSection','ProjectDetails','CoPackingDetails','SummaryTables','SectionOutputsPanel'].map(n=>'app/src/components/project/'+n+'.tsx');
for(const file of files){const source=fs.readFileSync(file,'utf8'),sf=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),ranges=[];
const tag=n=>ts.isJsxElement(n)?n.openingElement.tagName.getText(sf):ts.isJsxSelfClosingElement(n)?n.tagName.getText(sf):'';
const attrs=n=>ts.isJsxElement(n)?n.openingElement.attributes.properties:ts.isJsxSelfClosingElement(n)?n.attributes.properties:[];
const add=n=>ranges.push([n.getStart(sf),n.end]);
const markup=/markup|\bmkp\b/i;
function visit(n){
 if(ts.isJsxSelfClosingElement(n)&&['Field','NumberField','ProcessNumber'].includes(tag(n))&&attrs(n).some(a=>ts.isJsxAttribute(a)&&['label','title','field'].includes(a.name.text)&&markup.test(a.initializer?.getText(sf)||'')))add(n);
 if(ts.isJsxElement(n)&&tag(n)==='ProcessDisclosure'&&attrs(n).some(a=>a.name?.text==='title'&&a.initializer?.getText(sf).includes('Costing details')))add(n);
 if(ts.isJsxText(n)&&markup.test(n.text)){
  let parent=n.parent;
  if(['th','td'].includes(tag(parent))){if(tag(parent)==='td')while(parent.parent&&tag(parent)!=='tr')parent=parent.parent;add(parent);}
  else {while(parent.parent&&!['div','label'].includes(tag(parent)))parent=parent.parent;if(['div','label'].includes(tag(parent)))add(parent);}
 }
 if(ts.isJsxSelfClosingElement(n)&&tag(n)==='DataCell'&&/val=\{markup\}/.test(n.getText(sf)))add(n);
 if(ts.isJsxElement(n)&&tag(n)==='td'&&/fmtPct\(totalMarkupPct\)/.test(n.getText(sf)))add(n);
 ts.forEachChild(n,visit);
}visit(sf);
const selected=ranges.filter(([a,b],i)=>!ranges.some(([c,d],j)=>j!==i&&c<=a&&d>=b&&(c<a||d>b||j<i))).sort((a,b)=>b[0]-a[0]);let result=source;for(const [a,b] of selected)result=result.slice(0,a)+result.slice(b);fs.writeFileSync(file,result);console.log(file,selected.length);}
