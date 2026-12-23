import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from './AppTextInput';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../theme/colors';
import { MOBILE_INDIAN_STATES } from '../types/catalog';

export const ADDRESS_LABELS = ['Home', 'Work', 'Hostel / PG', 'Gift / Friend'] as const;

export function AddressTypeChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <View style={styles.typeRow}>
      {ADDRESS_LABELS.map((item) => {
        const active = value === item;
        return (
          <TouchableOpacity
            key={item}
            onPress={() => onChange(item)}
            style={[styles.typeChip, active && styles.typeChipActive]}
          >
            <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
              {item}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export interface ResolvedLocationAddress {
  line1?: string;
  line2?: string;
  city?: string;
  stateCode?: string;
  pincode?: string;
  lat?: number;
  lon?: number;
  displayLabel?: string;
}

interface AddressLocationPickerProps {
  currentLine1: string;
  currentLine2?: string;
  currentCity: string;
  currentPincode: string;
  onApplyAddress: (resolved: ResolvedLocationAddress) => void;
}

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

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: NominatimAddress;
}

interface PostOfficeItem {
  Name: string;
  District: string;
  State: string;
  Pincode?: string;
}

const NANDED_DEFAULT_COORDS = { lat: 19.1383, lon: 77.321 };
const GOOGLE_MAPS_API_KEY = (
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? ''
).trim();

const NANDED_EXPRESS_PINS = new Set([
  '431601',
  '431602',
  '431603',
  '431604',
  '431605',
  '431606',
]);

function matchStateCode(rawState?: string): string | undefined {
  if (!rawState) return undefined;
  const clean = rawState.trim().toLowerCase();
  const found = MOBILE_INDIAN_STATES.find(
    (s) => s.name.toLowerCase() === clean || clean.includes(s.name.toLowerCase()),
  );
  return found?.code;
}

function extractAddressParts(
  addr: NominatimAddress | undefined,
  fallbackLabel?: string,
): ResolvedLocationAddress {
  const streetParts = [addr?.house_number, addr?.road]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));

  const areaParts = [addr?.neighbourhood, addr?.suburb, addr?.city_district]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));

  const uniqueStreet = Array.from(new Set(streetParts));
  const uniqueArea = Array.from(new Set(areaParts)).filter(
    (a) => !uniqueStreet.includes(a),
  );

  const city =
    addr?.city ||
    addr?.town ||
    addr?.village ||
    addr?.state_district ||
    addr?.county ||
    '';
  const cleanPin = (addr?.postcode ?? '').replace(/\D/g, '').slice(0, 6);

  const fallbackParts = (fallbackLabel ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const resolvedLine1 =
    uniqueStreet.length > 0
      ? uniqueStreet.join(', ')
      : uniqueArea.length === 0
        ? fallbackParts[0] || undefined
        : undefined;

  const resolvedLine2 =
    uniqueArea.length > 0
      ? uniqueArea.join(', ')
      : fallbackParts.length > 1 && fallbackParts[0] !== resolvedLine1
        ? fallbackParts.slice(0, 2).join(', ')
        : undefined;

  return {
    line1: resolvedLine1,
    line2: resolvedLine2,
    city: city.trim() || undefined,
    stateCode: matchStateCode(addr?.state),
    pincode: /^[1-9]\d{5}$/.test(cleanPin) ? cleanPin : undefined,
    displayLabel: fallbackLabel,
  };
}

function parseGoogleMapsCoordinates(
  rawInput: string,
): { lat: number; lon: number; isShortLink?: boolean } | null {
  const text = rawInput.trim();
  if (!text) return null;

  const isValidCoord = (lat: number, lon: number) =>
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;

  // 1. Exact Google Maps pin syntax (!3dLAT!4dLON)
  const bangMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) {
    const lat = Number(bangMatch[1]);
    const lon = Number(bangMatch[2]);
    if (isValidCoord(lat, lon)) return { lat, lon };
  }

  // 2. Viewport / place URL syntax (@LAT,LON)
  const atMatch = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lon = Number(atMatch[2]);
    if (isValidCoord(lat, lon)) return { lat, lon };
  }

  // 3. Query param syntax (?q=LAT,LON / ?query=LAT%2CLON / ?ll=LAT,LON) or Android geo:LAT,LON
  const queryMatch = text.match(
    /(?:[?&](?:q|query|ll)=|geo:)(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i,
  );
  if (queryMatch) {
    const lat = Number(queryMatch[1]);
    const lon = Number(queryMatch[2]);
    if (isValidCoord(lat, lon)) return { lat, lon };
  }

  // 4. Plain "lat, lon"
  const plainMatch = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lon = Number(plainMatch[2]);
    if (isValidCoord(lat, lon)) return { lat, lon };
  }

  if (/maps\.app\.goo\.gl|goo\.gl\/maps/i.test(text)) {
    return { lat: 0, lon: 0, isShortLink: true };
  }

  return null;
}

