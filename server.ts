import express from 'express';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Email extraction filters (avoid assets, tracking, placeholders)
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]{2,64}@[a-zA-Z0-9.-]{2,120}\.[a-zA-Z]{2,12}/g;
const IGNORED_DOMAINS = [
  'example.com',
  'example.fr',
  'example.org',
  'sentry.io',
  'sentry-next.wixpress.com',
  'wixpress.com',
  'wix.com',
  'squarespace.com',
  'wordpress.com',
  'wordpress.org',
  'shopify.com',
  'cloudflare.com',
  'googleapis.com',
  'google.com',
  'gstatic.com',
  'schema.org',
  'w3.org',
  'gravatar.com',
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'linkedin.com',
  'domain.com',
  'email.com',
  'yoursite.com',
  'monsite.fr',
  'nomdedomaine.fr',
];
const IGNORED_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.css', '.js', '.woff', '.woff2', '.ttf', '.ico', '.pdf'];

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd')) return true;
    if (norm.startsWith('fe80') || norm.startsWith('ff')) return true;
    if (norm.startsWith('::ffff:')) {
      const mapped = norm.replace('::ffff:', '');
      if (net.isIPv4(mapped)) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

async function validatePublicUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return null;
  }

  // Literal IP check
  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host) ? null : parsed;
  }

  // DNS resolution check to prevent SSRF via private IP / rebinding
  try {
    const records = await dns.lookup(host, { all: true, verbatim: false });
    if (!records || records.length === 0) return null;
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

async function fetchPageHtml(urlStr: string, maxRedirects = 2): Promise<{ html: string; finalUrl: string } | null> {
  let current = urlStr;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = await validatePublicUrl(current);
    if (!validated) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'VTC-PROSPECT-ContactLookup/1.0 (+https://vtc-prospect.local)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.5',
        },
      });
      clearTimeout(timer);

      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) return null;
        current = new URL(loc, validated).toString();
        continue;
      }

      if (!resp.ok) return null;
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('text/plain')) {
        return null;
      }

      // Cap body size to 400KB
      const reader = resp.body?.getReader();
      if (!reader) return null;
      const chunks: Uint8Array[] = [];
      let total = 0;
      const maxBytes = 400_000;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          chunks.push(value);
          if (total >= maxBytes) {
            await reader.cancel();
            break;
          }
        }
      }
      const decoder = new TextDecoder('utf-8', { fatal: false });
      const html = decoder.decode(Buffer.concat(chunks));
      return { html, finalUrl: validated.toString() };
    } catch {
      clearTimeout(timer);
      return null;
    }
  }
  return null;
}

function extractEmailsFromHtml(html: string, siteHostname: string): string[] {
  // Decode simple HTML entities used in obfuscated mailto links
  const cleaned = html
    .replace(/&#64;|&commat;/gi, '@')
    .replace(/&#46;|&period;/gi, '.')
    .replace(/\[at\]|\(at\)/gi, '@')
    .replace(/\[dot\]|\(dot\)/gi, '.');

  const mailtoMatches: string[] = [];
  const mailtoRegex = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12})/gi;
  let m: RegExpExecArray | null;
  while ((m = mailtoRegex.exec(cleaned)) !== null) {
    mailtoMatches.push(m[1].toLowerCase());
  }

  const rawMatches = cleaned.match(EMAIL_REGEX) || [];
  const all = [...mailtoMatches, ...rawMatches.map((e) => e.toLowerCase())];

  const baseDomain = siteHostname.replace(/^www\./i, '').toLowerCase();
  const seen = new Set<string>();
  const filtered: string[] = [];

  for (const email of all) {
    if (seen.has(email)) continue;
    if (email.length > 80 || email.length < 6) continue;
    if (IGNORED_EXTS.some((ext) => email.endsWith(ext))) continue;
    const atIdx = email.indexOf('@');
    if (atIdx < 1) continue;
    const local = email.slice(0, atIdx);
    const domain = email.slice(atIdx + 1);
    if (local.includes('..') || domain.includes('..')) continue;
    if (/^\d+x\d+/.test(local)) continue;
    if (IGNORED_DOMAINS.some((ig) => domain === ig || domain.endsWith(`.${ig}`))) continue;
    if (['noreply', 'no-reply', 'donotreply', 'privacy', 'dpo', 'webmaster', 'postmaster'].some((bad) => local === bad)) {
      continue;
    }
    seen.add(email);
    filtered.push(email);
  }

  // Prioritize emails matching site domain & business prefixes
  const score = (e: string): number => {
    let s = 0;
    const [local, domain] = e.split('@');
    if (domain && (domain === baseDomain || domain.endsWith(`.${baseDomain}`))) s += 10;
    if (/^(conciergerie|reservation|reservations|reception|contact|direction|commercial|events|evenements|info|bonjour|hello|accueil|seminaires)/.test(local)) {
      s += 5;
    }
    return s;
  };

  return filtered.sort((a, b) => score(b) - score(a)).slice(0, 3);
}

