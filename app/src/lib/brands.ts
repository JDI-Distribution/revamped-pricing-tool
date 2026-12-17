export const BRANDS = [
  { id: "jdi",         label: "JDI Distribution", accent: "#e8473f", phone: "+1 (877) 355 - 0695", email: "sales@jdidistribution.com", address1: "1967 Essex Ct", address2: "Redlands, CA 92373" },
  { id: "brewglitter", label: "Brew Glitter",      accent: "#c0932b", phone: "+1 (877) 316 - 5913", email: "sales@brewglitter.com",    address1: "1967 Essex Ct", address2: "Redlands, CA 92373" },
  { id: "bakell",      label: "Bakell",            accent: "#d6a431", phone: "+1 (800) 292 - 2137", email: "sales@bakell.com",         address1: "1967 Essex Ct", address2: "Redlands, CA 92373" },
  { id: "pfg",         label: "Pro Foods Group",   accent: "#16aa54", phone: "+1 (833) 434 - 2549", email: "sales@profoods.com",       address1: "1967 Essex Ct", address2: "Redlands, CA 92373" },
] as const;

export type BrandId = typeof BRANDS[number]["id"];

export const resolveBrand = (id?: string) => BRANDS.find(brand => brand.id === id) || BRANDS[0];
