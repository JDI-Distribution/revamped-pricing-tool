import {createContext,useContext} from "react";
import type {BulkLine,BulkQuantityUnit} from "@/lib/bulkPricing";
import {bulkUomView} from "@/lib/bulkUom";
export const BulkUomContext=createContext<BulkQuantityUnit>("lb");
export const useBulkUom=(line:BulkLine)=>bulkUomView(line,useContext(BulkUomContext));

export const useBulkFallbackUom=()=>useContext(BulkUomContext);
