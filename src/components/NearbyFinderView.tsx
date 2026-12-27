import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Building2,
  Check,
  ExternalLink,
  Globe,
  Loader2,
  LocateFixed,
  Mail,
  MailSearch,
  MapPin,
  MessageSquareText,
  Navigation,
  Phone,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Prospect,
  SECTOR_MAP,
  SECTORS,
  SectorId,
} from '../types/prospect';
import { SectorIconBadge, SECTOR_VISUAL_META } from './SectorIcon';
import {
  buildMailtoHref,
  buildTelHref,
  createId,
  getTodayISO,
} from '../utils/storage';
import { findDuplicateProspects } from '../utils/prospectIntel';
import { SireneDirectoryPanel } from './SireneDirectoryPanel';

interface NearbyFinderViewProps {
  prospects: Prospect[];
  initialSector?: SectorId;
  onAddProspectFromPlace: (prospect: Prospect, openGenerator?: boolean) => void;
}

interface LatLng {
  lat: number;
  lng: number;
}

interface DiscoveredPlace {
  id: string;
  name: string;
  sector: SectorId;
  typeLabel: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  phone: string;
  email: string; // email directly provided by OSM tags if available
  website: string;
  osmUrl: string;
}

interface EmailLookupState {
  status: 'idle' | 'loading' | 'found' | 'not_found' | 'unreachable';
  emails: string[];
}

interface BanFeature {
  properties: {
    id: string;
    label: string;
    city?: string;
    postcode?: string;
  };
  geometry: {
    coordinates: [number, number]; // [lng, lat]
  };
}

interface CityHub {
  id: string;
  label: string;
  center: LatLng;
}

const CITY_HUBS: CityHub[] = [
  { id: 'lyon', label: 'Lyon Part-Dieu', center: { lat: 45.7606, lng: 4.8594 } },
  { id: 'paris', label: 'Paris Opéra', center: { lat: 48.8719, lng: 2.3316 } },
  { id: 'nice', label: 'Nice Promenade', center: { lat: 43.6952, lng: 7.2656 } },
  { id: 'marseille', label: 'Marseille Vieux-Port', center: { lat: 43.2951, lng: 5.3745 } },
  { id: 'bordeaux', label: 'Bordeaux Centre', center: { lat: 44.8378, lng: -0.5792 } },
];

const RADIUS_OPTIONS = [
  { value: 500, label: '500 m' },
  { value: 1000, label: '1 km' },
  { value: 2000, label: '2 km' },
  { value: 5000, label: '5 km' },
  { value: 10000, label: '10 km' },
];

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function zoomForRadius(radiusMeters: number): number {
  if (radiusMeters <= 600) return 15;
  if (radiusMeters <= 1200) return 14;
  if (radiusMeters <= 2500) return 13;
  if (radiusMeters <= 6000) return 12;
  return 11;
}

