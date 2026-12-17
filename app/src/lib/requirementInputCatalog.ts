/** Generic input definitions based on the supplied workbook, Input List rows 5-75. */
export const requirementInputGroups=[
  {
    "category": "Product definition",
    "inputs": [
      {
        "code": "PRD-01",
        "title": "Internal item identifier",
        "uom": "Text",
        "scope": "Each packaging configuration"
      },
      {
        "code": "PRD-02",
        "title": "Material or formulation used by each configuration",
        "uom": "Text",
        "scope": "Each packaging configuration"
      },
      {
        "code": "PRD-03",
        "title": "Confirmed net fill weight",
        "uom": "g per unit",
        "scope": "Each packaging configuration"
      },
      {
        "code": "PRD-04",
        "title": "Make or buy basis (manufactured in-house or purchased finished)",
        "uom": "Make / Buy",
        "scope": "Each material formulation or purchased finished product"
      }
    ]
  },
  {
    "category": "Ingredients and landed product cost",
    "inputs": [
      {
        "code": "ING-01",
        "title": "Current material or finished-product cost rate",
        "uom": "$/lb",
        "scope": "Each material formulation or purchased finished product"
      },
      {
        "code": "ING-02",
        "title": "Cost-rate breakdown, inclusions and landed-cost basis",
        "uom": "Text and $/lb",
        "scope": "Each material formulation or purchased finished product"
      },
      {
        "code": "ING-03",
        "title": "Ingredient composition and weight percentages",
        "uom": "% of material weight",
        "scope": "Each material formulation or purchased finished product"
      },
      {
        "code": "ING-04",
        "title": "Ingredient or purchased finished-product price",
        "uom": "$/lb",
        "scope": "Each ingredient or purchased finished product"
      },
      {
        "code": "ING-05",
        "title": "Supplier, quote date, quote expiration and minimum order",
        "uom": "Text / date / lb",
        "scope": "Each ingredient or purchased finished product"
      },
      {
        "code": "ING-06",
        "title": "Inbound freight cost and shipment weight",
        "uom": "$ and lb",
        "scope": "Each supplier"
      },
      {
        "code": "ING-07",
        "title": "Import duty or tariff rate",
        "uom": "% of value",
        "scope": "Each imported material or finished product"
      }
    ]
  },
  {
    "category": "Yield, loss and overfill",
    "inputs": [
      {
        "code": "YLD-01",
        "title": "Target fill overage",
        "uom": "g per unit",
        "scope": "Each packaging format"
      },
      {
        "code": "YLD-02",
        "title": "Blending or processing loss",
        "uom": "%",
        "scope": "Each material formulation or purchased finished product"
      },
      {
        "code": "YLD-03",
        "title": "Filling and packaging loss",
        "uom": "%",
        "scope": "Each packaging format"
      },
      {
        "code": "YLD-04",
        "title": "Packaging component waste",
        "uom": "%",
        "scope": "Each packaging format"
      }
    ]
  },
  {
    "category": "Unit packaging components",
    "inputs": [
      {
        "code": "PKG-01",
        "title": "Primary container cost",
        "uom": "$ per each",
        "scope": "Each applicable packaging format"
      },
      {
        "code": "PKG-02",
        "title": "Closure cost",
        "uom": "$ per each",
        "scope": "Each applicable packaging format"
      },
      {
        "code": "PKG-03",
        "title": "Seal or liner cost",
        "uom": "$ per each",
        "scope": "Each applicable packaging format"
      },
      {
        "code": "PKG-04",
        "title": "Unit label costs (front, back or wrap)",
        "uom": "$ per each",
        "scope": "Each packaging configuration"
      },
      {
        "code": "PKG-05",
        "title": "Flexible packaging cost (premade packaging or film and yield per roll)",
        "uom": "$ per each, or $ per roll and count",
        "scope": "Each applicable packaging format"
      },
      {
        "code": "PKG-06",
        "title": "Other unit packaging costs",
        "uom": "$ per each",
        "scope": "Each packaging format"
      },
      {
        "code": "PKG-07",
        "title": "Component suppliers, quote dates, minimum orders and inbound freight",
        "uom": "Text / $",
        "scope": "Each component"
      }
    ]
  },
  {
    "category": "Shipping packaging and pack counts",
    "inputs": [
      {
        "code": "SHP-01",
        "title": "Shipper case cost and packing structure",
        "uom": "$ per each",
        "scope": "Each packaging format"
      },
      {
        "code": "SHP-02",
        "title": "Pallet cost",
        "uom": "$ per each",
        "scope": "Project"
      },
      {
        "code": "SHP-03",
        "title": "Pallet wrapping, protection and identification materials",
        "uom": "$ per pallet",
        "scope": "Project"
      },
      {
        "code": "SHP-04",
        "title": "Finished units per shipper case",
        "uom": "Count",
        "scope": "Each packaging format"
      },
      {
        "code": "SHP-05",
        "title": "Shipper cases per pallet (TI x HI)",
        "uom": "Count",
        "scope": "Each packaging format"
      }
    ]
  },
  {
    "category": "Packout physical specs",
    "inputs": [
      {
        "code": "DIM-01",
        "title": "Finished-unit dimensions (L x W x H)",
        "uom": "Inches",
        "scope": "Each packaging format"
      },
      {
        "code": "DIM-02",
        "title": "Finished-unit gross weight",
        "uom": "lb",
        "scope": "Each packaging format"
      },
      {
        "code": "DIM-03",
        "title": "Shipper case dimensions (L x W x H)",
        "uom": "Inches",
        "scope": "Each packaging format"
      },
      {
        "code": "DIM-04",
        "title": "Shipper case gross weight",
        "uom": "lb",
        "scope": "Each packaging format"
      },
      {
        "code": "DIM-05",
        "title": "Pallet dimensions and maximum height",
        "uom": "Inches",
        "scope": "Project"
      }
    ]
  },
  {
    "category": "Labor",
    "inputs": [
      {
        "code": "LBR-01",
        "title": "Fully burdened hourly labor rate",
        "uom": "$ per hour",
        "scope": "Project"
      },
      {
        "code": "LBR-02",
        "title": "Blending or processing time per batch and batch weight",
        "uom": "Minutes and lb",
        "scope": "Each material formulation manufactured in-house"
      },
      {
        "code": "LBR-03",
        "title": "Filling and packing throughput",
        "uom": "Units per hour",
        "scope": "Each packaging format"
      },
      {
        "code": "LBR-04",
        "title": "Production crew size",
        "uom": "People",
        "scope": "Each packaging format"
      },
      {
        "code": "LBR-05",
        "title": "Changeover and setup time per run",
        "uom": "Minutes",
        "scope": "Each packaging format"
      },
      {
        "code": "LBR-06",
        "title": "Sanitation time per run",
        "uom": "Minutes",
        "scope": "Each packaging format"
      },
      {
        "code": "LBR-07",
        "title": "Production run quantity",
        "uom": "Units",
        "scope": "Each packaging configuration"
      },
      {
        "code": "LBR-08",
        "title": "Case packing and palletization time",
        "uom": "Minutes per master case",
        "scope": "Each packaging format"
      }
    ]
  },
  {
    "category": "Receiving, QA and testing",
    "inputs": [
      {
        "code": "QA-01",
        "title": "Receiving and inspection time per inbound shipment",
        "uom": "Minutes",
        "scope": "Project"
      },
      {
        "code": "QA-02",
        "title": "Required laboratory tests and cost per test",
        "uom": "$ per test",
        "scope": "Each material formulation or purchased finished product"
      },
      {
        "code": "QA-03",
        "title": "Product weight covered by each testing lot",
        "uom": "lb",
        "scope": "Each material formulation or purchased finished product"
      },
      {
        "code": "QA-04",
        "title": "Retained sample quantity per lot",
        "uom": "Units",
        "scope": "Each material formulation or purchased finished product"
      }
    ]
  },
  {
    "category": "Manufacturing overhead and administration",
    "inputs": [
      {
        "code": "OVH-01",
        "title": "Annual manufacturing overhead pool",
        "uom": "$ per year",
        "scope": "Project"
      },
      {
        "code": "OVH-02",
        "title": "Overhead allocation basis and annual activity",
        "uom": "Hours or units per year",
        "scope": "Project"
      },
      {
        "code": "OVH-03",
        "title": "Order administration time per purchase order",
        "uom": "Minutes per PO",
        "scope": "Project"
      },
      {
        "code": "OVH-04",
        "title": "Purchase orders per year",
        "uom": "Count",
        "scope": "Project"
      }
    ]
  },
  {
    "category": "Storage and carrying cost",
    "inputs": [
      {
        "code": "STO-01",
        "title": "Storage cost per pallet per month",
        "uom": "$ per pallet per month",
        "scope": "Project"
      },
      {
        "code": "STO-02",
        "title": "Inventory holding period for materials and finished goods",
        "uom": "Months",
        "scope": "Each packaging format"
      },
      {
        "code": "STO-03",
        "title": "Annual inventory cost of capital",
        "uom": "% per year",
        "scope": "Project"
      }
    ]
  },
  {
    "category": "Retail displays (optional)",
    "inputs": [
      {
        "code": "CDU-01",
        "title": "Display packaging cost",
        "uom": "$ per display",
        "scope": "Each display configuration"
      },
      {
        "code": "CDU-02",
        "title": "Display assembly time",
        "uom": "Minutes per display",
        "scope": "Each display configuration"
      },
      {
        "code": "CDU-03",
        "title": "Finished units per display",
        "uom": "Count",
        "scope": "Each display configuration"
      },
      {
        "code": "CDU-04",
        "title": "Display and master-carton dimensions, weights, packing counts and pallet configuration",
        "uom": "Count / inches / lb / $",
        "scope": "Each display configuration"
      },
      {
        "code": "CDU-05",
        "title": "Other incremental display costs",
        "uom": "$ per display",
        "scope": "Each display configuration"
      },
      {
        "code": "CDU-06",
        "title": "Display print-plate or die charge",
        "uom": "$ one-time",
        "scope": "Each display configuration"
      }
    ]
  },
  {
    "category": "One-time development and setup costs",
    "inputs": [
      {
        "code": "ONE-01",
        "title": "Research, development, samples and sample shipping",
        "uom": "$ one-time",
        "scope": "Project"
      },
      {
        "code": "ONE-02",
        "title": "Artwork and graphic design",
        "uom": "$ one-time",
        "scope": "Project or each packaging configuration"
      },
      {
        "code": "ONE-03",
        "title": "Print plates, dies and label setup",
        "uom": "$ one-time",
        "scope": "Each packaging configuration"
      },
      {
        "code": "ONE-04",
        "title": "Product identification and barcode registration fees",
        "uom": "$ one-time",
        "scope": "Each packaging configuration"
      },
      {
        "code": "ONE-05",
        "title": "Initial regulatory or laboratory testing",
        "uom": "$ one-time",
        "scope": "Each material formulation or purchased finished product"
      },
      {
        "code": "ONE-06",
        "title": "Other one-time project administration",
        "uom": "$ one-time",
        "scope": "Project"
      }
    ]
  },
  {
    "category": "Volume",
    "inputs": [
      {
        "code": "VOL-01",
        "title": "Planning quantity",
        "uom": "Units",
        "scope": "Each packaging configuration and applicable display option"
      }
    ]
  },
  {
    "category": "Customer program costs",
    "inputs": [
      {
        "code": "PGM-01",
        "title": "New-store or new-item charges and charging basis",
        "uom": "$ and basis",
        "scope": "Project"
      },
      {
        "code": "PGM-02",
        "title": "Number of participating stores or divisions",
        "uom": "Count",
        "scope": "Project"
      },
      {
        "code": "PGM-03",
        "title": "Placement or slotting fees",
        "uom": "$ per item per store",
        "scope": "Each packaging configuration"
      },
      {
        "code": "PGM-04",
        "title": "Free-fill quantity",
        "uom": "Units per item per store",
        "scope": "Each packaging configuration"
      },
      {
        "code": "PGM-05",
        "title": "Distributor or customer item-setup and other flat fees",
        "uom": "$",
        "scope": "Project or each packaging configuration"
      },
      {
        "code": "PGM-06",
        "title": "Invoice-based deductions, promotions and allowances",
        "uom": "% of invoice",
        "scope": "Project"
      },
      {
        "code": "PGM-07",
        "title": "Expected compliance chargebacks",
        "uom": "$ or % of invoice",
        "scope": "Project"
      }
    ]
  }
] as const;
export const requirementInputCatalog=requirementInputGroups.flatMap(group=>group.inputs.map(input=>({...input,id:`catalog:${input.code}`,category:group.category})));
export type RequirementInputDefinition=typeof requirementInputCatalog[number];