function buildInteractiveLeafletHtml(initialLat: number, initialLon: number): string {
  const safeLat = Number.isFinite(initialLat) ? initialLat.toFixed(6) : '19.138300';
  const safeLon = Number.isFinite(initialLon) ? initialLon.toFixed(6) : '77.321000';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #eef2f6; font-family: system-ui, -apple-system, sans-serif; }
    .hint {
      position: absolute; bottom: 8px; left: 8px; z-index: 900;
      background: rgba(11, 29, 58, 0.9); color: #f6c945;
      font-size: 11px; font-weight: 700; padding: 5px 9px; border-radius: 7px;
      pointer-events: none; box-shadow: 0 2px 8px rgba(0,0,0,0.2);
    }
    .fallback {
      display: none; padding: 18px; text-align: center; color: #334155; font-size: 12px;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="hint">Tap anywhere or drag pin to exact house / shop</div>
  <div id="fallback" class="fallback">Interactive map could not load right now. Use Area Search, Pincode, or Paste Google Maps Link above.</div>
  <script src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      function bootMap() {
        if (typeof L === 'undefined') {
          document.getElementById('map').style.display = 'none';
          document.getElementById('fallback').style.display = 'block';
          return;
        }
        var map = L.map('map', { zoomControl: true }).setView([${safeLat}, ${safeLon}], 15);
        var cartoLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
          maxZoom: 20,
          attribution: '&copy; OpenStreetMap &copy; CARTO'
        });
        var osmFallbackLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap'
        });
        var satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          maxZoom: 19,
          attribution: '&copy; Esri'
        });

        var tileErrors = 0;
        var activeStreetLayer = cartoLayer;
        cartoLayer.on('tileerror', function () {
          tileErrors += 1;
          if (tileErrors >= 3 && activeStreetLayer === cartoLayer && map.hasLayer(cartoLayer)) {
            map.removeLayer(cartoLayer);
            osmFallbackLayer.addTo(map);
            activeStreetLayer = osmFallbackLayer;
          }
        });
        activeStreetLayer.addTo(map);

        var marker = L.marker([${safeLat}, ${safeLon}], { draggable: true }).addTo(map);

        function emitPin(lat, lng) {
          try {
            window.parent.postMessage({ source: 'gso-leaflet-map', lat: lat, lon: lng }, '*');
          } catch (e) {}
        }

        map.on('click', function (e) {
          marker.setLatLng(e.latlng);
          emitPin(e.latlng.lat, e.latlng.lng);
        });

        marker.on('dragend', function () {
          var pos = marker.getLatLng();
          emitPin(pos.lat, pos.lng);
        });

        window.addEventListener('message', function (ev) {
          var msg = ev.data;
          if (!msg || msg.target !== 'gso-leaflet-map') return;
          if (msg.type === 'set-view' && typeof msg.lat === 'number' && typeof msg.lon === 'number') {
            marker.setLatLng([msg.lat, msg.lon]);
            map.setView([msg.lat, msg.lon], msg.zoom || 16);
          } else if (msg.type === 'set-layer') {
            if (msg.layer === 'satellite') {
              if (map.hasLayer(activeStreetLayer)) map.removeLayer(activeStreetLayer);
              if (!map.hasLayer(satelliteLayer)) satelliteLayer.addTo(map);
            } else {
              if (map.hasLayer(satelliteLayer)) map.removeLayer(satelliteLayer);
              if (!map.hasLayer(activeStreetLayer)) activeStreetLayer.addTo(map);
            }
          }
        });

        setTimeout(function () {
          map.invalidateSize();
          try {
            window.parent.postMessage({ source: 'gso-leaflet-map', type: 'ready' }, '*');
          } catch (e) {}
        }, 160);
      }

      if (typeof L === 'undefined') {
        var alt = document.createElement('script');
        alt.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
        alt.onload = bootMap;
        alt.onerror = bootMap;
        document.body.appendChild(alt);
      } else {
        bootMap();
      }
    })();
  </script>
