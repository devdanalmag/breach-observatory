# Chronicle — Public Security Breach & AI Threat Observatory (2000–2026)

A responsive, institutional-grade security breach observatory that tracks, normalizes, and visualizes public security breaches from **January 2000 through the present**, comparing the **Pre-AI Baseline (2000–Oct 2022)** against the **AI Era (Nov 2022–Present)** across Crypto & Web3, Banking & Finance, Schools & Universities, Healthcare, Technology & AI Platforms, Corporate & Retail, and Government/Infrastructure.

## Live Public Data Sources (Zero Paid API Keys Required)

- **Have I Been Pwned API v3** (`https://haveibeenpwned.com/api/v3/breaches`)
- **XposedOrNot API v1** (`https://api.xposedornot.com/v1/breaches`)
- **DeFiLlama Hacks API** (`https://api.llama.fi/hacks`)
- **Ransomware.live API v2** (`https://api.ransomware.live/v2/recentvictims`)
- **CISA Known Exploited Vulnerabilities (KEV)** (`known_exploited_vulnerabilities.json`)
- **SEC EDGAR Full-Text Form 8-K Item 1.05** (`https://efts.sec.gov/LATEST/search-index`)
- **NIST NVD CVE 2.0 (AI/ML Infrastructure)** (`https://services.nvd.nist.gov/rest/json/cves/2.0`)
- **2000–2026 Verified Archival Spine** (DOJ, SEC, IC3, EuRepoC & AIID citations)

## Commands

```bash
npm install
npm run dev        # Starts Vite frontend + live ingestion API on http://localhost:5173
npm run typecheck  # TypeScript strict check
npm run test       # Vitest unit & deduplication test suite
npm run build      # Production bundle
npm start          # Serve production build + live API on http://localhost:4173
```