function safeExternalUrl(url: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

// Create clean static Leaflet marker icons without untrusted text interpolation
function createDriverIcon(): L.DivIcon {
  return L.divIcon({
    className: 'vtc-leaflet-icon',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    html: `<div style="width:38px;height:38px;border-radius:9999px;background:linear-gradient(135deg,#00C6FF 0%,#10B981 55%,#A3E635 100%);border:3px solid #ffffff;box-shadow:0 0 18px rgba(0,212,255,0.55);display:flex;align-items:center;justify-content:center;">
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#03101F" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>
    </div>`,
  });
}

function createPlaceIcon(colorHex: string, isSelected: boolean, isSaved: boolean): L.DivIcon {
  const size = isSelected ? 26 : 18;
  const bg = isSaved ? '#10B981' : isSelected ? '#00D4FF' : colorHex;
  const border = isSelected ? '#FFFFFF' : '#040E21';
  const shadow = isSelected ? '0 0 0 5px rgba(0,212,255,0.28), 0 4px 12px rgba(0,0,0,0.6)' : '0 2px 8px rgba(0,0,0,0.55)';
  return L.divIcon({
    className: 'vtc-leaflet-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid ${border};box-shadow:${shadow};transition:transform 0.15s;"></div>`,
  });
}

export function NearbyFinderView({
  prospects,
  initialSector,
  onAddProspectFromPlace,
}: NearbyFinderViewProps) {
  const [finderTab, setFinderTab] = useState<'map' | 'sirene'>('map');
  const [driverPos, setDriverPos] = useState<LatLng>(CITY_HUBS[0].center);
  const [driverLabel, setDriverLabel] = useState('Lyon Part-Dieu');
  const [radiusMeters, setRadiusMeters] = useState<number>(2000);
  const [sector, setSector] = useState<SectorId>(initialSector || 'hotels');

  useEffect(() => {
    if (finderTab === 'map' && mapRef.current) {
      window.setTimeout(() => {
        mapRef.current?.invalidateSize();
      }, 60);
    }
  }, [finderTab]);

  // Address autocomplete via official free French BAN API
  const [addressQuery, setAddressQuery] = useState('');
  const [suggestions, setSuggestions] = useState<BanFeature[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [searchingAddress, setSearchingAddress] = useState(false);

  const [results, setResults] = useState<DiscoveredPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [onlyWithContact, setOnlyWithContact] = useState(false);

  const [emailMap, setEmailMap] = useState<Record<string, EmailLookupState>>({});
  const [batchSearchingEmails, setBatchSearchingEmails] = useState(false);
  const [addedPlaceIds, setAddedPlaceIds] = useState<Record<string, boolean>>({});

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const radiusCircleRef = useRef<L.Circle | null>(null);
  const placesLayerRef = useRef<L.LayerGroup | null>(null);
  const listRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const onMapClickRef = useRef<(pos: LatLng) => void>(() => {});
  const lastSearchKeyRef = useRef<string | null>(null);

  const savedNamesLower = useMemo(() => {
    const out: Record<string, boolean> = {};
    prospects.forEach((p) => {
      out[p.companyName.trim().toLowerCase()] = true;
    });
    return out;
  }, [prospects]);

  const placeDuplicateMap = useMemo(() => {
    const map: Record<string, { strength: 'exact' | 'possible'; reason: string }> = {};
    results.forEach((place) => {
      const effectiveEmail =
        place.email ||
        (emailMap[place.id]?.status === 'found' ? emailMap[place.id].emails[0] || '' : '');
      const matches = findDuplicateProspects(
        {
          companyName: place.name,
          phone: place.phone,
          email: effectiveEmail,
          website: place.website,
        },
        prospects,
      );
      if (matches.length > 0) {
        map[place.id] = {
          strength: matches[0].strength,
          reason: matches[0].reasons.join(', '),
        };
      }
    });
    return map;
  }, [results, prospects, emailMap]);

  const visibleResults = useMemo(() => {
    if (!onlyWithContact) return results;
    return results.filter((p) => {
      const eInfo = emailMap[p.id];
      const hasEmail = Boolean(p.email) || Boolean(eInfo?.status === 'found' && eInfo.emails[0]);
      return Boolean(p.phone) || hasEmail || Boolean(p.website);
    });
  }, [results, onlyWithContact, emailMap]);

  const selectedPlace = useMemo(
    () => results.find((p) => p.id === selectedPlaceId) || null,
    [results, selectedPlaceId],
  );

  // Sync initial sector if navigated from dashboard card
  useEffect(() => {
    if (initialSector) setSector(initialSector);
  }, [initialSector]);

  // Reverse geocode via free BAN API when clicking map or pressing GPS
  const reverseGeocodeLabel = useCallback(async (pos: LatLng, fallback: string) => {
    try {
      const resp = await fetch(
        `https://api-adresse.data.gouv.fr/reverse/?lon=${encodeURIComponent(pos.lng)}&lat=${encodeURIComponent(pos.lat)}`,
      );
      if (!resp.ok) return fallback;
      const data = (await resp.json()) as { features?: BanFeature[] };
      const label = data.features?.[0]?.properties?.label;
      return label || fallback;
    } catch {
      return fallback;
    }
  }, []);

  // Perform nearby Overpass API search via our backend proxy
  const performSearch = useCallback(
    async (center: LatLng, rad: number, sec: SectorId, force = false) => {
      const key = `${center.lat.toFixed(4)}:${center.lng.toFixed(4)}:${rad}:${sec}`;
      if (!force && lastSearchKeyRef.current === key) return;
      lastSearchKeyRef.current = key;

      setLoading(true);
      setErrorMsg(null);
      setSelectedPlaceId(null);

      try {
        const resp = await fetch('/api/nearby', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat: center.lat,
            lng: center.lng,
            radius: rad,
            sector: sec,
          }),
        });
        const data = (await resp.json()) as { places?: DiscoveredPlace[]; error?: string };
        if (!resp.ok) {
          setErrorMsg(
            data.error ||
              'Les serveurs OpenStreetMap sont momentanément occupés. Réessayez dans quelques secondes.',
          );
          setResults([]);
        } else {
          setResults(Array.isArray(data.places) ? data.places : []);
        }
      } catch {
        setErrorMsg('Impossible de contacter le service de recherche gratuit pour le moment.');
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Keep map click handler fresh
  onMapClickRef.current = (pos: LatLng) => {
    setDriverPos(pos);
    const fallback = `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`;
    setDriverLabel(fallback);
    setGpsStatus(null);
    performSearch(pos, radiusMeters, sector, true);
    reverseGeocodeLabel(pos, fallback).then((label) => {
      setDriverLabel(label);
    });
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [driverPos.lat, driverPos.lng],
      zoom: zoomForRadius(radiusMeters),
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    placesLayerRef.current = L.layerGroup().addTo(map);

    radiusCircleRef.current = L.circle([driverPos.lat, driverPos.lng], {
      radius: radiusMeters,
      color: '#00D4FF',
      weight: 1.5,
      opacity: 0.75,
      fillColor: '#00D4FF',
      fillOpacity: 0.08,
      interactive: false,
    }).addTo(map);

    driverMarkerRef.current = L.marker([driverPos.lat, driverPos.lng], {
      icon: createDriverIcon(),
      zIndexOffset: 1000,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onMapClickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    mapRef.current = map;

    // Trigger initial nearby search
    performSearch(driverPos, radiusMeters, sector);

    return () => {
      map.remove();
      mapRef.current = null;
      driverMarkerRef.current = null;
      radiusCircleRef.current = null;
      placesLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync driver marker, radius circle, and camera view when position or radius changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    driverMarkerRef.current?.setLatLng([driverPos.lat, driverPos.lng]);
    radiusCircleRef.current?.setLatLng([driverPos.lat, driverPos.lng]);
    radiusCircleRef.current?.setRadius(radiusMeters);
    map.setView([driverPos.lat, driverPos.lng], zoomForRadius(radiusMeters), {
      animate: true,
    });
  }, [driverPos.lat, driverPos.lng, radiusMeters]);

  // Render place markers cleanly on Leaflet layer group
  useEffect(() => {
    const layer = placesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    visibleResults.forEach((place) => {
      const isSelected = selectedPlaceId === place.id;
      const isSaved =
        Boolean(addedPlaceIds[place.id]) ||
        Boolean(savedNamesLower[place.name.trim().toLowerCase()]);
      const colorHex = SECTOR_VISUAL_META[place.sector].hex;

      const marker = L.marker([place.lat, place.lng], {
        icon: createPlaceIcon(colorHex, isSelected, isSaved),
        title: place.name,
        zIndexOffset: isSelected ? 600 : isSaved ? 300 : 100,
      });

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setSelectedPlaceId(place.id);
        mapRef.current?.panTo([place.lat, place.lng], { animate: true });
        const el = listRefs.current[place.id];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      marker.addTo(layer);
    });
  }, [visibleResults, selectedPlaceId, addedPlaceIds, savedNamesLower]);

  // Debounced French address autocomplete via Base Adresse Nationale
  useEffect(() => {
    const q = addressQuery.trim();
    if (q.length < 3) {
      setSuggestions([]);
      setSearchingAddress(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingAddress(true);
      try {
        const resp = await fetch(
          `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=5&lat=${driverPos.lat}&lon=${driverPos.lng}`,
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as { features?: BanFeature[] };
        if (!cancelled) {
          setSuggestions(Array.isArray(data.features) ? data.features : []);
          setSuggestionsOpen(true);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setSearchingAddress(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addressQuery, driverPos.lat, driverPos.lng]);

  const handleSelectBanFeature = (feat: BanFeature) => {
    const [lng, lat] = feat.geometry.coordinates;
    const nextPos = { lat, lng };
    setAddressQuery(feat.properties.label);
    setSuggestionsOpen(false);
    setSuggestions([]);
    setDriverPos(nextPos);
    setDriverLabel(feat.properties.label);
    setGpsStatus(null);
    performSearch(nextPos, radiusMeters, sector, true);
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Géolocalisation non disponible sur cet appareil.');
      return;
    }
    setGpsStatus('Localisation en cours...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextPos = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setDriverPos(nextPos);
        const fallback = 'Ma position GPS actuelle';
        setDriverLabel(fallback);
        setGpsStatus(null);
        performSearch(nextPos, radiusMeters, sector, true);
        const label = await reverseGeocodeLabel(nextPos, fallback);
        setDriverLabel(label);
      },
      () => {
        setGpsStatus(
          'Accès GPS refusé. Recherchez une adresse française ou cliquez directement sur la carte.',
        );
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const lookupEmailForPlace = async (place: DiscoveredPlace) => {
    if (!place.website) return;
    setEmailMap((prev) => ({
      ...prev,
      [place.id]: { status: 'loading', emails: [] },
    }));
    try {
      const resp = await fetch('/api/find-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ websiteUrl: place.website }),
      });
      if (!resp.ok) {
        setEmailMap((prev) => ({
          ...prev,
          [place.id]: { status: 'unreachable', emails: [] },
        }));
        return;
      }
      const data = (await resp.json()) as { emails?: string[]; status?: string };
      const emails = Array.isArray(data.emails) ? data.emails : [];
      setEmailMap((prev) => ({
        ...prev,
        [place.id]: {
          status:
            emails.length > 0
              ? 'found'
              : data.status === 'unreachable'
                ? 'unreachable'
                : 'not_found',
          emails,
        },
      }));
    } catch {
      setEmailMap((prev) => ({
        ...prev,
        [place.id]: { status: 'unreachable', emails: [] },
      }));
    }
  };

  const handleBatchLookupEmails = async () => {
    const candidates = visibleResults
      .filter(
        (p) =>
          !p.email &&
          p.website &&
          (!emailMap[p.id] || emailMap[p.id].status === 'idle'),
      )
      .slice(0, 6);
    if (candidates.length === 0) return;
    setBatchSearchingEmails(true);
    for (const c of candidates) {
      await lookupEmailForPlace(c);
    }
    setBatchSearchingEmails(false);
  };

  const getEffectiveEmail = (place: DiscoveredPlace): string => {
    if (place.email) return place.email;
    const info = emailMap[place.id];
    return info?.status === 'found' ? info.emails[0] || '' : '';
  };

  const handleAddPlace = (place: DiscoveredPlace, openGenerator = false) => {
    const finalEmail = getEffectiveEmail(place);
    const emailInfo = emailMap[place.id];
    const nowISO = new Date().toISOString();
    const newProspect: Prospect = {
      id: createId('p'),
      companyName: place.name,
      sector: place.sector,
      city: place.city,
      address: place.address,
      contactName: '',
      contactRole:
        place.sector === 'hotels'
          ? 'Réception / Conciergerie'
          : place.sector === 'restaurants'
            ? 'Maître d’hôtel / Direction'
            : '',
      phone: place.phone,
      email: finalEmail,
      website: place.website || place.osmUrl,
      preferredChannel: finalEmail ? 'email' : place.phone ? 'telephone' : 'visite',
      status: 'a_contacter',
      priority: place.distanceMeters <= 1500 ? 'haute' : 'moyenne',
      estimatedMonthlyRevenue: 600,
      legalSource: 'OpenStreetMap / Site officiel',
      verifiedDate: getTodayISO(),
      gdprOptOut: false,
      gdprNote:
        'Établissement repéré à proximité via OpenStreetMap (coordonnées publiques professionnelles).',
      notes: [
        `Repéré à ${formatDistance(place.distanceMeters)} de ${driverLabel}.`,
        emailInfo?.emails && emailInfo.emails.length > 1
          ? `Autres emails publics trouvés : ${emailInfo.emails.slice(1).join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      createdAt: nowISO,
      updatedAt: nowISO,
      history: [
        {
          id: createId('h'),
          date: nowISO,
          type: 'note',
          summary: `Ajouté depuis la recherche gratuite « Autour de moi » (${SECTOR_MAP[place.sector].shortLabel})`,
        },
      ],
      followUps: [],
    };
    setAddedPlaceIds((prev) => ({ ...prev, [place.id]: true }));
    onAddProspectFromPlace(newProspect, openGenerator);
  };

  const pendingEmailCount = visibleResults.filter(
    (p) => !p.email && p.website && (!emailMap[p.id] || emailMap[p.id].status === 'idle'),
  ).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <MapPin className="h-6 w-6 text-[#00D4FF] shrink-0" />
            Trouver des clients autour de moi
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            100 % gratuit : carte OpenStreetMap + annuaire officiel de l’État (Sirene) et radar des nouvelles ouvertures.
          </p>
        </div>

        {finderTab === 'map' && (
          <button
            type="button"
            onClick={handleUseGps}
            className="inline-flex items-center justify-center gap-2 rounded-lg growth-gradient-bg px-4 py-2.5 text-sm font-bold text-[#03101F] hover:brightness-105 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LocateFixed className="h-4 w-4 stroke-[2.3]" />
            Ma position GPS
          </button>
        )}
      </div>

      {/* Mode tabs: Map vs Official Sirene Directory + New Openings Radar */}
      <nav
        aria-label="Source de recherche de clients"
        className="flex flex-wrap items-center gap-2 border-b border-sky-900/45 pb-px"
      >
        <button
          type="button"
          onClick={() => setFinderTab('map')}
          className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            finderTab === 'map' ? 'text-[#00D4FF]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MapPin className="h-4 w-4" />
          Sur la carte
          {finderTab === 'map' && (
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#00D4FF]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setFinderTab('sirene')}
          className={`relative inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            finderTab === 'sirene' ? 'text-lime-300' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Annuaire officiel (Sirene)
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-bold text-lime-300">
            <Sparkles className="h-3 w-3" />
            Nouvelles ouvertures
          </span>
          {finderTab === 'sirene' && (
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-emerald-400" />
          )}
        </button>
      </nav>

      {finderTab === 'sirene' && (
        <SireneDirectoryPanel
          prospects={prospects}
          initialSector={sector}
          onAddProspect={onAddProspectFromPlace}
        />
      )}

      <div className={finderTab === 'map' ? 'space-y-5' : 'hidden'}>
      {/* Location & Sector Toolbar */}
      <section className="rounded-xl border border-sky-900/45 bg-[#061329] p-4 lg:p-5 space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* Free French address autocomplete */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              onFocus={() => {
                if (suggestions.length > 0) setSuggestionsOpen(true);
              }}
              onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 180)}
              placeholder="Adresse, ville, code postal (France)..."
              aria-label="Rechercher l'emplacement du chauffeur"
              className="w-full rounded-lg bg-[#040E21] border border-sky-900/60 pl-10 pr-9 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF]"
            />
            {searchingAddress ? (
              <Loader2 className="h-4 w-4 text-[#00D4FF] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
            ) : addressQuery ? (
              <button
                type="button"
                onClick={() => {
                  setAddressQuery('');
                  setSuggestions([]);
                }}
                aria-label="Effacer l'adresse"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}

            {suggestionsOpen && suggestions.length > 0 && (
              <ul className="absolute z-[1200] mt-1.5 w-full rounded-lg border border-sky-800/80 bg-[#061329] shadow-2xl divide-y divide-sky-900/40 overflow-hidden">
                {suggestions.map((feat) => (
                  <li key={feat.properties.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectBanFeature(feat);
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs text-slate-200 hover:bg-[#0E274A] hover:text-white flex items-center gap-2 cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#00D4FF] shrink-0" />
                      <span className="truncate">{feat.properties.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              value={radiusMeters}
              onChange={(e) => {
                const next = Number(e.target.value);
                setRadiusMeters(next);
                performSearch(driverPos, next, sector, true);
              }}
              aria-label="Rayon de recherche"
              className="rounded-lg bg-[#040E21] border border-sky-900/60 px-3 py-2.5 text-sm text-slate-100 focus:border-[#00D4FF]"
            >
              {RADIUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Rayon {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => performSearch(driverPos, radiusMeters, sector, true)}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B2245] border border-cyan-500/40 px-4 py-2.5 text-sm font-semibold text-cyan-200 hover:bg-[#102E5C] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#00D4FF]" />
              ) : (
                <Navigation className="h-4 w-4 text-[#00D4FF]" />
              )}
              Rechercher
            </button>
          </div>
        </div>

        {/* Quick hub presets */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-500 mr-1">Zones rapides :</span>
            {CITY_HUBS.map((hub) => (
              <button
                key={hub.id}
                type="button"
                onClick={() => {
                  setDriverPos(hub.center);
                  setDriverLabel(hub.label);
                  setGpsStatus(null);
                  performSearch(hub.center, radiusMeters, sector, true);
                }}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  driverLabel === hub.label
                    ? 'bg-[#0E274A] text-[#00D4FF] font-semibold'
                    : 'bg-[#040E21] text-slate-400 hover:text-white border border-sky-900/45'
                }`}
              >
                {hub.label}
              </button>
            ))}
          </div>
          <span className="text-slate-400 truncate max-w-full">
            Repère : <strong className="text-slate-200 font-medium">{driverLabel}</strong>
          </span>
        </div>

        {gpsStatus && <div className="text-xs text-amber-300">{gpsStatus}</div>}

        {/* Sector buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-2 border-t border-sky-900/35">
          {SECTORS.map((s) => {
            const active = sector === s.id;
            const Icon = SECTOR_VISUAL_META[s.id].icon;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSector(s.id);
                  performSearch(driverPos, radiusMeters, s.id, true);
                }}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer min-w-0 ${
                  active
                    ? 'bg-[#0E2B54] text-white ring-1 ring-cyan-400/55'
                    : 'bg-[#040E21] text-slate-400 border border-sky-900/45 hover:text-slate-100 hover:border-sky-800'
                }`}
              >
                <Icon
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: active ? '#00D4FF' : SECTOR_VISUAL_META[s.id].hex }}
                />
                <span className="truncate">{s.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-sm text-amber-200 flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Split Map + Results List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Interactive OpenStreetMap / Leaflet Map (7 cols) */}
        <section className="xl:col-span-7 rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-sky-900/40 bg-[#040E21] text-xs text-slate-400">
            <span>Cliquez sur la carte pour déplacer votre emplacement chauffeur</span>
            <span className="font-mono text-slate-300 tabular-nums">
              {visibleResults.length} établissement{visibleResults.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="relative h-[400px] lg:h-[540px] w-full osm-dark-map">
            <div ref={mapContainerRef} className="h-full w-full z-0" />

            {/* Clean React-rendered overlay card for selected map marker */}
            {selectedPlace && (
              <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-[340px] z-[500] rounded-xl border border-cyan-400/40 bg-[#040E21]/95 backdrop-blur-md p-4 shadow-2xl">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <SectorIconBadge sector={selectedPlace.sector} size="sm" />
                    <div className="min-w-0">
                      <div className="text-[11px] text-cyan-300 font-mono tabular-nums">
                        {SECTOR_MAP[selectedPlace.sector].shortLabel} · {formatDistance(selectedPlace.distanceMeters)}
                      </div>
                      <div className="text-sm font-bold text-white truncate">
                        {selectedPlace.name}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlaceId(null)}
                    aria-label="Fermer la fiche rapide"
                    className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {selectedPlace.address && (
                  <p className="mt-1.5 text-xs text-slate-300 truncate">{selectedPlace.address}</p>
                )}

                <div className="mt-2.5 space-y-1 text-xs">
                  {selectedPlace.phone && (
                    <div className="flex items-center gap-1.5 text-slate-200 font-mono tabular-nums">
                      <Phone className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                      <a href={buildTelHref(selectedPlace.phone)} className="hover:text-[#00D4FF]">
                        {selectedPlace.phone}
                      </a>
                    </div>
                  )}
                  {getEffectiveEmail(selectedPlace) && (
                    <div className="flex items-center gap-1.5 text-lime-300 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <a
                        href={buildMailtoHref(getEffectiveEmail(selectedPlace))}
                        className="truncate hover:underline"
                      >
                        {getEffectiveEmail(selectedPlace)}
                      </a>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddPlace(selectedPlace, false)}
                    disabled={
                      Boolean(addedPlaceIds[selectedPlace.id]) ||
                      Boolean(savedNamesLower[selectedPlace.name.trim().toLowerCase()])
                    }
                    className="flex-1 rounded-md growth-gradient-bg px-3 py-1.5 text-xs font-bold text-[#03101F] hover:brightness-105 disabled:opacity-60 disabled:cursor-default cursor-pointer"
                  >
                    {addedPlaceIds[selectedPlace.id] ||
                    savedNamesLower[selectedPlace.name.trim().toLowerCase()]
                      ? 'Déjà enregistré'
                      : 'Ajouter aux prospects'}
                  </button>
                  {safeExternalUrl(selectedPlace.website) && (
                    <a
                      href={safeExternalUrl(selectedPlace.website)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md border border-sky-800/80 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-[#0E274A]"
                    >
                      Site
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Results list (5 cols) */}
        <section className="xl:col-span-5 rounded-xl border border-sky-900/45 bg-[#061329] overflow-hidden flex flex-col max-h-[585px]">
          <div className="px-4 py-3 border-b border-sky-900/40 bg-[#040E21] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white truncate">
                  Contacts à proximité
                </h2>
                <p className="text-[11px] text-slate-400 truncate">
                  Avec coordonnées classées en priorité
                </p>
              </div>
              {pendingEmailCount > 0 && (
                <button
                  type="button"
                  onClick={handleBatchLookupEmails}
                  disabled={batchSearchingEmails}
                  className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/35 bg-[#0B2245] px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-[#102E5C] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {batchSearchingEmails ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MailSearch className="h-3.5 w-3.5 text-[#00D4FF]" />
                  )}
                  Chercher emails ({Math.min(6, pendingEmailCount)})
                </button>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithContact}
                onChange={(e) => setOnlyWithContact(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#00D4FF]"
              />
              Afficher uniquement ceux avec tél., email ou site web
            </label>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg bg-[#091B38] border border-sky-900/30 animate-pulse"
                  />
                ))}
              </div>
            ) : visibleResults.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <MapPin className="h-8 w-8 text-slate-600 mx-auto" />
                <p className="mt-3 text-sm font-medium text-white">
                  Aucun établissement trouvé
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {onlyWithContact && results.length > 0
                    ? 'Décochez le filtre contact pour afficher les autres lieux repérés.'
                    : 'Essayez d’élargir le rayon de recherche ou de changer de secteur.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-sky-900/35">
                {visibleResults.map((place) => {
                  const isSelected = selectedPlaceId === place.id;
                  const dupInfo = placeDuplicateMap[place.id];
                  const isSaved =
                    Boolean(addedPlaceIds[place.id]) ||
                    Boolean(savedNamesLower[place.name.trim().toLowerCase()]) ||
                    dupInfo?.strength === 'exact';
                  const isPossibleDup = !isSaved && dupInfo?.strength === 'possible';
                  const emailInfo = emailMap[place.id];
                  const effectiveEmail = getEffectiveEmail(place);
                  const safeWeb = safeExternalUrl(place.website);

                  return (
                    <li
                      key={place.id}
                      ref={(el) => {
                        listRefs.current[place.id] = el;
                      }}
                      className={`p-4 transition-colors ${
                        isSelected ? 'bg-[#0C2447]' : 'hover:bg-[#091B38]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <SectorIconBadge sector={place.sector} size="md" />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlaceId(place.id);
                                mapRef.current?.setView([place.lat, place.lng], Math.max(mapRef.current.getZoom(), 15), {
                                  animate: true,
                                });
                              }}
                              className="text-left text-sm font-semibold text-white hover:text-[#00D4FF] transition-colors truncate block cursor-pointer"
                            >
                              {place.name}
                            </button>
                            <span className="font-mono text-[11px] font-semibold text-[#00D4FF] tabular-nums shrink-0">
                              {formatDistance(place.distanceMeters)}
                            </span>
                          </div>
                          {isPossibleDup && dupInfo && (
                            <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-200">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Doublon possible ({dupInfo.reason})
                            </div>
                          )}

                          <div className="mt-0.5 text-xs text-slate-400 truncate">
                            {place.address || place.city || place.typeLabel}
                          </div>

                          {/* Contact info */}
                          <div className="mt-2.5 space-y-1 text-xs">
                            <div className="flex items-center gap-2 text-slate-200">
                              <Phone className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                              {place.phone ? (
                                <a
                                  href={buildTelHref(place.phone)}
                                  className="font-mono tabular-nums hover:text-[#00D4FF]"
                                >
                                  {place.phone}
                                </a>
                              ) : (
                                <span className="text-slate-500">Téléphone non renseigné</span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 min-w-0">
                              <Mail className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                              {effectiveEmail ? (
                                <a
                                  href={buildMailtoHref(effectiveEmail)}
                                  className="text-lime-300 hover:underline truncate"
                                >
                                  {effectiveEmail}
                                </a>
                              ) : emailInfo?.status === 'loading' ? (
                                <span className="text-cyan-300 inline-flex items-center gap-1.5">
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  Recherche sur le site officiel...
                                </span>
                              ) : emailInfo?.status === 'not_found' ? (
                                <span className="text-slate-500">Email non publié sur le site</span>
                              ) : emailInfo?.status === 'unreachable' ? (
                                <span className="text-slate-500">Site inaccessible</span>
                              ) : safeWeb ? (
                                <button
                                  type="button"
                                  onClick={() => lookupEmailForPlace(place)}
                                  className="text-cyan-300 hover:text-cyan-100 underline underline-offset-2 cursor-pointer"
                                >
                                  Rechercher l’email sur le site web
                                </button>
                              ) : (
                                <span className="text-slate-500">Aucun email ni site répertorié</span>
                              )}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAddPlace(place, false)}
                              disabled={isSaved}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                isSaved
                                  ? 'bg-emerald-500/15 border border-emerald-500/35 text-lime-300 cursor-default'
                                  : 'growth-gradient-bg text-[#03101F] hover:brightness-105 cursor-pointer'
                              }`}
                            >
                              {isSaved ? (
                                <>
                                  <Check className="h-3.5 w-3.5" />
                                  Enregistré
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                                  Ajouter prospect
                                </>
                              )}
                            </button>

                            {!isSaved && (
                              <button
                                type="button"
                                onClick={() => handleAddPlace(place, true)}
                                className="inline-flex items-center gap-1 rounded-md border border-sky-800/70 px-2.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-[#0E274A] cursor-pointer whitespace-nowrap"
                              >
                                <MessageSquareText className="h-3.5 w-3.5" />
                                Ajouter + Message
                              </button>
                            )}

                            {safeWeb && (
                              <a
                                href={safeWeb}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Ouvrir le site officiel"
                                className="inline-flex items-center gap-1 rounded-md border border-sky-900/70 px-2 py-1.5 text-xs text-slate-300 hover:bg-[#0E274A] hover:text-white"
                              >
                                <Globe className="h-3.5 w-3.5" />
                              </a>
                            )}

                            {safeExternalUrl(place.osmUrl) && (
                              <a
                                href={safeExternalUrl(place.osmUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Voir la fiche OpenStreetMap"
                                className="inline-flex items-center gap-1 rounded-md border border-sky-900/70 px-2 py-1.5 text-xs text-slate-300 hover:bg-[#0E274A] hover:text-white"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Free data attribution */}
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Cartographie et lieux publics fournis gratuitement par{' '}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-slate-300"
        >
          OpenStreetMap
        </a>{' '}
        et recherche d’adresse officielle par la{' '}
        <a
          href="https://adresse.data.gouv.fr/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-slate-300"
        >
          Base Adresse Nationale
        </a>
        . Les emails complémentaires éventuels sont lus sur les pages publiques des sites officiels à votre demande ; vérifiez chaque contact avant prospection.
      </p>
      </div>
    </div>
  );
}
