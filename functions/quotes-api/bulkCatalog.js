"use strict";
const BULK_PRODUCT_PREFIX = "__JDI_BULK_PRODUCT__";
function validateBulkProduct(value, id) {
  const fail = message => { const error = new Error(message); error.status = 400; throw error; };
  const text = (input, field, max = 160) => {
    if (typeof input !== "string" || !input.trim() || input.length > max || /[\x00-\x1f]/.test(input)) fail(`Enter a valid ${field}.`);
    return input.trim();
  };
  const numeric = (input, field, min = 0) => {
    if ((typeof input !== "string" && typeof input !== "number") || String(input).trim() === "" || !Number.isFinite(Number(input)) || Number(input) < min || Number(input) > 1e10) fail(`Enter a valid ${field}.`);
    return String(Number(input));
  };
  const optionalText=(input,field,max=2000)=>{
    if(input===undefined)return undefined;
    if(typeof input!=="string"||input.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(input))fail(`Enter a valid ${field}.`);
    return input;
  };
  if (!/^[a-z0-9-]{1,80}$/i.test(id)) fail("Invalid product ID.");
  if (!value || !Array.isArray(value.formats) || value.formats.length > 30) fail("Use up to 30 optional packaging formats.");
  const formats = value.formats.map(format => {
    if (!format) fail("Invalid packaging format.");
    const incrementPackages = numeric(format.incrementPackages, "package increment", 1);
    if (!Number.isInteger(Number(incrementPackages))) fail("Package increments must be whole numbers.");
    let structure;
    let pounds=numeric(format.pounds,"package weight",0.000001);
    if(format.structure!==undefined){
      if(!Array.isArray(format.structure)||!format.structure.length||format.structure.length>12)fail("Use between 1 and 12 packaging levels.");
      let weight=0;
      structure=format.structure.map((level,index)=>{
        if(!level)fail("Invalid packaging level.");
        const units=index===0?"":numeric(level.units,"units from the previous packaging level",1);
        if(index>0&&!Number.isInteger(Number(units)))fail("Packaging container counts must be whole numbers.");
        let fill={};
        if(index===0&&level.fillUom!==undefined){
          const factors={lb:453.592,oz:28.3495,g:1,kg:1000};
          if(![...Object.keys(factors),"units"].includes(level.fillUom))fail("Choose a valid net fill UOM.");
          fill={fillUom:level.fillUom,fillQuantity:numeric(level.fillQuantity,"net fill quantity",0.000001)};
          let expected;
          if(level.fillUom==="units"){
            if(!Object.hasOwn(factors,level.unitWeightUom))fail("Choose a weight UOM per fill unit.");
            fill.unitWeight=numeric(level.unitWeight,"net weight per fill unit",0.000001);fill.unitWeightUom=level.unitWeightUom;
            expected=Number(fill.fillQuantity)*Number(fill.unitWeight)*factors[fill.unitWeightUom]/factors.lb;
          }else expected=Number(fill.fillQuantity)*factors[fill.fillUom]/factors.lb;
          if(!Number.isFinite(expected)||Math.abs(Number(level.pounds)-expected)>Math.max(1e-10,Math.abs(expected)*1e-12))fail("Net pounds must match the entered fill quantity and UOM.");
        }
        const innerPounds=index===0?numeric(level.pounds,"net product weight",0.000001):"";
        weight=index===0?Number(innerPounds):weight*Number(units);
        if(!Number.isFinite(weight)||weight>1e10)fail("Packaging weight is too large.");
        const category=optionalText(level.category,"packaging category",160),subcategory=optionalText(level.subcategory,"packaging subcategory",160);
        if(level.includeCost!==undefined&&typeof level.includeCost!=="boolean")fail("Invalid packaging cost inclusion.");
        let component;
        if(level.component!==undefined){
          const c=level.component;if(!c||typeof c!=="object")fail("Invalid packaging component.");
          component={id:text(c.id,"component ID",80),itemName:text(c.itemName,"component name",255),category:optionalText(c.category,"component category",160)??"",subcategory:optionalText(c.subcategory,"component subcategory",160)??"",vendor:optionalText(c.vendor,"component vendor",255)??"",moq:optionalText(c.moq,"supplier minimum",1000)??"",description:optionalText(c.description,"component description",8000)??"",landedCostEa:Number(numeric(c.landedCostEa,"component cost")),...(c.modifiedAt!==undefined?{modifiedAt:optionalText(c.modifiedAt,"component source date",80)}:{})};
        }
        return {id:text(level.id,"packaging level ID",80),name:text(level.name,"packaging level name",255),pounds:innerPounds,units,...fill,...(category!==undefined?{category}:{}),...(subcategory!==undefined?{subcategory}:{}),...(component?{component}:{}),...(level.includeCost!==undefined?{includeCost:level.includeCost}:{})};
      });
      if(new Set(structure.map(level=>level.id)).size!==structure.length)fail("Packaging level IDs must be unique.");
      if(Math.abs(Number(pounds)-weight)>Math.max(1e-10,Math.abs(weight)*1e-12))fail("Package weight must match the final packaging level.");
      pounds=String(weight);
    }
    return { id: text(format.id, "format ID", 80), name: text(format.name, "packaging name"), pounds, incrementPackages,...(structure?{structure}:{}) };
  });
  if (new Set(formats.map(format => format.id)).size !== formats.length) fail("Packaging formats must have unique IDs.");
  const landedCost = value.landedCost === null || typeof value.landedCost === "string" && value.landedCost.trim() === "" ? "" : numeric(value.landedCost, "landed cost");
  if (value.costStatus !== undefined && !["estimated", "confirmed"].includes(value.costStatus)) fail("Choose Estimated or Confirmed for the cost status.");
  if (value.costNote !== undefined && (typeof value.costNote !== "string" || value.costNote.length > 2000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value.costNote))) fail("Use a source/note of up to 2,000 characters.");
  return { id, sku: text(value.sku, "SKU"), name: text(value.name, "product name"), landedCost, ...(value.costStatus !== undefined ? {costStatus:value.costStatus} : {}), ...(value.costNote !== undefined ? {costNote:value.costNote} : {}), moq: numeric(value.moq, "order minimum"), formats, modifiedAt: new Date().toISOString() };
}
module.exports = { BULK_PRODUCT_PREFIX, validateBulkProduct };