</body>
</html>`;
}

export function AddressLocationPicker({
  currentLine1,
  currentLine2 = '',
  currentCity,
  currentPincode,
  onApplyAddress,
}: AddressLocationPickerProps) {
  const [locating, setLocating] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [gmapPasteText, setGmapPasteText] = useState('');
  const [showGmapPaste, setShowGmapPaste] = useState(false);
  const [searching, setSearching] = useState(false);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [mapLayer, setMapLayer] = useState<'street' | 'satellite'>('street');
  const [results, setResults] = useState<ResolvedLocationAddress[]>([]);
  const [postOffices, setPostOffices] = useState<PostOfficeItem[]>([]);
  const [inlinePostOffices, setInlinePostOffices] = useState<PostOfficeItem[]>([]);
  const [pinLookupError, setPinLookupError] = useState<string | null>(null);
  const [pinned, setPinned] = useState<ResolvedLocationAddress | null>(null);
  const [initialCenter] = useState(NANDED_DEFAULT_COORDS);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modalMsg, setModalMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const iframeRef = useRef<{ contentWindow?: { postMessage: (data: unknown, targetOrigin: string) => void } } | null>(null);
  const lastLookupRef = useRef<number>(0);
  const pinnedRef = useRef<ResolvedLocationAddress | null>(null);
  pinnedRef.current = pinned;
  const initialPinRef = useRef<string>(currentPincode.replace(/\D/g, ''));
  const hasAutoFilledInitialRef = useRef(false);
  const onApplyRef = useRef(onApplyAddress);
  onApplyRef.current = onApplyAddress;

  const leafletSrcDoc = useMemo(
    () => buildInteractiveLeafletHtml(initialCenter.lat, initialCenter.lon),
    [initialCenter.lat, initialCenter.lon],
  );

  useEffect(() => {
    const cleanPin = currentPincode.replace(/\D/g, '');
    if (!/^[1-9]\d{5}$/.test(cleanPin)) {
      setInlinePostOffices([]);
      setPinLookupError(null);
      return;
    }

    let active = true;
    const isUserChangedPin =
      hasAutoFilledInitialRef.current || cleanPin !== initialPinRef.current;
    if (cleanPin !== initialPinRef.current) {
      hasAutoFilledInitialRef.current = true;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
        const json = (await res.json()) as Array<{
          Status?: string;
          PostOffice?: PostOfficeItem[];
        }>;
        if (!active) return;
        const offices = json?.[0]?.PostOffice ?? [];
        if (json?.[0]?.Status === 'Success' && offices.length > 0) {
          setPinLookupError(null);
          setInlinePostOffices(offices.slice(0, 6));
          if (isUserChangedPin) {
            const first = offices[0]!;
            onApplyRef.current({
              city: first.District,
              stateCode: matchStateCode(first.State),
              pincode: cleanPin,
            });
          }
        } else {
          setInlinePostOffices([]);
          setPinLookupError(`Pincode ${cleanPin} could not be verified. Check digits.`);
        }
      } catch {
        // Offline / API temporarily unavailable — keep manual entry working
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [currentPincode]);

  const serviceability = useMemo(() => {
    const cleanPin = currentPincode.replace(/\D/g, '');
    const cityLower = currentCity.trim().toLowerCase();
    if (!/^[1-9]\d{5}$/.test(cleanPin)) return null;
    if (pinLookupError) {
      return {
        tone: 'warn' as const,
        text: pinLookupError,
      };
    }
    if (NANDED_EXPRESS_PINS.has(cleanPin) || cityLower.includes('nanded')) {
      return {
        tone: 'express' as const,
        text: `Fastest Nanded Delivery Eligible (${cleanPin}) · COD & UPI Ready`,
      };
    }
    return {
      tone: 'courier' as const,
      text: `Pan-India Courier (${cleanPin}) · ${currentCity || 'Verified Pincode'} · COD & UPI`,
    };
  }, [currentPincode, currentCity, pinLookupError]);

  function panMapTo(lat: number, lon: number, zoom = 16) {
    if (Platform.OS !== 'web') return;
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { target: 'gso-leaflet-map', type: 'set-view', lat, lon, zoom },
        '*',
      );
    } catch {
      // Ignore postMessage failures before iframe finishes loading
    }
  }

  function switchMapLayer(nextLayer: 'street' | 'satellite') {
    setMapLayer(nextLayer);
    if (Platform.OS !== 'web') return;
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { target: 'gso-leaflet-map', type: 'set-layer', layer: nextLayer },
        '*',
      );
    } catch {
      // Ignore
    }
  }

  async function reverseGeocodeCoords(lat: number, lon: number): Promise<ResolvedLocationAddress> {
    const requestStamp = Date.now();
    lastLookupRef.current = requestStamp;
    setReverseLoading(true);
    try {
      // 1. Optional Google Geocoding API (used only if user configures EXPO_PUBLIC_GOOGLE_MAPS_API_KEY)
      if (GOOGLE_MAPS_API_KEY) {
        try {
          const gRes = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`,
          );
          const gJson = (await gRes.json()) as {
            status?: string;
            results?: Array<{
              formatted_address?: string;
              address_components?: Array<{ long_name: string; types: string[] }>;
            }>;
          };
          const first = gJson?.results?.[0];
          if (gJson?.status === 'OK' && first && lastLookupRef.current === requestStamp) {
            const comps = first.address_components ?? [];
            const pick = (t: string) => comps.find((c) => c.types.includes(t))?.long_name;
            const streetParts = [pick('street_number'), pick('route'), pick('premise')].filter(
              (v): v is string => Boolean(v),
            );
            const areaParts = [
              pick('sublocality_level_2'),
              pick('sublocality_level_1'),
              pick('neighborhood'),
            ].filter((v): v is string => Boolean(v));
            const cleanPin = (pick('postal_code') ?? '').replace(/\D/g, '').slice(0, 6);
            const city = pick('locality') ?? pick('administrative_area_level_2') ?? '';
            return {
              line1: streetParts.join(', ') || undefined,
              line2: areaParts.join(', ') || undefined,
              city: city || undefined,
              stateCode: matchStateCode(pick('administrative_area_level_1')),
              pincode: /^[1-9]\d{5}$/.test(cleanPin) ? cleanPin : undefined,
              displayLabel: first.formatted_address,
              lat,
              lon,
            };
          }
        } catch {
          // Fall through cleanly to free open providers
        }
      }

      // 2. OpenStreetMap Nominatim reverse geocode
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&addressdetails=1`;
        const res = await fetch(nomUrl, { headers: { Accept: 'application/json' } });
        if (res.ok) {
          const json = (await res.json()) as {
            display_name?: string;
            address?: NominatimAddress;
          };
          if (lastLookupRef.current !== requestStamp) return { lat, lon };
          const parsed = extractAddressParts(json.address, json.display_name);
          if (parsed.city || parsed.pincode || parsed.line2 || parsed.line1) {
            return { ...parsed, lat, lon };
          }
        }
      } catch {
        // Fall through to free CORS-safe Photon & BigDataCloud fallbacks
      }

      // 3. Free Photon (Komoot) reverse fallback
      try {
        const photonRes = await fetch(
          `https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&lang=en`,
          { headers: { Accept: 'application/json' } },
        );
        if (photonRes.ok) {
          const pJson = (await photonRes.json()) as {
            features?: Array<{
              properties?: {
                name?: string;
                street?: string;
                housenumber?: string;
                district?: string;
                locality?: string;
                city?: string;
                county?: string;
                state?: string;
                postcode?: string;
              };
            }>;
          };
          const props = pJson.features?.[0]?.properties;
          if (props && lastLookupRef.current === requestStamp) {
            const addrLike: NominatimAddress = {
              house_number: props.housenumber,
              road: props.street ?? props.name,
              neighbourhood: props.locality,
              suburb: props.district,
              city: props.city ?? props.county,
              state: props.state,
              postcode: props.postcode,
            };
            const label = [props.name, props.district, props.city, props.state, props.postcode]
              .filter(Boolean)
              .join(', ');
            const parsed = extractAddressParts(addrLike, label);
            if (parsed.city || parsed.pincode || parsed.line2) {
              return { ...parsed, lat, lon };
            }
          }
        }
      } catch {
        // Fall through to BigDataCloud
      }

      // 4. BigDataCloud free client-side reverse geocode (no API key or billing needed)
      try {
        const bdcRes = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
        );
        if (bdcRes.ok) {
          const bJson = (await bdcRes.json()) as {
            locality?: string;
            city?: string;
            principalSubdivision?: string;
            postcode?: string;
          };
          if (lastLookupRef.current === requestStamp) {
            const cleanPin = (bJson.postcode ?? '').replace(/\D/g, '').slice(0, 6);
            return {
              line2: bJson.locality && bJson.locality !== bJson.city ? bJson.locality : undefined,
              city: bJson.city || bJson.locality || undefined,
              stateCode: matchStateCode(bJson.principalSubdivision),
              pincode: /^[1-9]\d{5}$/.test(cleanPin) ? cleanPin : undefined,
              displayLabel: [bJson.locality, bJson.city, bJson.principalSubdivision, cleanPin]
                .filter(Boolean)
                .join(', '),
              lat,
              lon,
            };
          }
        }
      } catch {
        // Final fallback below
      }

      return {
        lat,
        lon,
        displayLabel: `Pinned GPS (${lat.toFixed(5)}, ${lon.toFixed(5)})`,
      };
    } finally {
      if (lastLookupRef.current === requestStamp) {
        setReverseLoading(false);
      }
    }
  }

  useEffect(() => {
    if (Platform.OS !== 'web' || !modalOpen) return;
    const win = (globalThis as unknown as {
      addEventListener?: (name: string, fn: (ev: { data?: unknown }) => void) => void;
      removeEventListener?: (name: string, fn: (ev: { data?: unknown }) => void) => void;
    });
    if (!win.addEventListener || !win.removeEventListener) return;

    const handler = (ev: { data?: unknown }) => {
      const payload = ev.data as { source?: string; type?: string; lat?: number; lon?: number } | undefined;
      if (!payload || payload.source !== 'gso-leaflet-map') return;
      if (payload.type === 'ready') {
        const cur = pinnedRef.current;
        if (cur?.lat !== undefined && cur?.lon !== undefined) {
          panMapTo(cur.lat, cur.lon, 16);
        }
        return;
      }
      const lat = payload.lat;
      const lon = payload.lon;
      if (typeof lat !== 'number' || typeof lon !== 'number') return;

      setModalMsg(null);
      setPinned((prev) => ({
        ...prev,
        lat,
        lon,
        displayLabel: prev?.displayLabel || `Pinned (${lat.toFixed(5)}, ${lon.toFixed(5)})`,
      }));
      void reverseGeocodeCoords(lat, lon).then((resolved) => {
        setPinned(resolved);
      });
    };

    win.addEventListener('message', handler);
    return () => {
      win.removeEventListener?.('message', handler);
    };
  }, [modalOpen]);

  async function detectCurrentLocation(fromModal = false) {
    if (fromModal) setModalMsg(null);
    else setStatusMsg(null);

    const setFeedback = (msg: { type: 'ok' | 'err'; text: string }) => {
      if (fromModal) setModalMsg(msg);
      else setStatusMsg(msg);
    };

    const nav = (
      globalThis as {
        navigator?: {
          geolocation?: {
            getCurrentPosition: (
              ok: (pos: { coords: { latitude: number; longitude: number } }) => void,
              err: (error: { code?: number; message?: string }) => void,
              opts?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
            ) => void;
          };
        };
      }
    ).navigator;

    if (!nav?.geolocation) {
      setFeedback({
        type: 'err',
        text: 'GPS unavailable on this device/browser. Search pincode/area or paste a Google Maps link below.',
      });
      if (!fromModal) setModalOpen(true);
      return;
    }

    const requestCoords = (highAccuracy: boolean, timeoutMs: number) =>
      new Promise<{ lat: number; lon: number }>((resolve, reject) => {
        nav.geolocation!.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
          (err) => reject(err),
          { enableHighAccuracy: highAccuracy, timeout: timeoutMs, maximumAge: highAccuracy ? 0 : 60000 },
        );
      });

    setLocating(true);
    try {
      let coords: { lat: number; lon: number };
      try {
        coords = await requestCoords(true, 6000);
      } catch (firstErr) {
        const code = (firstErr as { code?: number })?.code;
        // Code 1 = permission denied; don't retry if user explicitly denied permission
        if (code === 1) throw firstErr;
        coords = await requestCoords(false, 8000);
      }

      const parsed = await reverseGeocodeCoords(coords.lat, coords.lon);
      setPinned(parsed);
      panMapTo(coords.lat, coords.lon, 17);
      if (!fromModal) {
        onApplyAddress(parsed);
      }
      setFeedback({
        type: 'ok',
        text: fromModal
          ? `GPS locked${parsed.city ? ` (${parsed.city})` : ''}. Drag pin to adjust or tap Confirm below.`
          : `Location detected${parsed.city ? ` (${parsed.city})` : ''}. Tap "Pick Pin on Map" to fine-tune.`,
      });
    } catch (err) {
      const geoErr = err as { code?: number; message?: string };
      const hint =
        geoErr?.code === 1
          ? 'Location permission blocked. Allow location in browser/app settings, or tap "Pick Pin on Map" to search your area.'
          : 'Could not lock GPS signal right now. Tap "Pick Pin on Map" to drop a pin or search pincode.';
      setFeedback({ type: 'err', text: hint });
    } finally {
      setLocating(false);
    }
  }

  async function runMapSearch(overrideQuery?: string) {
    const query =
      (overrideQuery ?? searchText).trim() ||
      [currentLine1.trim(), currentCity.trim(), currentPincode.trim()].filter(Boolean).join(', ');

    if (!query) {
      setModalMsg({
        type: 'err',
        text: 'Enter a 6-digit pincode, landmark, area, or city to search.',
      });
      return;
    }

    setSearching(true);
    setModalMsg(null);
    try {
      const cleanPinMatch = query.replace(/\D/g, '');
      const isPinQuery = /^[1-9]\d{5}$/.test(query.trim()) || /^[1-9]\d{5}$/.test(cleanPinMatch);
      let fetchedOffices: PostOfficeItem[] = [];

      if (isPinQuery) {
        const pinOnly = cleanPinMatch.slice(0, 6);
        try {
          const pinRes = await fetch(`https://api.postalpincode.in/pincode/${pinOnly}`);
          const pinJson = (await pinRes.json()) as Array<{
            Status?: string;
            PostOffice?: PostOfficeItem[];
          }>;
          const offices = pinJson?.[0]?.PostOffice ?? [];
          if (pinJson?.[0]?.Status === 'Success' && offices.length > 0) {
            fetchedOffices = offices.slice(0, 8);
          }
        } catch {
          fetchedOffices = [];
        }
      }
      setPostOffices(fetchedOffices);

      let mapped: ResolvedLocationAddress[] = [];

      // 1. Optional Google Geocoding API forward search
      if (GOOGLE_MAPS_API_KEY) {
        try {
          const gRes = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&region=in&key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`,
          );
          const gJson = (await gRes.json()) as {
            status?: string;
            results?: Array<{
              formatted_address?: string;
              geometry?: { location?: { lat: number; lng: number } };
              address_components?: Array<{ long_name: string; types: string[] }>;
            }>;
          };
          if (gJson?.status === 'OK' && Array.isArray(gJson.results)) {
            mapped = gJson.results.slice(0, 5).map((r) => {
              const comps = r.address_components ?? [];
              const pick = (t: string) => comps.find((c) => c.types.includes(t))?.long_name;
              const cleanPin = (pick('postal_code') ?? '').replace(/\D/g, '').slice(0, 6);
              return {
                line1: [pick('street_number'), pick('route')].filter(Boolean).join(', ') || undefined,
                line2:
                  [pick('sublocality_level_2'), pick('sublocality_level_1')].filter(Boolean).join(', ') ||
                  undefined,
                city: pick('locality') ?? pick('administrative_area_level_2') ?? undefined,
                stateCode: matchStateCode(pick('administrative_area_level_1')),
                pincode: /^[1-9]\d{5}$/.test(cleanPin) ? cleanPin : undefined,
                lat: r.geometry?.location?.lat,
                lon: r.geometry?.location?.lng,
                displayLabel: r.formatted_address,
              };
            });
          }
        } catch {
          mapped = [];
        }
      }

      // 2. Photon (Komoot) OSM forward search (fast & autocomplete-friendly)
      if (mapped.length === 0) {
        try {
          const photonRes = await fetch(
            `https://photon.komoot.io/api/?q=${encodeURIComponent(`${query}, India`)}&limit=5`,
            { headers: { Accept: 'application/json' } },
          );
          if (photonRes.ok) {
            const pJson = (await photonRes.json()) as {
              features?: Array<{
                geometry?: { coordinates?: [number, number] };
                properties?: {
                  name?: string;
                  street?: string;
                  housenumber?: string;
                  district?: string;
                  locality?: string;
                  city?: string;
                  county?: string;
                  state?: string;
                  postcode?: string;
                };
              }>;
            };
            mapped = (pJson.features ?? [])
              .filter((f) => Array.isArray(f.geometry?.coordinates))
              .map((f) => {
                const [lon, lat] = f.geometry!.coordinates!;
                const props = f.properties ?? {};
                const addrLike: NominatimAddress = {
                  house_number: props.housenumber,
                  road: props.street ?? props.name,
                  neighbourhood: props.locality,
                  suburb: props.district,
                  city: props.city ?? props.county,
                  state: props.state,
                  postcode: props.postcode,
                };
                const label = [props.name, props.district, props.city, props.state, props.postcode]
                  .filter(Boolean)
                  .join(', ');
                return {
                  ...extractAddressParts(addrLike, label),
                  lat,
                  lon,
                };
              });
          }
        } catch {
          mapped = [];
        }
      }

      // 3. OpenStreetMap Nominatim forward fallback
      if (mapped.length === 0) {
        try {
          const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&limit=5&q=${encodeURIComponent(query)}`;
          const res = await fetch(nominatimUrl, { headers: { Accept: 'application/json' } });
          if (res.ok) {
            const rows = (await res.json()) as NominatimResult[];
            if (Array.isArray(rows)) {
              mapped = rows.map((row) => ({
                ...extractAddressParts(row.address, row.display_name),
                lat: Number(row.lat),
                lon: Number(row.lon),
              }));
            }
          }
        } catch {
          // Handled cleanly below
        }
      }

      if (mapped.length === 0 && isPinQuery && fetchedOffices.length > 0) {
        const pinOnly = cleanPinMatch.slice(0, 6);
        mapped = fetchedOffices.slice(0, 3).map((office) => ({
          line2: office.Name,
          city: office.District,
          stateCode: matchStateCode(office.State),
          pincode: pinOnly,
          displayLabel: `${office.Name}, ${office.District}, ${office.State} - ${pinOnly}`,
        }));
      }

      setResults(mapped);
      if (mapped[0]) {
        setPinned(mapped[0]);
        if (mapped[0].lat !== undefined && mapped[0].lon !== undefined) {
          panMapTo(mapped[0].lat, mapped[0].lon, 15);
        }
      } else if (!isPinQuery) {
        setModalMsg({
          type: 'err',
          text: `No exact map match for "${query}". Try city + area name, tap the map directly, or paste a Google Maps link.`,
        });
      }
    } catch {
      setModalMsg({
        type: 'err',
        text: 'Could not reach map search right now. You can still tap the map directly.',
      });
    } finally {
      setSearching(false);
    }
  }

  async function selectPostOffice(office: PostOfficeItem, pinCode: string) {
    const baseResolved: ResolvedLocationAddress = {
      line2: office.Name,
      city: office.District,
      stateCode: matchStateCode(office.State),
      pincode: pinCode,
      displayLabel: `${office.Name}, ${office.District}, ${office.State} - ${pinCode}`,
    };
    setPinned(baseResolved);
    setModalMsg({
      type: 'ok',
      text: `Selected ${office.Name} (${pinCode}). Tap exact building on map or Confirm below.`,
    });

    try {
      const q = `${office.Name}, ${office.District}, ${office.State}, India`;
      let lat: number | undefined;
      let lon: number | undefined;

      try {
        const pRes = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`,
          { headers: { Accept: 'application/json' } },
        );
        if (pRes.ok) {
          const pJson = (await pRes.json()) as {
            features?: Array<{ geometry?: { coordinates?: [number, number] } }>;
          };
          const coords = pJson.features?.[0]?.geometry?.coordinates;
          if (Array.isArray(coords)) {
            lon = Number(coords[0]);
            lat = Number(coords[1]);
          }
        }
      } catch {
        // Fallback below
      }

      if (lat === undefined || lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=1&q=${encodeURIComponent(q)}`,
          { headers: { Accept: 'application/json' } },
        );
        const rows = (await res.json()) as NominatimResult[];
        if (rows?.[0]) {
          lat = Number(rows[0].lat);
          lon = Number(rows[0].lon);
        }
      }

      if (lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon)) {
        setPinned({ ...baseResolved, lat, lon });
        panMapTo(lat, lon, 16);
      }
    } catch {
      // Keep base India Post resolved address even if coordinates lookup fails
    }
  }

  async function applyGoogleMapsPaste() {
    setModalMsg(null);
    const parsed = parseGoogleMapsCoordinates(gmapPasteText);
    if (!parsed) {
      setModalMsg({
        type: 'err',
        text: 'Could not read coordinates. Paste a Google Maps URL with "@lat,lng" or enter "19.1383, 77.3210".',
      });
      return;
    }
    if (parsed.isShortLink) {
      setModalMsg({
        type: 'err',
        text: 'Short maps.app.goo.gl link detected — open it once in your browser and copy the full URL containing "@lat,lng".',
      });
      return;
    }

    panMapTo(parsed.lat, parsed.lon, 17);
    const resolved = await reverseGeocodeCoords(parsed.lat, parsed.lon);
    setPinned(resolved);
    setShowGmapPaste(false);
    setModalMsg({
      type: 'ok',
      text: `Pinned exact Google Maps location (${parsed.lat.toFixed(4)}, ${parsed.lon.toFixed(4)}).`,
    });
  }

  function openExternalGoogleMaps(lat?: number, lon?: number) {
    const query =
      lat !== undefined && lon !== undefined
        ? `${lat},${lon}`
        : [currentLine1.trim(), currentCity.trim(), currentPincode.trim()].filter(Boolean).join(', ') ||
          'Nanded, Maharashtra';
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    void Linking.openURL(url);
  }

  function handleOpenModal() {
    setModalMsg(null);
    const initialQuery = [currentPincode.trim() || currentCity.trim()]
      .filter(Boolean)
      .join(', ');
    if (!searchText && initialQuery) {
      setSearchText(initialQuery);
    }
    setModalOpen(true);
    const curPin = pinnedRef.current;
    if (curPin?.lat !== undefined && curPin?.lon !== undefined) {
      setTimeout(() => panMapTo(curPin.lat!, curPin.lon!, 16), 260);
    } else if (initialQuery && results.length === 0) {
      setTimeout(() => void runMapSearch(initialQuery), 220);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.btnRow}>
        <TouchableOpacity
          onPress={() => void detectCurrentLocation()}
          disabled={locating}
          style={styles.gpsBtn}
        >
          {locating ? (
            <ActivityIndicator size="small" color={COLORS.navy950} />
          ) : (
            <Ionicons name="locate" size={14} color={COLORS.navy950} />
          )}
          <Text style={styles.gpsBtnText}>
            {locating ? 'Locating...' : 'Use Current Location'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={handleOpenModal} style={styles.mapBtn}>
          <Ionicons name="pin" size={14} color={COLORS.gold400} />
          <Text style={styles.mapBtnText}>Pick Pin on Map</Text>
        </TouchableOpacity>
      </View>

      {serviceability ? (
        <View
          style={[
            styles.serviceBadge,
            serviceability.tone === 'express'
              ? styles.serviceExpress
              : serviceability.tone === 'warn'
                ? styles.serviceWarn
                : styles.serviceCourier,
          ]}
        >
          <Ionicons
            name={serviceability.tone === 'warn' ? 'alert-circle' : 'checkmark-circle'}
            size={14}
            color={
              serviceability.tone === 'express'
                ? COLORS.emerald700
                : serviceability.tone === 'warn'
                  ? COLORS.rose700
                  : COLORS.navy800
            }
          />
          <Text
            style={[
              styles.serviceText,
              {
                color:
                  serviceability.tone === 'express'
                    ? COLORS.emerald700
                    : serviceability.tone === 'warn'
                      ? COLORS.rose700
                      : COLORS.navy800,
              },
            ]}
          >
            {serviceability.text}
          </Text>
        </View>
      ) : null}

      {inlinePostOffices.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.inlineAreasRow}
        >
          <Text style={styles.inlineAreaPrefix}>Nearby Area:</Text>
          {inlinePostOffices.map((po, idx) => {
            const active = currentLine2.trim().toLowerCase() === po.Name.trim().toLowerCase();
            return (
              <TouchableOpacity
                key={`${po.Name}-${idx}`}
                onPress={() =>
                  onApplyAddress({
                    line2: po.Name,
                    city: po.District,
                    stateCode: matchStateCode(po.State),
                  })
                }
                style={[styles.inlineAreaChip, active && styles.inlineAreaChipActive]}
              >
                <Text
                  style={[
                    styles.inlineAreaText,
                    active && styles.inlineAreaTextActive,
                  ]}
                >
                  {po.Name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}

      {pinned?.lat !== undefined && pinned?.lon !== undefined ? (
        <View style={styles.pinSavedRow}>
          <Ionicons name="location" size={13} color={COLORS.emerald700} />
          <Text style={styles.pinSavedText}>
            GPS Pin attached ({pinned.lat.toFixed(4)}, {pinned.lon.toFixed(4)}) for doorstep delivery
          </Text>
        </View>
      ) : null}

      {statusMsg ? (
        <View
          style={[
            styles.statusBox,
            statusMsg.type === 'ok' ? styles.statusOk : styles.statusErr,
          ]}
        >
          <Text
            style={[
              styles.statusText,
              { color: statusMsg.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
            ]}
          >
            {statusMsg.text}
          </Text>
        </View>
      ) : null}

      {/* Interactive Pin-Drop Map, Pincode & Google Maps Link Modal */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>Pick Delivery Pin on Map</Text>
                <Text style={styles.modalSub}>
                  Tap map to drop pin, enter 6-digit pincode, or paste a Google Maps link
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={COLORS.white} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchBar}>
              <Ionicons name="search" size={16} color={COLORS.slate400} />
              <TextInput
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Enter 6-digit pincode or street / area..."
                placeholderTextColor={COLORS.slate400}
                onSubmitEditing={() => void runMapSearch()}
                style={[
                  styles.searchInput,
                  Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
                ]}
              />
              <TouchableOpacity
                onPress={() => void runMapSearch()}
                disabled={searching}
                style={styles.searchGoBtn}
              >
                <Text style={styles.searchGoText}>{searching ? '...' : 'Search'}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              {/* Layer + Google Maps quick toolbar */}
              <View style={styles.toolbarRow}>
                {Platform.OS === 'web' ? (
                  <View style={styles.layerSwitch}>
                    <TouchableOpacity
                      onPress={() => switchMapLayer('street')}
                      style={[
                        styles.layerPill,
                        mapLayer === 'street' && styles.layerPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.layerText,
                          mapLayer === 'street' && styles.layerTextActive,
                        ]}
                      >
                        Street
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => switchMapLayer('satellite')}
                      style={[
                        styles.layerPill,
                        mapLayer === 'satellite' && styles.layerPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.layerText,
                          mapLayer === 'satellite' && styles.layerTextActive,
                        ]}
                      >
                        Satellite
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                <TouchableOpacity
                  onPress={() => void detectCurrentLocation(true)}
                  disabled={locating}
                  style={styles.gmapToggleBtn}
                >
                  <Ionicons name="locate" size={13} color={COLORS.navy900} />
                  <Text style={styles.gmapToggleText}>
                    {locating ? 'Locating...' : 'GPS Pin'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowGmapPaste((v) => !v)}
                  style={styles.gmapToggleBtn}
                >
                  <Ionicons name="link" size={13} color={COLORS.navy900} />
                  <Text style={styles.gmapToggleText}>Paste Google Maps Link</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => openExternalGoogleMaps(pinned?.lat, pinned?.lon)}
                  style={styles.gmapLinkBtn}
                >
                  <Text style={styles.gmapLinkText}>Open Google Maps ↗</Text>
                </TouchableOpacity>
              </View>

              {showGmapPaste ? (
                <View style={styles.pasteBox}>
                  <Text style={styles.pasteHelp}>
                    Find your house in Google Maps → copy URL from address bar (with @lat,lng) → paste here:
                  </Text>
                  <View style={styles.pasteRow}>
                    <TextInput
                      value={gmapPasteText}
                      onChangeText={setGmapPasteText}
                      placeholder="https://maps.google.com/.../@19.1383,77.3210..."
                      placeholderTextColor={COLORS.slate400}
                      style={[
                        styles.pasteInput,
                        Platform.OS === 'web' && ({ outlineWidth: 0, outlineStyle: 'none' } as never),
                      ]}
                    />
                    <TouchableOpacity
                      onPress={() => void applyGoogleMapsPaste()}
                      style={styles.pasteApplyBtn}
                    >
                      <Text style={styles.pasteApplyText}>Pin</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {/* Interactive Leaflet Pin-Drop Map on Web */}
              {Platform.OS === 'web' ? (
                <View style={styles.mapFrameWrap}>
                  {React.createElement('iframe', {
                    ref: iframeRef,
                    srcDoc: leafletSrcDoc,
                    title: 'Interactive delivery location map',
                    style: {
                      width: '100%',
                      height: 235,
                      border: 'none',
                      display: 'block',
                    },
                  })}
                </View>
              ) : (
                <View style={styles.nativeCoordBox}>
                  <Ionicons name="location" size={24} color={COLORS.gold500} />
                  <Text style={styles.nativeCoordText}>
                    {pinned?.lat !== undefined && pinned?.lon !== undefined
                      ? `Pinned: ${pinned.lat.toFixed(5)}, ${pinned.lon.toFixed(5)}`
                      : 'Search pincode/area or paste a Google Maps link above'}
                  </Text>
                </View>
              )}

              {modalMsg ? (
                <View
                  style={[
                    styles.statusBox,
                    modalMsg.type === 'ok' ? styles.statusOk : styles.statusErr,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      { color: modalMsg.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
                    ]}
                  >
                    {modalMsg.text}
                  </Text>
                </View>
              ) : null}

              {/* India Post Locality Chips for searched pincode */}
              {postOffices.length > 0 ? (
                <View style={styles.resultsList}>
                  <Text style={styles.resultsHeading}>
                    Select Locality / Post Office ({searchText.replace(/\D/g, '').slice(0, 6)})
                  </Text>
                  <View style={styles.chipWrap}>
                    {postOffices.map((po, idx) => {
                      const active = pinned?.line2 === po.Name || pinned?.line1 === po.Name;
                      return (
                        <TouchableOpacity
                          key={`${po.Name}-${idx}`}
                          onPress={() =>
                            void selectPostOffice(po, searchText.replace(/\D/g, '').slice(0, 6))
                          }
                          style={[styles.poChip, active && styles.poChipActive]}
                        >
                          <Text style={[styles.poChipText, active && styles.poChipTextActive]}>
                            {po.Name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Matching Nominatim Suggestions */}
              {results.length > 0 ? (
                <View style={styles.resultsList}>
                  <Text style={styles.resultsHeading}>Search Suggestions</Text>
                  {results.map((item, idx) => {
                    const isPinned =
                      pinned?.displayLabel === item.displayLabel && pinned?.lat === item.lat;
                    return (
                      <TouchableOpacity
                        key={`${item.displayLabel ?? 'loc'}-${idx}`}
                        onPress={() => {
                          setPinned(item);
                          if (item.lat !== undefined && item.lon !== undefined) {
                            panMapTo(item.lat, item.lon, 16);
                          }
                        }}
                        style={[styles.resultRow, isPinned && styles.resultRowActive]}
                      >
                        <Ionicons
                          name={isPinned ? 'radio-button-on' : 'location-outline'}
                          size={16}
                          color={isPinned ? COLORS.gold600 : COLORS.slate500}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.resultTitle} numberOfLines={2}>
                            {item.displayLabel}
                          </Text>
                          <Text style={styles.resultMeta}>
                            {[item.city, item.pincode].filter(Boolean).join(' · ') || 'India'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}

              {/* Selected Pin Summary Card */}
              {pinned ? (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryTopRow}>
                    <Ionicons name="location" size={16} color={COLORS.gold600} />
                    <Text style={styles.summaryHeading}>
                      {reverseLoading ? 'Reading street details...' : 'Selected Address Preview'}
                    </Text>
                  </View>
                  <Text style={styles.summaryDetail}>
                    {[pinned.line1, pinned.line2, pinned.city, pinned.pincode]
                      .filter(Boolean)
                      .join(', ') ||
                      pinned.displayLabel ||
                      'Pin dropped'}
                  </Text>
                  {pinned.lat !== undefined && pinned.lon !== undefined ? (
                    <Text style={styles.summaryCoords}>
                      GPS: {pinned.lat.toFixed(5)}, {pinned.lon.toFixed(5)}
                    </Text>
                  ) : null}
                  <TouchableOpacity
                    onPress={() => {
                      onApplyAddress(pinned);
                      setStatusMsg({
                        type: 'ok',
                        text: `Updated address${pinned.city ? ` (${pinned.city}${pinned.pincode ? ` - ${pinned.pincode}` : ''})` : ''}. Add flat/house no. if needed.`,
                      });
                      setModalOpen(false);
                    }}
                    style={styles.confirmBtn}
                  >
                    <Text style={styles.confirmBtnText}>Confirm &amp; Update Address ✓</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 7 },
  btnRow: { flexDirection: 'row', gap: 8 },
  gpsBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.gold500,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  gpsBtnText: { fontSize: 11, fontWeight: '900', color: COLORS.navy950 },
  mapBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.navy900,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  mapBtnText: { fontSize: 11, fontWeight: '800', color: COLORS.gold400 },
  serviceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  serviceExpress: {
    backgroundColor: COLORS.emerald50,
    borderColor: COLORS.emerald700,
  },
  serviceCourier: {
    backgroundColor: COLORS.navy50,
    borderColor: COLORS.navy100,
  },
  serviceWarn: {
    backgroundColor: COLORS.rose50,
    borderColor: COLORS.rose700,
  },
  serviceText: { fontSize: 11, fontWeight: '700', flex: 1 },
  inlineAreasRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  inlineAreaPrefix: { fontSize: 10, fontWeight: '800', color: COLORS.slate500 },
  inlineAreaChip: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  inlineAreaChipActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.gold500,
  },
  inlineAreaText: { fontSize: 10, fontWeight: '700', color: COLORS.navy900 },
  inlineAreaTextActive: { color: COLORS.gold400 },
  pinSavedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 2,
  },
  pinSavedText: { fontSize: 10, fontWeight: '700', color: COLORS.emerald700 },
  statusBox: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  statusOk: { backgroundColor: COLORS.emerald50, borderColor: COLORS.emerald700 },
  statusErr: { backgroundColor: COLORS.rose50, borderColor: COLORS.rose700 },
  statusText: { fontSize: 11, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 19, 39, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  modalCard: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '90%',
    backgroundColor: COLORS.white,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalTitle: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  modalSub: { color: COLORS.gold400, fontSize: 11, marginTop: 1 },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.navy800,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 12,
    marginBottom: 8,
    height: 40,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingLeft: 10,
    paddingRight: 4,
    backgroundColor: COLORS.cream,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    fontSize: 12,
    color: COLORS.navy900,
  },
  searchGoBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  searchGoText: { color: COLORS.gold400, fontSize: 11, fontWeight: '800' },
  modalBody: { padding: 12, paddingTop: 0, gap: 9 },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  layerSwitch: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    overflow: 'hidden',
  },
  layerPill: { paddingHorizontal: 9, paddingVertical: 5, backgroundColor: COLORS.cream },
  layerPillActive: { backgroundColor: COLORS.navy900 },
  layerText: { fontSize: 10, fontWeight: '700', color: COLORS.slate700 },
  layerTextActive: { color: COLORS.gold400 },
  gmapToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold50,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  gmapToggleText: { fontSize: 10, fontWeight: '800', color: COLORS.navy900 },
  gmapLinkBtn: {
    marginLeft: 'auto',
    backgroundColor: COLORS.navy900,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  gmapLinkText: { color: COLORS.gold400, fontSize: 10, fontWeight: '800' },
  pasteBox: {
    backgroundColor: COLORS.cream,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    padding: 9,
    gap: 6,
  },
  pasteHelp: { fontSize: 10, color: COLORS.slate700, fontWeight: '600' },
  pasteRow: { flexDirection: 'row', gap: 6 },
  pasteInput: {
    flex: 1,
    minWidth: 0,
    height: 34,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 8,
    paddingHorizontal: 8,
    fontSize: 11,
    color: COLORS.navy900,
  },
  pasteApplyBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  pasteApplyText: { color: COLORS.navy950, fontSize: 11, fontWeight: '900' },
  mapFrameWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.navy100,
    backgroundColor: COLORS.navy50,
  },
  nativeCoordBox: {
    padding: 18,
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.navy900,
    borderRadius: 12,
  },
  nativeCoordText: { color: COLORS.gold400, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  resultsList: { gap: 6 },
  resultsHeading: { fontSize: 11, fontWeight: '800', color: COLORS.slate500 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  poChip: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  poChipActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.gold500,
  },
  poChipText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  poChipTextActive: { color: COLORS.gold400 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.white,
  },
  resultRowActive: { backgroundColor: COLORS.gold50, borderColor: COLORS.gold500 },
  resultTitle: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  resultMeta: { fontSize: 10, color: COLORS.slate500, marginTop: 2 },
  summaryCard: {
    backgroundColor: COLORS.navy50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gold500,
    padding: 10,
    gap: 4,
  },
  summaryTopRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  summaryHeading: { fontSize: 11, fontWeight: '800', color: COLORS.navy900 },
  summaryDetail: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  summaryCoords: { fontSize: 10, color: COLORS.slate500 },
  confirmBtn: {
    backgroundColor: COLORS.gold500,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 6,
  },
  confirmBtnText: { color: COLORS.navy950, fontSize: 13, fontWeight: '900' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  typeChip: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    backgroundColor: COLORS.cream,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  typeChipActive: {
    backgroundColor: COLORS.navy900,
    borderColor: COLORS.gold500,
  },
  typeChipText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  typeChipTextActive: { color: COLORS.gold400 },
});
