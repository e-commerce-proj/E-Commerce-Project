/* ==========================================================================
   smart-search.js – Smart product search (Lab 9, extended for Part F)

   How it works:
     1. RULES read the query: price limits ("under 100", "between 50 and 200"),
        "in stock" / "available", and category words ("calculator", "textbook").
     2. The DATABASE does the filtering: price, stock, category and keywords
        are sent to Supabase as query filters (.lte, .gte, .gt, .in, .ilike),
        so results always come from the product table (not a hard-coded array).
     3. SCORING ranks the rows like Lab 9: each keyword found in the name,
        description or category adds points; best matches first.

   It is rule-based, not real AI: it only understands the patterns coded
   below. "cheap" or synonyms like "notebook computer" will not work – see
   the reflection in README.md.
   ========================================================================== */

const STOP_WORDS = new Set([
    "the", "and", "for", "with", "that", "this", "want", "need", "looking",
    "find", "show", "some", "any", "aed", "dhs", "dirham", "dirhams", "price",
    "priced", "cost", "costs", "item", "items", "product", "products", "please"
]);

// "calculators" → "calculator", "pens" → "pen" (very small stemmer)
function stem(word) {
    if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
    if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
    return word;
}

/* --------------------------------------------------------------------------
   Step 1 – understand the query
   -------------------------------------------------------------------------- */
