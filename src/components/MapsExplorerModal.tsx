import React, { useCallback, useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  requestGoogleMapsSearch,
  type GoogleMapsExplorerResult,
} from '../lib/aiClient';

interface MapsExplorerModalProps {
  open: boolean;
  onClose: () => void;
}

interface DiscoveredPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  googleMapsUri?: string;
}

const DEFAULT_CENTER = { lat: 28.6139, lng: 77.209 }; // New Delhi

interface InteractiveMapCanvasProps {
  center: { lat: number; lng: number };
  places: DiscoveredPlace[];
  selectedPlaceId: string | null;
  onSelectPlace: (id: string | null) => void;
  searchQueryTrigger: string;
  onPlacesFound: (found: DiscoveredPlace[]) => void;
  onSearchStatus: (loading: boolean, error: string | null) => void;
}

const InteractiveMapCanvas: React.FC<InteractiveMapCanvasProps> = ({
  center,
  places,
  selectedPlaceId,
  onSelectPlace,
  searchQueryTrigger,
  onPlacesFound,
  onSearchStatus,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  // Recenter smoothly when center changes
  useEffect(() => {
    if (map && center) {
      map.panTo(center);
    }
  }, [map, center]);

  // Modern Places API (New) Place.searchByText — never legacy PlacesService
  useEffect(() => {
    if (!searchQueryTrigger.trim() || !placesLib) return;
    let cancelled = false;

    const runSearch = async () => {
      onSearchStatus(true, null);
      try {
        const PlaceClass = (placesLib as unknown as {
          Place?: {
            searchByText: (req: Record<string, unknown>) => Promise<{
              places?: Array<{
                id?: string;
                displayName?: string;
                formattedAddress?: string;
                rating?: number;
                googleMapsURI?: string;
                location?: { lat: () => number; lng: () => number };
              }>;
            }>;
          };
        }).Place;

        if (!PlaceClass?.searchByText) {
          onSearchStatus(false, null);
          return;
        }

        const response = await PlaceClass.searchByText({
          textQuery: searchQueryTrigger.trim(),
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'googleMapsURI'],
          maxResultCount: 8,
        });

        if (cancelled) return;
        const results: DiscoveredPlace[] = (response.places || [])
          .filter((p) => p.location)
          .map((p, idx) => ({
            id: p.id || `place_${idx}`,
            name: String(p.displayName || 'Unnamed Place'),
            address: String(p.formattedAddress || ''),
            lat: p.location!.lat(),
            lng: p.location!.lng(),
            rating: typeof p.rating === 'number' ? p.rating : null,
            googleMapsUri: p.googleMapsURI || undefined,
          }));

        onPlacesFound(results);
        if (results.length > 0 && map) {
          map.panTo({ lat: results[0].lat, lng: results[0].lng });
          map.setZoom(13);
          onSelectPlace(results[0].id);
        }
        onSearchStatus(false, null);
      } catch (err) {
        if (!cancelled) {
          onSearchStatus(
            false,
            err instanceof Error ? err.message : 'Unable to search places on map.'
          );
        }
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [searchQueryTrigger, placesLib, map, onPlacesFound, onSearchStatus, onSelectPlace]);

  const activePlace = places.find((p) => p.id === selectedPlaceId) || null;

  return (
    <GoogleMap
      defaultCenter={center}
      defaultZoom={11}
      mapId="DEMO_MAP_ID"
      gestureHandling="greedy"
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className="w-full h-full min-h-[360px]"
    >
      {places.map((p, index) => (
        <AdvancedMarker
          key={p.id}
          position={{ lat: p.lat, lng: p.lng }}
          title={p.name}
          onClick={() => onSelectPlace(p.id)}
        >
          <Pin
            background={selectedPlaceId === p.id ? '#2E7BFF' : '#0F172A'}
            borderColor="#FFFFFF"
            glyphColor="#FFFFFF"
            glyph={String(index + 1)}
          />
        </AdvancedMarker>
      ))}

      {activePlace && (
        <InfoWindow
          position={{ lat: activePlace.lat, lng: activePlace.lng }}
          onCloseClick={() => onSelectPlace(null)}
        >
          <div className="max-w-[230px] p-1 text-slate-900 space-y-1">
            <div className="font-semibold text-sm leading-tight">{activePlace.name}</div>
            {activePlace.address && (
              <div className="text-xs text-slate-600 leading-snug">{activePlace.address}</div>
            )}
            <div className="flex items-center justify-between pt-1">
              {typeof activePlace.rating === 'number' && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  {activePlace.rating.toFixed(1)}
                </span>
              )}
              {activePlace.googleMapsUri && (
                <a
                  href={activePlace.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D64E8] hover:underline"
                >
                  <span>Open Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export const MapsExplorerModal: React.FC<MapsExplorerModalProps> = ({ open, onClose }) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [query, setQuery] = useState('');
  const [triggeredQuery, setTriggeredQuery] = useState('');
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [places, setPlaces] = useState<DiscoveredPlace[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [mapSearching, setMapSearching] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  // AI Maps Grounding response
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<GoogleMapsExplorerResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {},
      { timeout: 6000 }
    );
  };

  const handleSearchStatus = useCallback((loading: boolean, error: string | null) => {
    setMapSearching(loading);
    setMapError(error);
  }, []);

  const handleSubmitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (cleaned.length < 2) return;
    setTriggeredQuery(cleaned);
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await requestGoogleMapsSearch({
        query: cleaned,
        latitude: center.lat,
        longitude: center.lng,
      });
      setAiResult(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to fetch AI place insights.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="APEXNOVA Maps & Places Explorer"
    >
      <div className="w-full h-[100dvh] sm:h-[88dvh] sm:max-w-6xl flex flex-col sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#1C2742] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/14 text-[#1D64E8] dark:text-[#68A2FF] flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                APEXNOVA Maps &amp; Places Explorer
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#8E9FBE] truncate">
                Live interactive Google Maps + AI-grounded local discovery &amp; reviews
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLocateMe}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#141F3A]"
            >
              <Navigation className="w-3.5 h-3.5 text-[#2E7BFF]" />
              <span className="hidden sm:inline">My Location</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#141F3A]"
              aria-label="Close Maps Explorer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <form
          onSubmit={handleSubmitSearch}
          className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#090F1E] flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search places, cafes, coworking hubs, attractions (e.g., best specialty coffee near Connaught Place)"
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
            />
          </div>
          <button
            type="submit"
            disabled={query.trim().length < 2 || aiLoading}
            className="h-11 px-5 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
          >
            {aiLoading || mapSearching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Explore with AI</span>
          </button>
        </form>

        {/* Main Split Layout: Map Canvas + AI Grounding & Places List */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Interactive Map Canvas */}
          <div className="relative flex-1 min-h-[340px] lg:min-h-0 bg-slate-100 dark:bg-[#070C18]">
            {apiKey ? (
              <APIProvider apiKey={apiKey} libraries={['places']}>
                <InteractiveMapCanvas
                  center={center}
                  places={places}
                  selectedPlaceId={selectedPlaceId}
                  onSelectPlace={setSelectedPlaceId}
                  searchQueryTrigger={triggeredQuery}
                  onPlacesFound={setPlaces}
                  onSearchStatus={handleSearchStatus}
                />
              </APIProvider>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center space-y-2">
                <MapPin className="w-8 h-8 text-[#2E7BFF]" />
                <div className="text-sm font-semibold">Interactive Map Ready After Key Configuration</div>
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE] max-w-sm">
                  Set <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in your environment to render interactive pins. AI place insights on the right remain available.
                </p>
              </div>
            )}
            {mapError && (
              <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-amber-950/90 text-amber-100 border border-amber-500/40 px-3.5 py-2 text-xs">
                {mapError}
              </div>
            )}
          </div>

          {/* Right Intelligence & Places Panel */}
          <div className="w-full lg:w-[390px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-[#1C2742] overflow-y-auto p-4 space-y-4 bg-white dark:bg-[#0B1120]">
            {places.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-[#8E9FBE] uppercase tracking-wider">
                  Map Pins ({places.length})
                </div>
                <div className="space-y-2">
                  {places.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlaceId(p.id);
                        setCenter({ lat: p.lat, lng: p.lng });
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-colors ${
                        selectedPlaceId === p.id
                          ? 'border-[#2E7BFF] bg-[#2E7BFF]/10'
                          : 'border-slate-200 dark:border-[#1C2742] hover:bg-slate-50 dark:hover:bg-[#111B33]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-xs sm:text-sm leading-snug">
                          {idx + 1}. {p.name}
                        </div>
                        {typeof p.rating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-500 shrink-0 tabular-nums">
                            <Star className="w-3 h-3 fill-amber-500" />
                            {p.rating.toFixed(1)}
                          </span>
                        )}
                      </div>
                      {p.address && (
                        <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] mt-0.5 line-clamp-2">
                          {p.address}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#8E9FBE] uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-[#2E7BFF]" />
                <span>AI Place Guide</span>
              </div>

              {aiLoading && (
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] p-4 flex items-center gap-2.5 text-xs text-slate-500 dark:text-[#8E9FBE]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#2E7BFF]" />
                  <span>Analyzing real-world place data &amp; reviews…</span>
                </div>
              )}

              {aiError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-300">
                  {aiError}
                </div>
              )}

              {!aiLoading && !aiResult && !aiError && (
                <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-4 space-y-2">
                  <div className="text-xs font-semibold">Try asking:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Top tech coworking spaces in Bengaluru',
                      'Scenic weekend road trips from Mumbai',
                      'Quiet study cafes near Connaught Place',
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => setQuery(sample)}
                        className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] hover:border-[#2E7BFF] text-slate-700 dark:text-[#C5D2E8]"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {aiResult && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                    {aiResult.answer}
                  </div>
                  {aiResult.places.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-[#8E9FBE]">
                        Google Maps Verified Links
                      </div>
                      {aiResult.places.map((pl, idx) => (
                        <a
                          key={`${pl.uri}_${idx}`}
                          href={pl.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-[#1C2742] hover:border-[#2E7BFF] text-xs font-medium transition-colors"
                        >
                          <span className="truncate">{pl.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#2E7BFF] shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
