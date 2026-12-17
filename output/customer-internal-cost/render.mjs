import fs from 'node:fs/promises';
import {FileBlob,SpreadsheetFile} from 'file:///C:/Users/JDID%20Employee/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';
const wb=await SpreadsheetFile.importXlsx(await FileBlob.load('output/customer-internal-cost/live-snapshot.xlsx'));
wb.recalculate();
console.log((await wb.inspect({kind:'sheet',include:'id,name',maxChars:1000})).ndjson);
for(const [sheetName,range] of [['Summary','A1:D29'],['Cost breakdown','A1:O14'],['Process details','A1:M12'],['Assumptions','A1:F16']]){
 const preview=await wb.render({sheetName,range,scale:1,format:'png'});
 await fs.writeFile('output/customer-internal-cost/'+sheetName.replaceAll(' ','-')+'.png',new Uint8Array(await preview.arrayBuffer()));
}
console.log((await wb.inspect({kind:'region',sheetId:'Summary',range:'A16:D24',maxChars:2200,tableMaxRows:9,tableMaxCols:4})).ndjson);
