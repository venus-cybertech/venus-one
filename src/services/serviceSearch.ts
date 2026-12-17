/**
 * Shared strict service-title + specific-synonym search engine.
 * Searches strictly against service titles (never descriptions, division names, or generic words),
 * ranking exact/prefix title matches strictly first while still handling typos and direct synonyms.
 */

// Strictly disjoint, service-specific synonym groups (NO generic words like licence, certificate, card, store, account, class, digital).
const RELATED_CLUSTERS: string[][] = [
  ['shop', 'shopact', 'gumasta', 'dukan', 'dukaan'],
  ['passport', 'pasport', 'pasprt', 'tatkal', 'psk'],
  ['pan', 'pancard', 'taxcard', 'nsdl', 'uti'],
  ['aadhaar', 'aadhar', 'adhar', 'uid', 'uidai'],
  ['udyam', 'udayam', 'msme', 'udyog', 'ssi'],
  ['gst', 'gstin', 'itr'],
  ['driving', 'dl', 'rto', 'vahan', 'gadi', 'gaadi', 'mcwg', 'lmv', 'learner'],
  ['ccc', 'mscit', 'tally', 'hisob', 'accounting'],
  ['income', 'utpann', 'utpanna', 'aay', 'tahsildar', 'tehsil'],
  ['domicile', 'rahivasi', 'niwas', 'nationality'],
  ['caste', 'jat', 'jati', 'validity'],
  ['jeevan', 'pramaan', 'praman', 'pension', 'pensioner', 'vruddh'],
  ['banking', 'bank', 'csp', 'aeps', 'khata', 'passbook'],
  ['dsc', 'signature', 'token'],
  ['insurance', 'bima', 'lic', 'loan', 'karj', 'mudra'],
  ['cyber', 'hacking', 'ethical', 'infosec'],
  ['marketing', 'seo', 'promotion', 'branding'],
  ['laptop', 'desktop', 'cctv', 'camera', 'surveillance', 'dvr', 'nvr', 'printer', 'ups'],
  ['paramedical', 'healthcare', 'medical', 'clinic', 'hospital', 'arogya'],
  ['website', 'webpage', 'graphic', 'logo', 'brochure'],
  ['property', 'properties', 'flat', 'ghar', 'plot', 'rent', 'rental', 'bhade', 'lease'],
  ['birth', 'janma'],
  ['death', 'mrutyu'],
  ['marriage', 'vivah', 'lagna'],
  ['ration', 'reshan'],
];

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'for',
  'of',
  'in',
  'to',
  'with',
  'new',
  'old',
  'card',
  'act',
  'service',
  'services',
  'application',
  'assistance',
  'certificate',
  'certificates',
  'licence',
  'license',
  'registration',
  'renewal',
  'correction',
  'online',
  'portal',
]);

export function tokenizeSearchText(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (Math.abs(alen - blen) > 2) return 99;
  const prev = new Array<number>(blen + 1);
  const curr = new Array<number>(blen + 1);
  for (let j = 0; j <= blen; j++) prev[j] = j;
  for (let i = 1; i <= alen; i++) {
    curr[0] = i;
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= blen; j++) prev[j] = curr[j];
  }
  return prev[blen];
}

function tokenMatchesWord(queryToken: string, candidateWord: string): boolean {
  if (!queryToken || !candidateWord) return false;
  if (candidateWord === queryToken) return true;
  if (candidateWord.startsWith(queryToken)) return true;
  if (queryToken.length >= 4 && candidateWord.includes(queryToken)) return true;
  if (queryToken.length >= 4 && queryToken.includes(candidateWord) && candidateWord.length >= 4) {
    return true;
  }
  if (queryToken.length >= 4 && candidateWord.length >= 4) {
    const maxDist = queryToken.length >= 7 ? 2 : 1;
    if (editDistance(queryToken, candidateWord) <= maxDist) {
      return true;
    }
  }
  return false;
}

/**
 * Computes a relevance score (>= 0 means match, -1 means no match)
 * strictly against the service TITLE.
 * Direct/prefix title matches always outrank synonym/related matches.
 */
export function scoreHeadlineMatch(
  title: string,
  query: string,
  extraTitleVariants: string[] = []
): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const cleanTitle = title.trim().toLowerCase();
  const variantsClean = extraTitleVariants.map((x) => x.trim().toLowerCase()).filter(Boolean);

  if (!cleanTitle && variantsClean.length === 0) return -1;

  // 1. Direct phrase match in the primary service title (highest priority)
  if (cleanTitle === q) return 20000;
  if (cleanTitle.startsWith(q)) return 15000;
  if (q.length >= 4 && cleanTitle.includes(q)) return 10000;

  const allTitleTokens = tokenizeSearchText(cleanTitle);
  const meaningfulTitleTokens = allTitleTokens.filter((w) => !STOP_WORDS.has(w));
  const titleWords = meaningfulTitleTokens.length > 0 ? meaningfulTitleTokens : allTitleTokens;

  const queryTokensRaw = tokenizeSearchText(q);
  const queryTokensFiltered = queryTokensRaw.filter((t) => !STOP_WORDS.has(t));
  const rawTokens = queryTokensFiltered.length > 0 ? queryTokensFiltered : queryTokensRaw;
  if (rawTokens.length === 0) return 0;

  // Optional secondary title variants (e.g., Marathi title)
  const variantWords = tokenizeSearchText(variantsClean.join(' ')).filter(
    (w) => !STOP_WORDS.has(w)
  );

  // Build specific synonym pool triggered ONLY by actual title words
  const relatedWords = new Set<string>();
  for (const tWord of titleWords) {
    for (const cluster of RELATED_CLUSTERS) {
      if (cluster.some((cWord) => cWord === tWord)) {
        for (const rel of cluster) {
          relatedWords.add(rel);
        }
      }
    }
  }
  const relatedList = Array.from(relatedWords);

  let totalScore = 0;

  for (const qTok of rawTokens) {
    // Tier A: Exact word match in service title
    if (allTitleTokens.some((tw) => tw === qTok)) {
      totalScore += 5000;
      continue;
    }

    // Tier B: Word prefix match in service title
    if (allTitleTokens.some((tw) => tw.startsWith(qTok))) {
      totalScore += 4000;
      continue;
    }

    // Tier C: Mid-word substring match inside meaningful title word (min length 4)
    if (qTok.length >= 4 && titleWords.some((tw) => tw.includes(qTok))) {
      totalScore += 3000;
      continue;
    }

    // Tier D: Light typo tolerance against service title words
    if (titleWords.some((tw) => tokenMatchesWord(qTok, tw))) {
      totalScore += 1500;
      continue;
    }

    // Tier E: Direct match in alternate title variant
    if (variantWords.some((vw) => vw === qTok || vw.startsWith(qTok))) {
      totalScore += 800;
      continue;
    }

    // Tier F: Specific synonym match for a title word
    if (relatedList.some((rw) => tokenMatchesWord(qTok, rw))) {
      totalScore += 300;
      continue;
    }

    return -1;
  }

  return totalScore;
}

export function matchesServiceHeadline(
  title: string,
  query: string,
  extraTitleVariants: string[] = []
): boolean {
  return scoreHeadlineMatch(title, query, extraTitleVariants) >= 0;
}