function findContactLinks(html: string, baseUrl: string): string[] {
  const candidates: string[] = [];
  const hrefRegex = /href=["']([^"'#]+)["']/gi;
  let m: RegExpExecArray | null;
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    return [];
  }
  const seen = new Set<string>();
  while ((m = hrefRegex.exec(html)) !== null) {
    const raw = m[1].trim();
    if (!/(contact|mentions|legal|acces|infos|reservation|conciergerie)/i.test(raw)) continue;
    try {
      const resolved = new URL(raw, base);
      if (resolved.hostname !== base.hostname) continue;
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
      if (resolved.pathname === base.pathname) continue;
      const key = resolved.toString();
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(key);
      }
    } catch {
      // ignore invalid href
    }
    if (candidates.length >= 2) break;
  }
  return candidates;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  // Digital Asset Links for Android Trusted Web Activity (Google Play)
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const pkg = (process.env.ANDROID_PACKAGE_NAME || 'fr.vtcprospect.app').trim();
    const rawFingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');

    if (rawFingerprints.length > 0) {
      return res.json([
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: pkg,
            sha256_cert_fingerprints: rawFingerprints,
          },
        },
      ]);
    }

    const templatePaths = [
      path.resolve(__dirname, 'dist/.well-known/assetlinks.json'),
      path.resolve(__dirname, 'public/.well-known/assetlinks.json'),
    ];
    for (const filePath of templatePaths) {
      if (fs.existsSync(filePath)) {
        return res.sendFile(filePath);
      }
    }

    return res.json([]);
  });

  // Standalone crawlable French privacy policy page required by Google Play Console
  const PRIVACY_HTML = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Politique de confidentialité — VTC-PROSPECT</title>
  <meta name="description" content="Politique de confidentialité et gestion des données personnelles de l’application VTC-PROSPECT." />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #030A18; color: #E2E8F0; line-height: 1.65; }
    main { max-width: 780px; margin: 0 auto; padding: 40px 20px 64px; }
    header { border-bottom: 1px solid rgba(56, 189, 248, 0.25); padding-bottom: 20px; margin-bottom: 28px; }
    h1 { margin: 0; font-size: 28px; color: #FFFFFF; }
    .meta { margin-top: 8px; color: #94A3B8; font-size: 14px; }
    h2 { margin-top: 32px; font-size: 19px; color: #00D4FF; }
    p, li { font-size: 15px; color: #CBD5E1; }
    ul { padding-left: 20px; }
    li { margin-bottom: 8px; }
    .card { background: #061329; border: 1px solid rgba(56, 189, 248, 0.22); border-radius: 12px; padding: 18px 20px; margin-top: 16px; }
    a { color: #38BDF8; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .back { display: inline-block; margin-top: 28px; padding: 10px 16px; border-radius: 8px; background: #0B2245; border: 1px solid rgba(0, 212, 255, 0.35); color: #E0F2FE; font-weight: 600; font-size: 14px; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>Politique de confidentialité — VTC-PROSPECT</h1>
      <p class="meta">Dernière mise à jour : 27 décembre 2026 · Contact : <a href="mailto:vtcpilotlive@gmail.com">vtcpilotlive@gmail.com</a></p>
    </header>

    <div class="card">
      <strong>En résumé :</strong> VTC-PROSPECT est une application autonome de prospection commerciale B2B conçue pour les chauffeurs VTC. <strong>Toutes vos données commerciales sont stockées uniquement en local sur votre appareil.</strong> Nous ne créons aucun compte utilisateur, ne vendons aucune donnée et n’utilisons aucun traceur publicitaire.
    </div>

    <h2>1. Données stockées localement</h2>
    <p>Les informations que vous saisissez dans l’application (fiches prospects, notes, historique des échanges, rappels de relance, profil chauffeur, logo, QR code et modèles de messages) sont enregistrées exclusivement dans le stockage local de votre navigateur ou appareil (<code>localStorage</code>). L’éditeur n’y a pas accès.</p>

    <h2>2. Services réseau optionnels</h2>
    <p>Certaines fonctionnalités lancées volontairement par l’utilisateur effectuent des requêtes techniques vers des services externes sans créer de profil personnel :</p>
    <ul>
      <li><strong>Carte &amp; recherche d’adresses (« Autour de moi »)</strong> : appel aux services publics OpenStreetMap / Overpass API et à la Base Adresse Nationale (api-adresse.data.gouv.fr).</li>
      <li><strong>Annuaire officiel des entreprises</strong> : interrogation de l’API publique de l’État français (<code>recherche-entreprises.api.gouv.fr</code>) pour consulter des données publiques d’entreprises (raison sociale, adresse, date de création, SIREN/SIRET).</li>
      <li><strong>Recherche d’adresse email professionnelle</strong> : uniquement lorsque vous cliquez sur le bouton dédié, le serveur analyse les pages publiques du site officiel du prospect indiqué afin d’extraire une adresse de contact B2B publique. Aucune donnée n’est conservée après la réponse.</li>
      <li><strong>Géolocalisation</strong> : si vous l’autorisez dans « Autour de moi », votre position sert uniquement à centrer la carte localement et n’est jamais enregistrée sur un serveur.</li>
    </ul>

    <h2>3. Absence de publicité et de revente</h2>
    <p>VTC-PROSPECT n’intègre aucune régie publicitaire, aucun SDK d’analyse tiers et ne partage ni ne revend aucune donnée à des tiers.</p>

    <h2>4. Responsabilité RGPD de l’utilisateur</h2>
    <p>L’utilisateur reste responsable du respect du RGPD dans sa prospection B2B : collecte loyale de coordonnées professionnelles publiques, mention claire de son identité dans les messages envoyés et respect immédiat des demandes d’opposition (option <em>Opposition au démarchage</em> intégrée à chaque fiche prospect).</p>

    <h2 id="suppression">5. Exportation et suppression des données</h2>
    <p>Vous contrôlez intégralement vos données à tout moment :</p>
    <ul>
      <li><strong>Exporter</strong> : rendez-vous dans <em>Profil → Sauvegarde</em> pour télécharger vos prospects au format CSV ou JSON.</li>
      <li><strong>Supprimer en 1 clic</strong> : rendez-vous dans <em>Profil → Sauvegarde → Tout effacer</em> pour supprimer définitivement toutes les fiches enregistrées sur votre appareil.</li>
      <li><strong>Désinstallation</strong> : supprimer l’application ou effacer les données du site dans les paramètres de votre appareil supprime également l’ensemble des données locales.</li>
    </ul>

    <h2>6. Contact</h2>
    <p>Pour toute question relative à cette politique de confidentialité ou à la protection des données, vous pouvez écrire à : <a href="mailto:vtcpilotlive@gmail.com">vtcpilotlive@gmail.com</a>.</p>

    <a class="back" href="/">← Retour à VTC-PROSPECT</a>
  </main>
</body>
</html>`;

  app.get(['/privacy', '/confidentialite'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(PRIVACY_HTML);
  });

  // Public business email extractor endpoint (SSRF-protected)
  app.post('/api/find-email', async (req, res) => {
    const rawUrl = typeof req.body?.websiteUrl === 'string' ? req.body.websiteUrl.trim() : '';
    if (!rawUrl || rawUrl.length > 512) {
      return res.status(400).json({ emails: [], status: 'invalid_url' });
    }

    const normalizedUrl = rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
      ? rawUrl
      : `https://${rawUrl}`;

    const page = await fetchPageHtml(normalizedUrl);
    if (!page) {
      return res.json({ emails: [], status: 'unreachable' });
    }

    let hostname = '';
    try {
      hostname = new URL(page.finalUrl).hostname;
    } catch {
      return res.json({ emails: [], status: 'unreachable' });
    }

    let emails = extractEmailsFromHtml(page.html, hostname);

    // If none on homepage, check up to 2 same-host contact/legal pages
    if (emails.length === 0) {
      const contactLinks = findContactLinks(page.html, page.finalUrl);
      const fallbackUrls =
        contactLinks.length > 0
          ? contactLinks
          : [new URL('/contact', page.finalUrl).toString()];

      for (const link of fallbackUrls.slice(0, 2)) {
        const subPage = await fetchPageHtml(link, 1);
        if (subPage) {
          const subEmails = extractEmailsFromHtml(subPage.html, hostname);
          if (subEmails.length > 0) {
            emails = subEmails;
            break;
          }
        }
      }
    }

    return res.json({
      emails,
      status: emails.length > 0 ? 'found' : 'not_found',
      source: page.finalUrl,
    });
  });

  // Free OpenStreetMap Overpass nearby search endpoint (zero API key, polite caching)
  type OsmSector =
    | 'hotels'
    | 'entreprises'
    | 'evenementiel'
    | 'conciergeries'
    | 'restaurants'
    | 'agences_voyages'
    | 'seminaires'
    | 'sante';

  const ALLOWED_SECTORS = new Set<OsmSector>([
    'hotels',
    'entreprises',
    'evenementiel',
    'conciergeries',
    'restaurants',
    'agences_voyages',
    'seminaires',
    'sante',
  ]);

  const OVERPASS_ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
  ];

  interface OsmPlaceResult {
    id: string;
    name: string;
    sector: OsmSector;
    typeLabel: string;
    address: string;
    city: string;
    lat: number;
    lng: number;
    distanceMeters: number;
    phone: string;
    email: string;
    website: string;
    osmUrl: string;
  }

  const nearbyCache = new Map<string, { ts: number; places: OsmPlaceResult[] }>();
  const CACHE_TTL_MS = 5 * 60 * 1000;

  function buildOverpassQuery(lat: number, lng: number, radius: number, sector: OsmSector): string {
    const r = Math.round(radius);
    const la = lat.toFixed(5);
    const ln = lng.toFixed(5);
    const around = `(around:${r},${la},${ln})`;
    let filters: string[] = [];

    switch (sector) {
      case 'hotels':
        filters = [
          `nwr["tourism"="hotel"]${around};`,
          `nwr["tourism"="guest_house"]${around};`,
          `nwr["tourism"="apartment"]["name"]${around};`,
        ];
        break;
      case 'entreprises':
        filters = [
          `nwr["office"="company"]["name"]${around};`,
          `nwr["office"="corporate"]["name"]${around};`,
          `nwr["office"="consulting"]["name"]${around};`,
          `nwr["office"="financial"]["name"]${around};`,
        ];
        break;
      case 'evenementiel':
        filters = [
          `nwr["amenity"="events_venue"]${around};`,
          `nwr["amenity"="conference_centre"]${around};`,
          `nwr["office"="event_management"]${around};`,
          `nwr["name"~"event|événement|evenement|gala|réception|reception",i]["amenity"~"hall|venue|centre"]${around};`,
        ];
        break;
      case 'conciergeries':
        filters = [
          `nwr["name"~"concierg",i]${around};`,
          `nwr["office"="concierge"]${around};`,
          `nwr["shop"="concierge"]${around};`,
        ];
        break;
      case 'restaurants':
        filters = [
          `nwr["amenity"="restaurant"]["name"]${around};`,
        ];
        break;
      case 'agences_voyages':
        filters = [
          `nwr["shop"="travel_agency"]${around};`,
          `nwr["office"="travel_agency"]${around};`,
        ];
        break;
      case 'seminaires':
        filters = [
          `nwr["amenity"="conference_centre"]${around};`,
          `nwr["amenity"="events_venue"]${around};`,
          `nwr["amenity"="exhibition_centre"]${around};`,
          `nwr["name"~"séminaire|seminaire|congrès|congres|convention",i]${around};`,
        ];
        break;
      case 'sante':
        filters = [
          `nwr["amenity"="clinic"]["name"]${around};`,
          `nwr["amenity"="hospital"]["name"]${around};`,
          `nwr["amenity"="doctors"]["name"]${around};`,
        ];
        break;
    }

    return `[out:json][timeout:14];(\n  ${filters.join('\n  ')}\n);\nout center tags 60;`;
  }

  function calcDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function normalizeWebsiteUrl(raw?: string): string {
    if (!raw) return '';
    const trimmed = raw.trim().split(';')[0].trim();
    if (!trimmed) return '';
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      return parsed.toString();
    } catch {
      return '';
    }
  }

  function normalizeFirstEmail(raw?: string): string {
    if (!raw) return '';
    const parts = raw
      .split(/[;, ]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}$/.test(s));
    return parts[0] || '';
  }

  function normalizePhone(raw?: string): string {
    if (!raw) return '';
    return raw.trim().split(';')[0].trim();
  }

  app.post('/api/nearby', async (req, res) => {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const rawRadius = Number(req.body?.radius);
    const rawSector = String(req.body?.sector || 'hotels') as OsmSector;

    if (!Number.isFinite(lat) || lat < -85 || lat > 85) {
      return res.status(400).json({ places: [], error: 'Latitude invalide' });
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ places: [], error: 'Longitude invalide' });
    }
    if (!ALLOWED_SECTORS.has(rawSector)) {
      return res.status(400).json({ places: [], error: 'Secteur invalide' });
    }
    const radius = Math.min(10000, Math.max(300, Number.isFinite(rawRadius) ? rawRadius : 2000));

    const cacheKey = `${lat.toFixed(3)}:${lng.toFixed(3)}:${Math.round(radius / 100)}:${rawSector}`;
    const cached = nearbyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return res.json({ places: cached.places, source: 'cache' });
    }

    const query = buildOverpassQuery(lat, lng, radius, rawSector);
    let data: { elements?: Array<{ type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }> } | null = null;

    for (const endpoint of OVERPASS_ENDPOINTS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': 'VTC-PROSPECT/1.0 (OpenStreetMap B2B discovery)',
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (resp.ok) {
          data = await resp.json();
          break;
        }
      } catch {
        clearTimeout(timer);
      }
    }

    if (!data || !Array.isArray(data.elements)) {
      return res.status(502).json({
        places: [],
        error: 'Les serveurs OpenStreetMap sont momentanément occupés. Réessayez dans quelques secondes.',
      });
    }

    const seenNames = new Set<string>();
    const results: OsmPlaceResult[] = [];

    for (const el of data.elements) {
      const tags = el.tags || {};
      const name = (tags.name || tags.official_name || tags.brand || '').trim();
      if (!name) continue;
      const eLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
      const eLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
      if (typeof eLat !== 'number' || typeof eLng !== 'number') continue;

      const dedupKey = `${name.toLowerCase()}|${eLat.toFixed(3)}|${eLng.toFixed(3)}`;
      if (seenNames.has(dedupKey)) continue;
      seenNames.add(dedupKey);

      const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim();
      const postcode = tags['addr:postcode'] || '';
      const city = tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || '';
      const addressParts = [street, [postcode, city].filter(Boolean).join(' ').trim()].filter(Boolean);
      const address = addressParts.join(', ');

      const phone = normalizePhone(tags['contact:phone'] || tags.phone || tags['contact:mobile'] || tags.mobile);
      const email = normalizeFirstEmail(tags['contact:email'] || tags.email);
      const website = normalizeWebsiteUrl(tags['contact:website'] || tags.website || tags.url);

      const typeLabel =
        tags.tourism ||
        tags.office ||
        tags.amenity ||
        tags.shop ||
        rawSector;

      results.push({
        id: `${el.type}-${el.id}`,
        name,
        sector: rawSector,
        typeLabel,
        address,
        city,
        lat: eLat,
        lng: eLng,
        distanceMeters: calcDistanceMeters(lat, lng, eLat, eLng),
        phone,
        email,
        website,
        osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      });
    }

    // Prioritize entries that have phone/email/website, while keeping closest first within tiers
    results.sort((a, b) => {
      const scoreA = (a.email ? 2 : 0) + (a.phone ? 2 : 0) + (a.website ? 1 : 0);
      const scoreB = (b.email ? 2 : 0) + (b.phone ? 2 : 0) + (b.website ? 1 : 0);
      if (scoreA > 0 && scoreB === 0) return -1;
      if (scoreB > 0 && scoreA === 0) return 1;
      return a.distanceMeters - b.distanceMeters;
    });

    const trimmed = results.slice(0, 35);
    nearbyCache.set(cacheKey, { ts: Date.now(), places: trimmed });
    // Cap cache size
    if (nearbyCache.size > 60) {
      const oldestKey = nearbyCache.keys().next().value;
      if (oldestKey) nearbyCache.delete(oldestKey);
    }

    return res.json({ places: trimmed, source: 'overpass' });
  });

  // Free official French Sirene enterprise directory proxy (zero API key)
  const SIRENE_NAF_BY_SECTOR: Record<OsmSector, string> = {
    hotels: '55.10Z,55.20Z',
    entreprises: '70.10Z,70.22Z,64.19Z,69.10Z,69.20Z',
    evenementiel: '82.30Z,90.02Z,74.90B',
    conciergeries: '96.09Z,81.10Z,68.32A',
    restaurants: '56.10A',
    agences_voyages: '79.11Z,79.12Z,79.90Z',
    seminaires: '82.30Z,55.10Z,68.20B',
    sante: '86.10Z,86.21Z,86.22A,86.22C,86.23Z',
  };

  const SIRENE_SIZE_CODES: Record<string, string> = {
    tpe: '01,02,03,11',
    pme: '12,21,22,31,32',
    eti: '41,42,51,52,53',
  };

  const EFFECTIF_LABELS: Record<string, string> = {
    NN: 'Non employeur',
    '00': '0 salarié',
    '01': '1 à 2 salariés',
    '02': '3 à 5 salariés',
    '03': '6 à 9 salariés',
    '11': '10 à 19 salariés',
    '12': '20 à 49 salariés',
    '21': '50 à 99 salariés',
    '22': '100 à 199 salariés',
    '31': '200 à 249 salariés',
    '32': '250 à 499 salariés',
    '41': '500 à 999 salariés',
    '42': '1 000 à 1 999 salariés',
    '51': '2 000 à 4 999 salariés',
    '52': '5 000 à 9 999 salariés',
    '53': '10 000+ salariés',
  };

  interface SireneCompany {
    siren: string;
    siret: string;
    name: string;
    sector: OsmSector;
    nafCode: string;
    address: string;
    postalCode: string;
    city: string;
    createdDate: string;
    ageMonths: number | null;
    isNew: boolean;
    employeeLabel: string;
    managerName: string;
    managerRole: string;
    annuaireUrl: string;
  }

  const sireneCache = new Map<string, { ts: number; companies: SireneCompany[]; totalResults: number }>();

  function monthsSinceDate(isoDate?: string): number | null {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
    const created = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(created.getTime())) return null;
    const now = new Date();
    const diff = (now.getUTCFullYear() - created.getUTCFullYear()) * 12 + (now.getUTCMonth() - created.getUTCMonth());
    return Math.max(0, diff);
  }

  app.post('/api/sirene', async (req, res) => {
    const rawSector = String(req.body?.sector || 'hotels') as OsmSector;
    if (!ALLOWED_SECTORS.has(rawSector)) {
      return res.status(400).json({ companies: [], error: 'Secteur invalide' });
    }

    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 80) : '';
    const rawPostal = typeof req.body?.postalCode === 'string' ? req.body.postalCode.trim().replace(/\s+/g, '') : '';
    const rawSize = typeof req.body?.size === 'string' ? req.body.size.trim() : 'all';
    const rawAge = typeof req.body?.ageFilter === 'string' ? req.body.ageFilter.trim() : 'all';
    const pageNum = Math.min(5, Math.max(1, Number.parseInt(String(req.body?.page || '1'), 10) || 1));

    const maxAgeMonths =
      rawAge === '6m' ? 6 : rawAge === '1y' ? 12 : rawAge === '2y' ? 24 : null;

    const params = new URLSearchParams();
    const effectiveQuery =
      rawSector === 'conciergeries'
        ? rawQuery
          ? `${rawQuery} conciergerie`
          : 'conciergerie'
        : rawQuery;

    if (effectiveQuery) {
      params.set('q', effectiveQuery);
    }

    if (/^\d{5}$/.test(rawPostal)) {
      params.set('code_postal', rawPostal);
    } else if (/^(?:\d{2}|2[abAB]|97\d)$/.test(rawPostal)) {
      params.set('departement', rawPostal.toUpperCase());
    }

    params.set('activite_principale', SIRENE_NAF_BY_SECTOR[rawSector]);
    params.set('etat_administratif', 'A');
    if (SIRENE_SIZE_CODES[rawSize]) {
      params.set('tranche_effectif_salarie', SIRENE_SIZE_CODES[rawSize]);
    }
    params.set('per_page', '25');
    params.set('page', String(pageNum));

    const cacheKey = `${rawSector}|${effectiveQuery}|${rawPostal}|${rawSize}|${rawAge}|${pageNum}`;
    const cached = sireneCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return res.json({ companies: cached.companies, totalResults: cached.totalResults, source: 'cache' });
    }

    interface ApiEtablissement {
      siret?: string;
      adresse?: string;
      code_postal?: string;
      libelle_commune?: string;
      date_creation?: string;
      nom_commercial?: string | null;
      liste_enseignes?: string[] | null;
    }

    interface ApiEntrepriseResult {
      siren?: string;
      nom_complet?: string;
      nom_raison_sociale?: string;
      date_creation?: string;
      tranche_effectif_salarie?: string;
      activite_principale?: string;
      siege?: ApiEtablissement;
      matching_etablissements?: ApiEtablissement[];
      dirigeants?: Array<{
        nom?: string;
        prenoms?: string;
        qualite?: string;
        type_dirigeant?: string;
      }>;
    }

    const fetchPage = async (p: number): Promise<{ results: ApiEntrepriseResult[]; total: number; totalPages: number } | null> => {
      const pageParams = new URLSearchParams(params);
      pageParams.set('page', String(p));
      const url = `https://recherche-entreprises.api.gouv.fr/search?${pageParams.toString()}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const resp = await fetch(url, {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'VTC-PROSPECT/1.0 (annuaire officiel B2B)',
          },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) return null;
        const json = (await resp.json()) as {
          results?: ApiEntrepriseResult[];
          total_results?: number;
          total_pages?: number;
        };
        return {
          results: Array.isArray(json.results) ? json.results : [],
          total: typeof json.total_results === 'number' ? json.total_results : 0,
          totalPages: typeof json.total_pages === 'number' ? json.total_pages : 1,
        };
      } catch {
        clearTimeout(timer);
        return null;
      }
    };

    const collected: ApiEntrepriseResult[] = [];
    let totalResults = 0;

    const firstChunk = await fetchPage(pageNum);
    if (!firstChunk) {
      return res.status(502).json({
        companies: [],
        error: 'L’annuaire officiel des entreprises (api.gouv.fr) est momentanément indisponible. Réessayez dans quelques secondes.',
      });
    }
    totalResults = firstChunk.total;
    collected.push(...firstChunk.results);

    // When using Radar Nouvelles ouvertures, politely scan extra pages (2 small parallel batches) to catch fresh openings
    if (maxAgeMonths !== null && firstChunk.totalPages > pageNum && firstChunk.results.length >= 25) {
      const maxTargetPage = Math.min(firstChunk.totalPages, pageNum + 5);
      const batch1: number[] = [];
      const batch2: number[] = [];
      for (let p = pageNum + 1; p <= maxTargetPage; p += 1) {
        if (batch1.length < 3) batch1.push(p);
        else batch2.push(p);
      }
      const res1 = await Promise.all(batch1.map((p) => fetchPage(p)));
      res1.forEach((c) => {
        if (c) collected.push(...c.results);
      });
      if (batch2.length > 0) {
        const res2 = await Promise.all(batch2.map((p) => fetchPage(p)));
        res2.forEach((c) => {
          if (c) collected.push(...c.results);
        });
      }
    }

    const seen = new Set<string>();
    const mapped: SireneCompany[] = [];

    for (const item of collected) {
      const siren = (item.siren || '').replace(/\D/g, '');
      if (!siren || seen.has(siren)) continue;
      seen.add(siren);

      const localMatch =
        Array.isArray(item.matching_etablissements) && item.matching_etablissements.length > 0
          ? item.matching_etablissements[0]
          : undefined;
      const bestEtab = localMatch || item.siege || {};

      const enseigne =
        (bestEtab.nom_commercial || '').trim() ||
        (Array.isArray(bestEtab.liste_enseignes) ? (bestEtab.liste_enseignes[0] || '').trim() : '');
      const legalName = (item.nom_complet || item.nom_raison_sociale || '').trim();
      const rawName = enseigne && !legalName.toLowerCase().includes(enseigne.toLowerCase())
        ? `${enseigne} — ${legalName}`
        : legalName || enseigne;
      if (!rawName) continue;

      const localCreated = typeof localMatch?.date_creation === 'string' ? localMatch.date_creation.trim() : '';
      const companyCreated = typeof item.date_creation === 'string' ? item.date_creation.trim() : '';
      const createdDate = localCreated || companyCreated;
      const ageMonths = monthsSinceDate(createdDate);
      if (maxAgeMonths !== null && (ageMonths === null || ageMonths > maxAgeMonths)) {
        continue;
      }

      const personManager = Array.isArray(item.dirigeants)
        ? item.dirigeants.find((d) => d.type_dirigeant === 'personne physique' && d.nom)
        : undefined;
      const managerFirst = personManager?.prenoms
        ? personManager.prenoms.split(/\s+/)[0]
        : '';
      const managerLast = personManager?.nom || '';
      const managerName = [managerFirst, managerLast].filter(Boolean).join(' ').trim();
      const managerRole = (personManager?.qualite || '').trim();

      const effCode = item.tranche_effectif_salarie || '';
      const employeeLabel = EFFECTIF_LABELS[effCode] || '';
      const city = (bestEtab.libelle_commune || '').trim();
      const postalCode = (bestEtab.code_postal || '').trim();
      const address = (bestEtab.adresse || '').trim();

      mapped.push({
        siren,
        siret: (bestEtab.siret || '').trim(),
        name: rawName,
        sector: rawSector,
        nafCode: (item.activite_principale || '').trim(),
        address,
        postalCode,
        city,
        createdDate,
        ageMonths,
        isNew: ageMonths !== null && ageMonths <= 12,
        employeeLabel,
        managerName,
        managerRole,
        annuaireUrl: `https://annuaire-entreprises.data.gouv.fr/entreprise/${siren}`,
      });
    }

    if (maxAgeMonths !== null) {
      mapped.sort((a, b) => (b.createdDate || '').localeCompare(a.createdDate || ''));
    }

    const finalList = mapped.slice(0, 30);
    sireneCache.set(cacheKey, { ts: Date.now(), companies: finalList, totalResults });
    if (sireneCache.size > 60) {
      const oldestKey = sireneCache.keys().next().value;
      if (oldestKey) sireneCache.delete(oldestKey);
    }

    return res.json({ companies: finalList, totalResults, source: 'api.gouv.fr' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VTC-PROSPECT server listening on http://localhost:${PORT}`);
  });
}

startServer();
