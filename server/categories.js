// Transaction categorization based on place of purchase.
// Each category lists keywords; the first category whose keyword appears in the
// location name (case-insensitive) wins. Order matters: more specific first.
export const CATEGORY_RULES = [
  { category: "groceries", keywords: ["grocery", "market", "safeway", "kroger", "trader joe", "whole foods", "aldi", "fry's", "albertsons", "costco", "sprouts", "supermarket"] },
  { category: "dining", keywords: ["coffee", "cafe", "café", "starbucks", "restaurant", "pizza", "burger", "grill", "diner", "taco", "chipotle", "mcdonald", "subway", "bakery", "bar & ", "pub", "sushi", "kitchen"] },
  { category: "gas", keywords: ["gas", "fuel", "shell", "chevron", "exxon", "circle k", "arco", "76 station", "maverik"] },
  { category: "transportation", keywords: ["uber", "lyft", "transit", "parking", "airline", "airlines", "amtrak", "taxi", "toll"] },
  { category: "entertainment", keywords: ["cinema", "theater", "theatre", "movie", "netflix", "spotify", "hulu", "steam", "concert", "bowling", "arcade", "ticket"] },
  { category: "utilities", keywords: ["electric", "power", "water", "utility", "utilities", "internet", "comcast", "verizon", "at&t", "t-mobile"] },
  { category: "housing", keywords: ["rent", "apartment", "mortgage", "property", "leasing"] },
  { category: "health", keywords: ["pharmacy", "cvs", "walgreens", "clinic", "hospital", "dental", "medical", "gym", "fitness"] },
  { category: "shopping", keywords: ["amazon", "target", "walmart", "best buy", "mall", "store", "shop", "outlet", "clothing", "home depot", "lowe's"] },
];

export const CATEGORIES = [...CATEGORY_RULES.map((rule) => rule.category), "transfer", "income", "other"];

// Return a category for a place of purchase, or "other" when nothing matches.
export function categorizeLocation(location) {
  const name = String(location ?? "").toLowerCase();
  if (!name.trim()) return "other";
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((keyword) => name.includes(keyword))) {
      return rule.category;
    }
  }
  return "other";
}

// Resolve the category for a transaction row. A category stored in the database
// wins; otherwise transfers/deposits get a fixed category and purchases are
// categorized from their place of purchase.
export function categorizeTransaction(transaction) {
  if (transaction.category) return String(transaction.category).toLowerCase();
  if (transaction.transaction_type === "transfer") return "transfer";
  if (transaction.transaction_type === "deposit") return "income";
  return categorizeLocation(transaction.location_of_purchase);
}
