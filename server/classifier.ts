import {
  GENAI_INFLECTION_DATE,
  type AiAttribution,
  type IndustrySector,
  type ThreatSpotlight,
} from '../shared/types.js';

export function stripHtml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<a\s+[^>]*>(.*?)<\/a>/gi, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&apos;|&#39;|&#039;/g, "'")
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, '—')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.(com|org|net|io|gov|edu|co|ai|xyz|finance|app|exchange)\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function parseIsoDate(raw: string | number | null | undefined): {
  date: string;
  yearMonth: string;
  year: number;
  month: number;
} | null {
  if (raw === null || raw === undefined || raw === '') return null;
  let d: Date;
  if (typeof raw === 'number') {
    const ms = raw > 1e12 ? raw : raw * 1000;
    d = new Date(ms);
  } else {
    const trimmed = String(raw).trim();
      if (/^\d{14}$/.test(trimmed)) {
        // GDELT YYYYMMDDHHMMSS format
        const iso = `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}T${trimmed.slice(8, 10)}:${trimmed.slice(10, 12)}:${trimmed.slice(12, 14)}Z`;
        d = new Date(iso);
      } else if (/^\d{4}$/.test(trimmed)) {
        d = new Date(`${trimmed}-06-15T00:00:00Z`);
      } else if (/^\d{4}-\d{2}$/.test(trimmed)) {
        d = new Date(`${trimmed}-15T00:00:00Z`);
      } else {
        d = new Date(trimmed);
      }
    }
    if (Number.isNaN(d.getTime())) return null;
    const year = d.getUTCFullYear();
    if (year < 2000 || year > 2027) return null;
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    const ym = `${year}-${String(month).padStart(2, '0')}`;
    const iso = `${ym}-${String(day).padStart(2, '0')}`;
    return { date: iso, yearMonth: ym, year, month };
  }

  export function extractXHandle(urlOrText: string): string | undefined {
    const m = urlOrText.match(/(?:twitter\.com|x\.com)\/([A-Za-z0-9_]{2,30})(?:\/|$|\?)/i);
    if (m && !['i', 'intent', 'share', 'search', 'home', 'hashtag', 'status'].includes(m[1].toLowerCase())) {
      return `@${m[1]}`;
    }
    const handleMatch = urlOrText.match(
      /\b@(zachxbt|PeckShieldAlert|SlowMist_Team|CertiKAlert|BlockSecTeam|CyversAlerts|vxunderground|citizenlab|MalwareTechBlog|SwiftOnSecurity)\b/i,
    );
    return handleMatch ? handleMatch[0] : undefined;
  }

  export function detectSpotlights(text: string, urls: string[] = []): ThreatSpotlight[] {
    const lower = `${text} ${urls.join(' ')}`.toLowerCase();
    const tags = new Set<ThreatSpotlight>();

    if (
      /\b(hardware\s+wallet|ledger|trezor|coldcard|keepkey|safe\{wallet\}|darkskippy|seed\s+phrase|mnemonic|hardware\s+implant|cryptobilis|tangem|jade\s+wallet|keystone\s+wallet|kasware)\b/.test(
        lower,
      )
    ) {
      tags.add('hardware_wallet');
    }

    if (
      /\b(iphone|ios|ipados|pegasus|nso\s+group|triangulation|blastpass|blastdoor|paragon|darksword|sparkcat|goldpickaxe|cellebrite|graykey|lockdown\s+mode|mercenary\s+spyware|webkit\s+zero-day|android\s+zero-day|baseband|yubikey|eucleak)\b/.test(
        lower,
      )
    ) {
      tags.add('iphone_mobile');
    }

    if (
      /\b(ransomware|dark\s*web|leak\s+site|extortion|lockbit|alphv|blackcat|cl0p|clop|akira|blackbasta|rhysida|play\s+ransomware|scattered\s+spider|infostealer|lumma|redline|tor\s+leak|\.onion)\b/.test(
        lower,
      )
    ) {
      tags.add('darkweb_extortion');
    }

    if (
      urls.some((u) => /(?:twitter\.com|x\.com)\//i.test(u)) ||
      /\b(zachxbt|peckshield|slowmist|certik|vx-underground|vxunderground|scamsniffer|reported\s+on\s+x)\b/.test(
        lower,
      )
    ) {
      tags.add('x_researcher');
    }

    if (/\b(deepfake|voice\s+clon|synthetic\s+video|synthetic\s+voice|ai\s+impersonat)\b/.test(lower)) {
      tags.add('deepfake');
    }

    if (/\b(autonomous\s+(ai\s+)?agent|agentic\s+(attack|intrusion|exploit)|hermes\s+agent|exploit\s+bot)\b/.test(lower)) {
      tags.add('autonomous_agent');
    }

    if (
      /\b(shadow\s+ai|chatgpt|deepseek|grok|prompt\s+injection|rag\s+vector|training\s+data\s+leak|llm\s+leak|clickhouse)\b/.test(
        lower,
      )
    ) {
      tags.add('shadow_ai');
    }

    if (
      /\b(supply[- ]chain|solarwinds|moveit|connect\s+kit|npm\s+compromise|pypi\s+malware|trojanized|hardware\s+implant)\b/.test(
        lower,
      )
    ) {
      tags.add('supply_chain');
    }

    return Array.from(tags);
  }

  export function classifySector(text: string, hint?: string): IndustrySector {
    const combined = `${hint ?? ''} ${text}`.toLowerCase();

    if (
        /\b(iphone|ios\b|ipados|pegasus|triangulation|blastpass|darksword|sparkcat|goldpickaxe|mercenary\s+spyware|mobile\s+spyware|yubikey|eucleak|cellebrite|android\s+zero-day|pixel\s+baseband|qualcomm\s+zero-day|hardware\s+implant|trezor\s+safe|ledger\s+nano)\b/.test(
          combined,
        )
      ) {
      return 'mobile_hardware';
    }

    if (
      /\b(crypto|defi|blockchain|web3|bitcoin|ethereum|solana|binance|coinbase|bybit|mt\.?\s?gox|nft|ledger|trezor|wallet|exchange|bridge hack|smart contract|token|dao|ftx|ronin|poly network|wormhole|coincheck|bitfinex|kucoin|okx|poloniex|uniswap|aave|curve|euler|mixers?|swap)\b/.test(
        combined,
      )
    ) {
      return 'crypto_web3';
    }

    if (
      /\b(university|school|college|k-12|student|campus|edtech|powerschool|blackbaud|pearson|chegg|academ|tuition|district|high school|elementary|education|faculty|alumni|scholarship|mooc|duolingo|coursera)\b/.test(
        combined,
      )
    ) {
      return 'schools_education';
    }

    if (
      /\b(bank|banking|credit union|fintech|payment|visa|mastercard|swift|equifax|capital one|jpmorgan|citigroup|ameritrade|heartland|cardsystems|insurance|financial|brokerage|loan|mortgage|payroll|credit bureau|wells fargo|hsbc|barclays|santander|paypal|stripe|robinhood|treasury|clearview|accounting|tax|audit)\b/.test(
        combined,
      )
    ) {
      return 'banking_finance';
    }

    if (
      /\b(hospital|health|medical|clinic|pharma|biotech|patient|hipaa|medicare|medicaid|dental|anthem|medibank|change healthcare|23andme|doctor|nursing|diagnostics|radiology|prescription|therapeutics|care)\b/.test(
        combined,
      )
    ) {
      return 'healthcare';
    }

    if (
      /\b(government|ministry|federal|municipal|city of|county of|state of|police|defense|military|veterans|opm|department of|parliament|agency|public sector|energy|utility|pipeline|power grid|water treatment|telecom|att|at&t|t-mobile|optus|verizon|national id|aadhaar|voter|election|embassy|customs|border)\b/.test(
        combined,
      )
    ) {
      return 'government_infra';
    }

    if (
      /\b(openai|chatgpt|anthropic|claude|deepseek|grok|hugging\s?face|nvidia|microsoft|google|meta|apple|amazon|aws|cloud|saas|software|github|gitlab|okta|snowflake|lastpass|solarwinds|adobe|yahoo|linkedin|dropbox|uber|twitter|facebook|discord|slack|atlassian|oracle|cisco|vmware|ivanti|fortinet|anyscale|langchain|ollama|ai\s+lab|llm|machine learning|generative ai|tech|cybersecurity|hosting|vpn|semiconductor|samsung)\b/.test(
        combined,
      )
    ) {
      return 'tech_ai';
    }

    return 'corporate_retail';
  }

  export function classifyAiAttribution(
    dateIso: string,
    text: string,
  ): { attribution: AiAttribution; mechanism?: string } {
    const lower = text.toLowerCase();

    const causedPatterns: Array<[RegExp, string]> = [
      [/deepfake|voice clon|synthetic video|ai[- ]impersonat|synthetic voice/, 'Deepfake Executive / Audio-Video Impersonation'],
      [/autonomous\s+(ai\s+)?agent|agentic\s+(attack|intrusion|exploit)|hermes\s+agent/, 'Autonomous AI Agent Intrusion'],
      [/llm[- ]?(assisted|powered|driven|generated|scaled)|ai[- ]?(powered|driven|assisted|enabled)\s+(phishing|ransomware|malware|extortion|fraud|attack|exploit|recon|spyware)|darksword/, 'LLM-Assisted Exploit / Reconnaissance / Extortion'],
      [/wormgpt|fraudgpt|ai\s+malware|polymorphic\s+ai|ocr\s+seed/, 'Weaponized AI / ML Malware'],
    ];

    for (const [regex, mechanism] of causedPatterns) {
      if (regex.test(lower)) {
        return { attribution: 'ai_caused_attack', mechanism };
      }
    }

    const systemPatterns: Array<[RegExp, string]> = [
      [/shadow\s+ai|pasted.*chatgpt|leaked.*into\s+(chatgpt|llm|ai)/, 'Shadow AI Enterprise Data Leakage'],
      [/prompt\s+injection|jailbreak|model\s+extraction|training\s+data\s+(leak|expos)/, 'Prompt Injection / Training Data Exposure'],
      [/(chatgpt|deepseek|grok|openai|huggingface|hugging face|anyscale|shadowray|ollama|langchain|vllm|vector\s+db|clickhouse).*(expos|leak|breach|bug|index|compromis|unsecur)/, 'Exposed AI Infrastructure / Chat Log Leak'],
      [/ai\s+(database|chatbot|platform|model|cluster|api\s+key).*(expos|leak|breach|misconfig)/, 'AI Platform Misconfiguration / Credential Leak'],
    ];

    for (const [regex, mechanism] of systemPatterns) {
      if (regex.test(lower)) {
        return { attribution: 'ai_system_exposure', mechanism };
      }
    }

    if (dateIso < GENAI_INFLECTION_DATE) {
      return { attribution: 'pre_ai' };
    }

    return { attribution: 'post_ai_traditional' };
  }

  export function inferAttackVector(text: string, fallback = 'Unauthorized Access / Data Exfiltration'): string {
    const lower = text.toLowerCase();
    if (/deepfake|voice clon|synthetic video/.test(lower)) return 'Deepfake Social Engineering';
    if (/autonomous\s+(ai\s+)?agent|agentic/.test(lower)) return 'Autonomous AI Agent Intrusion';
    if (/hardware\s+implant|darkskippy|side[- ]channel|eucleak|cold\s+boot/.test(lower)) {
      return 'Hardware Implant / Firmware Tampering';
    }
    if (/zero[- ]click|triangulation|pegasus|blastpass|darksword|mercenary\s+spyware/.test(lower)) {
      return 'Mobile Zero-Click / Spyware Chain';
    }
    if (/shadow\s+ai/.test(lower)) return 'Shadow AI Data Leakage';
    if (/prompt\s+injection/.test(lower)) return 'Prompt Injection / Agent Hijack';
    if (/bridge\s+hack|cross-chain|bridge/.test(lower)) return 'Cross-Chain Bridge Exploit';
    if (/flash\s+loan|oracle\s+manipul|reentrancy|smart\s+contract/.test(lower)) return 'Smart Contract / DeFi Exploit';
    if (/private\s+key|multisig|seed\s+phrase|hot\s+wallet|safe\{wallet\}|hardware\s+wallet/.test(lower)) {
      return 'Wallet / Key / Seed Compromise';
    }
    if (/ransomware|lockbit|alphv|blackcat|cl0p|clop|akira|play|rhysida|blackbasta|extortion|wannacry|notpetya/.test(lower)) {
      return 'Ransomware & Double Extortion';
    }
    if (/supply\s+chain|solarwinds|moveit|kaseya|connect\s+kit|third[- ]party|dependency|npm\s+compromise/.test(lower)) {
      return 'Supply-Chain Compromise';
    }
    if (/sql\s+injection|sqli/.test(lower)) return 'SQL Injection';
    if (/zero[- ]day|0-day|cve-\d{4}|rce|remote code execution|unpatched/.test(lower)) return 'Zero-Day / Software Vulnerability';
    if (/phishing|vishing|smishing|social\s+engineering|sim\s+swap|helpdesk|credential\s+stuff|infostealer|stealer\s+log/.test(lower)) {
      return 'Phishing / Social Engineering / Infostealer';
    }
    if (/misconfig|unsecured|exposed\s+(database|bucket|s3|elasticsearch|clickhouse|mongodb)|publicly\s+accessible|indexing/.test(lower)) {
      return 'Cloud / Database Misconfiguration';
    }
    if (/insider|rogue\s+employee|stolen\s+laptop|lost\s+tape|backup\s+tape/.test(lower)) return 'Insider Threat / Physical Media Loss';
    if (/skimm|pos\s+malware|point[- ]of[- ]sale|card\s+data/.test(lower)) return 'POS Malware / Card Skimming';
    if (/worm|trojan|malware|botnet|sparkcat|goldpickaxe/.test(lower)) return 'Malware / Mobile Trojan / Worm';
    if (/api\s+(abuse|scraping|bug|leak|key)/.test(lower)) return 'API Vulnerability / Key Exposure';
    return fallback;
  }

  export function inferThreatActor(text: string): string | undefined {
    const lower = text.toLowerCase();
    if (/lazarus|apt38|dprk|tradertraitor/.test(lower)) return 'Lazarus Group (DPRK)';
    if (/scattered\s+spider|octo\s+tempest|0ktapus|unc3944/.test(lower)) return 'Scattered Spider (UNC3944)';
    if (/cl0p|clop|ta505/.test(lower)) return 'Cl0p Extortion Syndicate';
    if (/lockbit/.test(lower)) return 'LockBit Ransomware';
    if (/alphv|blackcat/.test(lower)) return 'ALPHV / BlackCat';
    if (/nso\s+group|pegasus/.test(lower)) return 'NSO Group (Mercenary Spyware)';
    if (/paragon/.test(lower)) return 'Paragon Solutions (Mercenary Spyware)';
    if (/akira/.test(lower)) return 'Akira Ransomware';
    if (/black\s*basta/.test(lower)) return 'Black Basta';
    if (/midnight\s+blizzard|apt29|cozy\s+bear|nobelium/.test(lower)) return 'APT29 / Midnight Blizzard';
    if (/sandworm/.test(lower)) return 'Sandworm (GRU Unit 74455)';
    if (/lapsus\$/.test(lower)) return 'Lapsus$';
    if (/shinyhunters|unc5537/.test(lower)) return 'ShinyHunters / UNC5537';
    return undefined;
  }

  export async function fetchWithTimeout(
    url: string,
    init: RequestInit = {},
    timeoutMs = 9500,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        ...init,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }
