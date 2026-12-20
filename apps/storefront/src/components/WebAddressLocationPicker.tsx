'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { INDIAN_STATES } from '@gso/shared';

export interface WebResolvedAddress {
  line1?: string;
  line2?: string;
  city?: string;
  stateCode?: string;
  pincode?: string;
  lat?: number;
  lon?: number;
  displayLabel?: string;
}

export const WEB_ADDRESS_LABELS = ['Home', 'Work', 'Hostel / PG', 'Gift / Friend'] as const;

const NANDED_EXPRESS_PINS = new Set([
  '431601',
  '431602',
  '431603',
  '431604',
  '431605',
  '431606',
]);

const NANDED_COORDS = { lat: 19.1383, lon: 77.321 };

interface NominatimAddress {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
}

interface NominatimRow {
  display_name: string;
  lat: string;
  lon: string;
  address?: NominatimAddress;
}

interface PostOfficeItem {
  Name: string;
  District: string;
  State: string;
}

function matchIndianStateCode(rawState?: string): string | undefined {
  if (!rawState) return undefined;
  const clean = rawState.trim().toLowerCase();
  const found = INDIAN_STATES.find(
    (s) => s.name.toLowerCase() === clean || clean.includes(s.name.toLowerCase()),
  );
  return found?.code;
}

function extractNominatimParts(
  addr: NominatimAddress | undefined,
  fallbackLabel?: string,
): WebResolvedAddress {
  const street = [addr?.house_number, addr?.road]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));
  const area = [addr?.neighbourhood, addr?.suburb, addr?.city_district]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));

  const uniqueStreet = Array.from(new Set(street));
  const uniqueArea = Array.from(new Set(area)).filter((a) => !uniqueStreet.includes(a));
  const city =
    addr?.city || addr?.town || addr?.village || addr?.state_district || addr?.county || '';
  const cleanPin = (addr?.postcode ?? '').replace(/\D/g, '').slice(0, 6);
  const fallbackParts = (fallbackLabel ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const line1 =
    uniqueStreet.length > 0
      ? uniqueStreet.join(', ')
      : uniqueArea.length === 0
        ? fallbackParts[0] || undefined
        : undefined;
  const line2 =
    uniqueArea.length > 0
      ? uniqueArea.join(', ')
      : fallbackParts.length > 1 && fallbackParts[0] !== line1
        ? fallbackParts.slice(0, 2).join(', ')
        : undefined;

  return {
    line1,
    line2,
    city: city.trim() || undefined,
    stateCode: matchIndianStateCode(addr?.state),
    pincode: /^[1-9]\d{5}$/.test(cleanPin) ? cleanPin : undefined,
    displayLabel: fallbackLabel,
  };
}

function parseGoogleMapsUrl(
  raw: string,
): { lat: number; lon: number; isShort?: boolean } | null {
  const text = raw.trim();
  if (!text) return null;

  const valid = (lat: number, lon: number) =>
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;

  const bang = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bang) {
    const lat = Number(bang[1]);
    const lon = Number(bang[2]);
    if (valid(lat, lon)) return { lat, lon };
  }

  const at = text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (at) {
    const lat = Number(at[1]);
    const lon = Number(at[2]);
    if (valid(lat, lon)) return { lat, lon };
  }

  const query = text.match(/[?&](?:q|query|ll)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i);
  if (query) {
    const lat = Number(query[1]);
    const lon = Number(query[2]);
    if (valid(lat, lon)) return { lat, lon };
  }

  const plain = text.match(/^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/);
  if (plain) {
    const lat = Number(plain[1]);
    const lon = Number(plain[2]);
    if (valid(lat, lon)) return { lat, lon };
  }

  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(text)) {
    return { lat: 0, lon: 0, isShort: true };
  }
  return null;
}

function buildWebLeafletHtml(lat: number, lon: number): string {
  const sLat = Number.isFinite(lat) ? lat.toFixed(6) : '19.138300';
  const sLon = Number.isFinite(lon) ? lon.toFixed(6) : '77.321000';
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#eef2f6;font-family:system-ui,sans-serif;}
    .hint{position:absolute;bottom:8px;left:8px;z-index:900;background:rgba(11,29,58,0.92);color:#facc15;font-size:11px;font-weight:700;padding:5px 9px;border-radius:7px;pointer-events:none;}
    .fallback{display:none;padding:18px;text-align:center;color:#334155;font-size:12px;}
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="hint">Click anywhere or drag pin to exact house / shop</div>
  <div id="fallback" class="fallback">Map preview unavailable offline. Use search, pincode, or Google Maps link above.</div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function(){
      if(typeof L==='undefined'){document.getElementById('map').style.display='none';document.getElementById('fallback').style.display='block';return;}
      var map=L.map('map',{zoomControl:true}).setView([${sLat},${sLon}],15);
      var street=L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',{maxZoom:20,attribution:'&copy; OpenStreetMap &copy; CARTO'});
      var sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'&copy; Esri'});
      street.addTo(map);
      var marker=L.marker([${sLat},${sLon}],{draggable:true}).addTo(map);
      function emit(lt,ln){try{window.parent.postMessage({source:'gso-web-map',lat:lt,lon:ln},'*');}catch(e){}}
      map.on('click',function(e){marker.setLatLng(e.latlng);emit(e.latlng.lat,e.latlng.lng);});
      marker.on('dragend',function(){var p=marker.getLatLng();emit(p.lat,p.lng);});
      window.addEventListener('message',function(ev){
        var m=ev.data; if(!m||m.target!=='gso-web-map') return;
        if(m.type==='set-view'&&typeof m.lat==='number'&&typeof m.lon==='number'){
          marker.setLatLng([m.lat,m.lon]); map.setView([m.lat,m.lon],m.zoom||16);
        } else if(m.type==='set-layer'){
          if(m.layer==='satellite'){if(map.hasLayer(street))map.removeLayer(street);if(!map.hasLayer(sat))sat.addTo(map);}
          else{if(map.hasLayer(sat))map.removeLayer(sat);if(!map.hasLayer(street))street.addTo(map);}
        }
      });
      setTimeout(function(){map.invalidateSize();try{window.parent.postMessage({source:'gso-web-map',type:'ready'},'*');}catch(e){}},160);
    })();
  </script>
</body>
</html>`;
}

export function WebAddressTypeChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {WEB_ADDRESS_LABELS.map((item) => {
        const active = value === item;
        return (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
              active
                ? 'border-gold-500 bg-navy-900 text-gold-400'
                : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
            }`}
          >
            {item}
          </button>
        );
      })}
    </div>
  );
}