function parseSmartQuery(query, categories) {
    let text = " " + query.toLowerCase() + " ";
    const result = {
        minPrice: null,
        maxPrice: null,
        inStock: false,
        categories: [],     // [{ category_id, category_name }]
        categoryWords: [],  // the words that picked a category (used for ranking)
        keywords: []
    };
    const NUM = "(?:aed\\s*)?(\\d+(?:\\.\\d+)?)";

    // "between 50 and 200", "from 50 to 200", "50-200", "50 to 200"
    const range = text.match(new RegExp(`(?:between|from)?\\s*${NUM}\\s*(?:and|to|-)\\s*${NUM}`));
    if (range) {
        const a = Number(range[1]), b = Number(range[2]);
        result.minPrice = Math.min(a, b);
        result.maxPrice = Math.max(a, b);
        text = text.replace(range[0], " ");
    }

    // "under 100", "below 100", "less than 100", "max 100", "up to 100", "<100"
    const max = text.match(new RegExp(`(?:under|below|less than|cheaper than|max(?:imum)?|up to|<)\\s*${NUM}`));
    if (max) {
        result.maxPrice = Number(max[1]);
        text = text.replace(max[0], " ");
    }

    // "over 50", "above 50", "more than 50", "at least 50", "min 50", ">50"
    const min = text.match(new RegExp(`(?:over|above|more than|at least|min(?:imum)?|>)\\s*${NUM}`));
    if (min) {
        result.minPrice = Number(min[1]);
        text = text.replace(min[0], " ");
    }

    // "in stock", "in-stock", "available"
    if (/\b(in[\s-]?stock|available)\b/.test(text)) {
        result.inStock = true;
        text = text.replace(/\b(in[\s-]?stock|available)\b/g, " ");
    }

    // Remaining words (Lab 9: drop words of 2 letters or less = simple stop-word removal)
    const words = text
        .split(/[^a-z0-9]+/)
        .filter(w => w.length > 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

    // Category words: compare with the words in each category name from the database
    for (const word of words) {
        const s = stem(word);
        const match = categories.find(cat =>
            cat.category_name.toLowerCase()
                .split(/[^a-z]+/)
                .filter(t => t.length > 3 && t !== "university")
                .some(t => stem(t) === s)
        );
        if (match) {
            if (!result.categories.includes(match)) result.categories.push(match);
            if (!result.categoryWords.includes(s)) result.categoryWords.push(s);
        } else {
            result.keywords.push(s);
        }
    }

    result.keywords = [...new Set(result.keywords)];
    return result;
}

/* --------------------------------------------------------------------------
   Step 2 – ask the database (REST API with filters)
   -------------------------------------------------------------------------- */
async function fetchSmartCandidates(parsed) {
    let query = supabaseClient
        .from("product")
        .select("*, category(category_name)");

    if (parsed.minPrice !== null) query = query.gte("price", parsed.minPrice);
    if (parsed.maxPrice !== null) query = query.lte("price", parsed.maxPrice);
    if (parsed.inStock) query = query.gt("stock", 0);
    if (parsed.categories.length) {
        query = query.in("category_id", parsed.categories.map(c => c.category_id));
    }

    // Keywords: a product must contain AT LEAST ONE keyword in its name or description.
    // (keywords are only letters/digits, so they are safe inside the filter string)
    if (parsed.keywords.length) {
        const conditions = parsed.keywords
            .flatMap(w => [`name.ilike.%${w}%`, `description.ilike.%${w}%`])
            .join(",");
        query = query.or(conditions);
    }

    return query.order("price", { ascending: true }).limit(100);
}

/* --------------------------------------------------------------------------
   Step 3 – score and rank (Lab 9, Part A)
   -------------------------------------------------------------------------- */
// The main noun of a product name is usually its last real word:
// "Lenovo IdeaPad Student Laptop 15"" → laptop, "Laptop Backpack 15.6"" → backpack,
// "A4 Spiral Notebook (Pack of 3)" → notebook, "University Hoodie – Navy" → hoodie
function mainNoun(name) {
    const words = name.toLowerCase()
        .replace(/\(.*?\)/g, " ")          // drop "(Pack of 3)", "(4th Ed.)"
        .replace(/\s[–—-]\s.*$/, " ")      // drop " – Navy"
        .split(/[^a-z0-9]+/)
        .filter(w => w.length > 2 && !/\d/.test(w));
    return stem(words[words.length - 1] || "");
}

function scoreProduct(product, keywords) {
    const name = product.name.toLowerCase();
    const description = (product.description || "").toLowerCase();
    const category = (product.category?.category_name || "").toLowerCase();
    const noun = mainNoun(product.name);

    const descriptionStart = description.split(/\s+/).slice(0, 3).join(" ");
    const wholeWord = (text, word) => new RegExp(`\\b${word}(s|es)?\\b`).test(text);

    let score = 0;
    let matched = 0;
    keywords.forEach(word => {
        let hit = false;
        if (word === noun) score += 2;      // the product IS this thing, not just related to it
        if (wholeWord(name, word)) { score += 3; hit = true; }          // "pen" in "Gel Pen Set"
        else if (name.includes(word)) { score += 1; hit = true; }      // "pen" inside "Pencil"
        if (description.includes(word)) { score += 1; hit = true; }
        if (descriptionStart.includes(word)) score += 1;               // "Lightweight laptop with…"
        if (category.includes(word)) { score += 1; hit = true; }
        if (hit) matched++;
    });
    // Bonus when ALL keywords are found ("multiple keywords" search)
    if (keywords.length > 1 && matched === keywords.length) score += 2;
    return score;
}

async function smartSearch(query, categories) {
    const parsed = parseSmartQuery(query, categories);
    const { data, error } = await fetchSmartCandidates(parsed);
    if (error) return { parsed, error, results: [] };

    // Keywords decide which products are shown (score > 0) and how they rank.
    // Category words ("laptop", "calculator") already filtered the category in the
    // database; here they only push the products that ARE that thing to the top,
    // so "laptop under 3000" lists the laptop before the mouse and the backpack.
    const results = data
        .map(p => ({
            product: p,
            keywordScore: parsed.keywords.length ? scoreProduct(p, parsed.keywords) : 0,
            categoryScore: scoreProduct(p, parsed.categoryWords)
        }))
        .filter(r => !parsed.keywords.length || r.keywordScore > 0)
        .sort((a, b) =>
            (b.keywordScore + b.categoryScore) - (a.keywordScore + a.categoryScore) ||
            a.product.price - b.product.price)
        .map(r => r.product);

    return { parsed, error: null, results };
}

// Chips that show what the search understood – useful in the demo.
function describeParsedQuery(parsed) {
    const chips = [];
    if (parsed.minPrice !== null && parsed.maxPrice !== null) {
        chips.push(`<span class="chip">Price ${formatAED(parsed.minPrice)} – ${formatAED(parsed.maxPrice)}</span>`);
    } else if (parsed.maxPrice !== null) {
        chips.push(`<span class="chip">Max ${formatAED(parsed.maxPrice)}</span>`);
    } else if (parsed.minPrice !== null) {
        chips.push(`<span class="chip">Min ${formatAED(parsed.minPrice)}</span>`);
    }
    if (parsed.inStock) chips.push(`<span class="chip">In stock only</span>`);
    parsed.categories.forEach(c =>
        chips.push(`<span class="chip">Category: ${escapeHtml(c.category_name)}</span>`));
    parsed.keywords.forEach(k =>
        chips.push(`<span class="chip amber">“${escapeHtml(k)}”</span>`));
    return chips.length
        ? `<span class="muted">Understood as:</span> ${chips.join("")}`
        : `<span class="muted">No filters recognised – showing everything.</span>`;
}