export function WebAddressLocationPicker({
  currentLine1,
  currentCity,
  currentPincode,
  onApplyAddress,
}: {
  currentLine1: string;
  currentLine2?: string;
  currentCity: string;
  currentPincode: string;
  onApplyAddress: (resolved: WebResolvedAddress) => void;
}) {
  const [locating, setLocating] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [gmapPaste, setGmapPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [searching, setSearching] = useState(false);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [layer, setLayer] = useState<'street' | 'satellite'>('street');
  const [results, setResults] = useState<WebResolvedAddress[]>([]);
  const [postOffices, setPostOffices] = useState<PostOfficeItem[]>([]);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinned, setPinned] = useState<WebResolvedAddress | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modalMsg, setModalMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const lookupStampRef = useRef(0);
  const pinnedRef = useRef<WebResolvedAddress | null>(null);
  pinnedRef.current = pinned;
  const initialPinRef = useRef(currentPincode.replace(/\D/g, ''));
  const changedPinRef = useRef(false);
  const onApplyRef = useRef(onApplyAddress);
  onApplyRef.current = onApplyAddress;

  const srcDoc = useMemo(
    () => buildWebLeafletHtml(NANDED_COORDS.lat, NANDED_COORDS.lon),
    [],
  );

  useEffect(() => {
    const cleanPin = currentPincode.replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      setPinError(null);
      return;
    }
    let active = true;
    const isUserChanged = changedPinRef.current || cleanPin !== initialPinRef.current;
    if (cleanPin !== initialPinRef.current) changedPinRef.current = true;

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
        const json = (await res.json()) as Array<{ Status?: string; PostOffice?: PostOfficeItem[] }>;
        if (!active) return;
        const offices = json?.[0]?.PostOffice ?? [];
        if (json?.[0]?.Status === 'Success' && offices.length > 0) {
          setPinError(null);
          if (isUserChanged) {
            onApplyRef.current({
              city: offices[0]!.District,
              stateCode: matchIndianStateCode(offices[0]!.State),
              pincode: cleanPin,
            });
          }
        } else {
          setPinError(`Pincode ${cleanPin} could not be verified — check digits.`);
        }
      } catch {
        // Offline / API error — keep manual entry intact
      }
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [currentPincode]);

  const serviceability = useMemo(() => {
    const cleanPin = currentPincode.replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) return null;
    if (pinError) return { tone: 'warn' as const, text: pinError };
    if (NANDED_EXPRESS_PINS.has(cleanPin) || currentCity.trim().toLowerCase().includes('nanded')) {
      return {
        tone: 'express' as const,
        text: `1-Day Nanded Express Delivery Eligible (${cleanPin}) · COD & UPI Ready`,
      };
    }
    return {
      tone: 'courier' as const,
      text: `Pan-India Courier (${cleanPin}) · ${currentCity || 'Verified Pincode'} · COD & UPI`,
    };
  }, [currentPincode, currentCity, pinError]);

  function panMapTo(lat: number, lon: number, zoom = 16) {
    iframeRef.current?.contentWindow?.postMessage(
      { target: 'gso-web-map', type: 'set-view', lat, lon, zoom },
      '*',
    );
  }

  function switchLayer(next: 'street' | 'satellite') {
    setLayer(next);
    iframeRef.current?.contentWindow?.postMessage(
      { target: 'gso-web-map', type: 'set-layer', layer: next },
      '*',
    );
  }

  async function reverseGeocode(lat: number, lon: number): Promise<WebResolvedAddress> {
    const stamp = Date.now();
    lookupStampRef.current = stamp;
    setReverseLoading(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&addressdetails=1`,
        { headers: { Accept: 'application/json' } },
      );
      if (!res.ok) throw new Error('Reverse failed');
      const json = (await res.json()) as { display_name?: string; address?: NominatimAddress };
      if (lookupStampRef.current !== stamp) return { lat, lon };
      return { ...extractNominatimParts(json.address, json.display_name), lat, lon };
    } catch {
      return { lat, lon, displayLabel: `Pinned (${lat.toFixed(5)}, ${lon.toFixed(5)})` };
    } finally {
      if (lookupStampRef.current === stamp) setReverseLoading(false);
    }
  }

  useEffect(() => {
    if (!modalOpen) return;
    function onMsg(ev: MessageEvent) {
      const data = ev.data as { source?: string; type?: string; lat?: number; lon?: number } | undefined;
      if (!data || data.source !== 'gso-web-map') return;
      if (data.type === 'ready') {
        const cur = pinnedRef.current;
        if (cur?.lat !== undefined && cur?.lon !== undefined) {
          panMapTo(cur.lat, cur.lon, 16);
        }
        return;
      }
      if (typeof data.lat === 'number' && typeof data.lon === 'number') {
        setModalMsg(null);
        setPinned((prev) => ({
          ...prev,
          lat: data.lat,
          lon: data.lon,
          displayLabel: prev?.displayLabel || `Pinned (${data.lat!.toFixed(5)}, ${data.lon!.toFixed(5)})`,
        }));
        void reverseGeocode(data.lat, data.lon).then(setPinned);
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [modalOpen]);

  function handleUseGps() {
    setStatusMsg(null);
    if (!navigator.geolocation) {
      setStatusMsg({ type: 'err', text: 'Browser GPS unavailable. Use "Pick Pin on Map".' });
      setModalOpen(true);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        try {
          const parsed = await reverseGeocode(lat, lon);
          onApplyAddress(parsed);
          setPinned(parsed);
          panMapTo(lat, lon, 17);
          setStatusMsg({
            type: 'ok',
            text: `Location detected${parsed.city ? ` (${parsed.city})` : ''}. Add flat/house no. if needed.`,
          });
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        setStatusMsg({
          type: 'err',
          text: err.message || 'Location permission denied. Use "Pick Pin on Map".',
        });
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function handleSearch(overrideQuery?: string) {
    const query =
      (overrideQuery ?? searchText).trim() ||
      [currentLine1.trim(), currentCity.trim(), currentPincode.trim()].filter(Boolean).join(', ');
    if (!query) {
      setModalMsg({ type: 'err', text: 'Enter a 6-digit pincode, area, or landmark.' });
      return;
    }
    setSearching(true);
    setModalMsg(null);
    try {
      const cleanPin = query.replace(/\D/g, '');
      const isPin = /^[1-9]\d{5}$/.test(cleanPin);
      let offices: PostOfficeItem[] = [];
      if (isPin) {
        try {
          const r = await fetch(`https://api.postalpincode.in/pincode/${cleanPin.slice(0, 6)}`);
          const j = (await r.json()) as Array<{ Status?: string; PostOffice?: PostOfficeItem[] }>;
          if (j?.[0]?.Status === 'Success' && j[0].PostOffice) {
            offices = j[0].PostOffice.slice(0, 8);
          }
        } catch {
          offices = [];
        }
      }
      setPostOffices(offices);

      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&limit=5&q=${encodeURIComponent(query)}`,
        { headers: { Accept: 'application/json' } },
      );
      const rows = (await nomRes.json()) as NominatimRow[];
      let mapped: WebResolvedAddress[] = Array.isArray(rows)
        ? rows.map((row) => ({
            ...extractNominatimParts(row.address, row.display_name),
            lat: Number(row.lat),
            lon: Number(row.lon),
          }))
        : [];

      if (mapped.length === 0 && isPin && offices.length > 0) {
        const pin6 = cleanPin.slice(0, 6);
        mapped = offices.slice(0, 3).map((po) => ({
          line2: po.Name,
          city: po.District,
          stateCode: matchIndianStateCode(po.State),
          pincode: pin6,
          displayLabel: `${po.Name}, ${po.District}, ${po.State} - ${pin6}`,
        }));
      }

      setResults(mapped);
      if (mapped[0]) {
        setPinned(mapped[0]);
        if (mapped[0].lat !== undefined && mapped[0].lon !== undefined) {
          panMapTo(mapped[0].lat, mapped[0].lon, 15);
        }
      } else if (!isPin) {
        setModalMsg({
          type: 'err',
          text: `No map results for "${query}". Tap the map directly or paste a Google Maps link.`,
        });
      }
    } catch {
      setModalMsg({ type: 'err', text: 'Search unavailable right now. Tap the map directly.' });
    } finally {
      setSearching(false);
    }
  }

  async function selectOffice(po: PostOfficeItem, pin: string) {
    const base: WebResolvedAddress = {
      line2: po.Name,
      city: po.District,
      stateCode: matchIndianStateCode(po.State),
      pincode: pin,
      displayLabel: `${po.Name}, ${po.District}, ${po.State} - ${pin}`,
    };
    setPinned(base);
    setModalMsg({ type: 'ok', text: `Selected ${po.Name} (${pin}). Confirm pin below.` });
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(
          `${po.Name}, ${po.District}, ${po.State}, India`,
        )}`,
      );
      const rows = (await r.json()) as NominatimRow[];
      if (rows?.[0]) {
        const lat = Number(rows[0].lat);
        const lon = Number(rows[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          setPinned({ ...base, lat, lon });
          panMapTo(lat, lon, 16);
        }
      }
    } catch {
      // Keep base locality
    }
  }

  async function applyGmapPaste() {
    setModalMsg(null);
    const parsed = parseGoogleMapsUrl(gmapPaste);
    if (!parsed) {
      setModalMsg({
        type: 'err',
        text: 'Paste a Google Maps URL with "@lat,lng" or plain coordinates like "19.1383, 77.3210".',
      });
      return;
    }
    if (parsed.isShort) {
      setModalMsg({
        type: 'err',
        text: 'Short maps.app.goo.gl link — open it once in your browser and paste the full URL with "@lat,lng".',
      });
      return;
    }
    panMapTo(parsed.lat, parsed.lon, 17);
    const resolved = await reverseGeocode(parsed.lat, parsed.lon);
    setPinned(resolved);
    setShowPaste(false);
    setModalMsg({
      type: 'ok',
      text: `Pinned Google Maps coordinates (${parsed.lat.toFixed(4)}, ${parsed.lon.toFixed(4)}).`,
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          className="flex-1 rounded-lg bg-gold-500 px-3 py-2 text-xs font-extrabold text-navy-950 transition hover:bg-gold-400 disabled:opacity-60"
        >
          {locating ? 'Locating GPS...' : '📍 Use Current Location'}
        </button>
        <button
          type="button"
          onClick={() => {
            setModalMsg(null);
            const init = currentPincode.trim() || currentCity.trim();
            if (!searchText && init) setSearchText(init);
            setModalOpen(true);
            if (pinned?.lat !== undefined && pinned?.lon !== undefined) {
              setTimeout(() => panMapTo(pinned.lat!, pinned.lon!, 16), 240);
            } else if (init && results.length === 0) {
              setTimeout(() => void handleSearch(init), 220);
            }
          }}
          className="flex-1 rounded-lg bg-navy-900 px-3 py-2 text-xs font-bold text-gold-400 transition hover:bg-navy-800"
        >
          🗺️ Pick Pin on Map
        </button>
      </div>

      {serviceability ? (
        <div
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
            serviceability.tone === 'express'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : serviceability.tone === 'warn'
                ? 'border-rose-300 bg-rose-50 text-rose-700'
                : 'border-navy-100 bg-navy-50 text-navy-900'
          }`}
        >
          {serviceability.text}
        </div>
      ) : null}

      {pinned?.lat !== undefined && pinned?.lon !== undefined ? (
        <div className="text-[11px] font-semibold text-emerald-700">
          ✓ GPS Pin attached ({pinned.lat.toFixed(4)}, {pinned.lon.toFixed(4)}) for doorstep delivery
        </div>
      ) : null}

      {statusMsg ? (
        <div
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
            statusMsg.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-rose-300 bg-rose-50 text-rose-700'
          }`}
        >
          {statusMsg.text}
        </div>
      ) : null}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gold-500 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-navy-900 px-5 py-3 text-white">
              <div>
                <h3 className="text-sm font-extrabold">Pick Delivery Pin on Map</h3>
                <p className="text-[11px] text-gold-400">
                  Click/drag pin, search 6-digit pincode, or paste a Google Maps link
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg bg-navy-800 px-2.5 py-1 text-xs font-bold text-white hover:bg-navy-700"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-100 p-3">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearch();
                  }
                }}
                placeholder="Search 6-digit pincode, street, or landmark..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-navy-900"
              />
              <button
                type="button"
                onClick={() => void handleSearch()}
                disabled={searching}
                className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
              >
                {searching ? '...' : 'Search'}
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => switchLayer('street')}
                    className={`px-3 py-1 ${
                      layer === 'street' ? 'bg-navy-900 text-gold-400' : 'bg-slate-50 text-slate-600'
                    }`}
                  >
                    Street
                  </button>
                  <button
                    type="button"
                    onClick={() => switchLayer('satellite')}
                    className={`px-3 py-1 ${
                      layer === 'satellite'
                        ? 'bg-navy-900 text-gold-400'
                        : 'bg-slate-50 text-slate-600'
                    }`}
                  >
                    Satellite
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPaste((v) => !v)}
                  className="rounded-lg border border-gold-500 bg-gold-50 px-3 py-1 text-xs font-bold text-navy-900 hover:bg-gold-100"
                >
                  Paste Google Maps Link
                </button>

                <a
                  href={
                    pinned?.lat !== undefined && pinned?.lon !== undefined
                      ? `https://www.google.com/maps/search/?api=1&query=${pinned.lat},${pinned.lon}`
                      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          [currentLine1, currentCity, currentPincode].filter(Boolean).join(', ') ||
                            'Nanded, Maharashtra',
                        )}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto rounded-lg bg-navy-900 px-3 py-1 text-xs font-bold text-gold-400 hover:bg-navy-800"
                >
                  Open Google Maps ↗
                </a>
              </div>

              {showPaste ? (
                <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-medium text-slate-600">
                    Copy URL from Google Maps address bar (containing @lat,lng) and paste below:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={gmapPaste}
                      onChange={(e) => setGmapPaste(e.target.value)}
                      placeholder="https://maps.google.com/.../@19.1383,77.3210..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void applyGmapPaste()}
                      className="rounded-lg bg-gold-500 px-3 py-1.5 text-xs font-extrabold text-navy-950"
                    >
                      Pin
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="overflow-hidden rounded-xl border border-navy-100">
                <iframe
                  ref={iframeRef}
                  srcDoc={srcDoc}
                  title="Delivery location map picker"
                  className="block h-60 w-full border-0"
                />
              </div>

              {modalMsg ? (
                <div
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    modalMsg.type === 'ok'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-rose-300 bg-rose-50 text-rose-700'
                  }`}
                >
                  {modalMsg.text}
                </div>
              ) : null}

              {postOffices.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500">
                    Select Locality / Post Office
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {postOffices.map((po, idx) => (
                      <button
                        key={`${po.Name}-${idx}`}
                        type="button"
                        onClick={() =>
                          void selectOffice(po, searchText.replace(/\D/g, '').slice(0, 6))
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                          pinned?.line2 === po.Name
                            ? 'border-gold-500 bg-navy-900 text-gold-400'
                            : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                        }`}
                      >
                        {po.Name}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {results.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500">Search Matches</div>
                  {results.map((item, i) => (
                    <button
                      key={`${item.displayLabel ?? 'res'}-${i}`}
                      type="button"
                      onClick={() => {
                        setPinned(item);
                        if (item.lat !== undefined && item.lon !== undefined) {
                          panMapTo(item.lat, item.lon, 16);
                        }
                      }}
                      className={`block w-full rounded-xl border p-2.5 text-left text-xs ${
                        pinned?.displayLabel === item.displayLabel
                          ? 'border-gold-500 bg-gold-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold text-navy-900">{item.displayLabel}</div>
                      <div className="text-[11px] text-slate-500">
                        {[item.city, item.pincode].filter(Boolean).join(' · ') || 'India'}
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}

              {pinned ? (
                <div className="space-y-2 rounded-xl border border-gold-500 bg-navy-50 p-3">
                  <div className="text-xs font-bold text-navy-900">
                    {reverseLoading ? 'Reading street details...' : 'Selected Address Preview'}
                  </div>
                  <div className="text-xs font-semibold text-navy-900">
                    {[pinned.line1, pinned.line2, pinned.city, pinned.pincode]
                      .filter(Boolean)
                      .join(', ') ||
                      pinned.displayLabel ||
                      'Pin selected'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyAddress(pinned);
                      setStatusMsg({
                        type: 'ok',
                        text: `Updated address${pinned.city ? ` (${pinned.city}${pinned.pincode ? ` - ${pinned.pincode}` : ''})` : ''}.`,
                      });
                      setModalOpen(false);
                    }}
                    className="w-full rounded-xl bg-gold-500 py-2.5 text-xs font-extrabold text-navy-950 hover:bg-gold-400"
                  >
                    Confirm &amp; Update Address ✓
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
