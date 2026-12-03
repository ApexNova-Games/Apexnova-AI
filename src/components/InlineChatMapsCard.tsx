import React, { useEffect, useState } from 'react';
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
  Star,
} from 'lucide-react';
import type { ChatMapsPlace } from '../types/apex';

interface InlineChatMapsCardProps {
  query: string;
  groundedPlaces?: ChatMapsPlace[];
  onOpenFullExplorer?: () => void;
}

interface ResolvedMapPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number | null;
  googleMapsUri?: string;
}

const DEFAULT_CENTER = { lat: 28.6139, lng: 77.209 };

const InlineInteractiveMap: React.FC<{
  query: string;
  places: ResolvedMapPlace[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onResolved: (found: ResolvedMapPlace[]) => void;
  onLoadingChange: (loading: boolean) => void;
}> = ({ query, places, selectedId, onSelect, onResolved, onLoadingChange }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  useEffect(() => {
    if (!query.trim() || !placesLib) return;
    let cancelled = false;

    const searchPlaces = async () => {
      onLoadingChange(true);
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
          onLoadingChange(false);
          return;
        }

        const res = await PlaceClass.searchByText({
          textQuery: query.trim(),
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'googleMapsURI'],
          maxResultCount: 6,
        });

        if (cancelled) return;
        const found: ResolvedMapPlace[] = (res.places || [])
          .filter((p) => p.location)
          .map((p, idx) => ({
            id: p.id || `inline_place_${idx}`,
            name: String(p.displayName || 'Location'),
            address: String(p.formattedAddress || ''),
            lat: p.location!.lat(),
            lng: p.location!.lng(),
            rating: typeof p.rating === 'number' ? p.rating : null,
            googleMapsUri: p.googleMapsURI || undefined,
          }));

        onResolved(found);
        if (found.length > 0 && map) {
          map.panTo({ lat: found[0].lat, lng: found[0].lng });
          map.setZoom(13);
          onSelect(found[0].id);
        }
      } catch {
        // Grounded places fallback remains visible below the map
      } finally {
        if (!cancelled) onLoadingChange(false);
      }
    };

    void searchPlaces();
    return () => {
      cancelled = true;
    };
  }, [query, placesLib, map, onResolved, onSelect, onLoadingChange]);

  const activePlace = places.find((p) => p.id === selectedId) || null;

  return (
    <GoogleMap
      defaultCenter={DEFAULT_CENTER}
      defaultZoom={11}
      mapId="DEMO_MAP_ID"
      gestureHandling="greedy"
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className="w-full h-full"
    >
      {places.map((p, idx) => (
        <AdvancedMarker
          key={p.id}
          position={{ lat: p.lat, lng: p.lng }}
          title={p.name}
          onClick={() => onSelect(p.id)}
        >
          <Pin
            background={selectedId === p.id ? '#EC4899' : '#6366F1'}
            borderColor="#FFFFFF"
            glyphColor="#FFFFFF"
            glyph={String(idx + 1)}
          />
        </AdvancedMarker>
      ))}

      {activePlace && (
        <InfoWindow
          position={{ lat: activePlace.lat, lng: activePlace.lng }}
          onCloseClick={() => onSelect(null)}
        >
          <div className="max-w-[220px] p-1 text-slate-900 space-y-1">
            <div className="font-semibold text-xs leading-tight">{activePlace.name}</div>
            {activePlace.address && (
              <div className="text-[11px] text-slate-600 leading-snug">{activePlace.address}</div>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              {typeof activePlace.rating === 'number' && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-600">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                  {activePlace.rating.toFixed(1)}
                </span>
              )}
              <a
                href={
                  activePlace.googleMapsUri ||
                  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    `${activePlace.lat},${activePlace.lng}`
                  )}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                <Navigation className="w-3 h-3" />
                Directions
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export const InlineChatMapsCard: React.FC<InlineChatMapsCardProps> = ({
  query,
  groundedPlaces = [],
  onOpenFullExplorer,
}) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [resolvedPlaces, setResolvedPlaces] = useState<ResolvedMapPlace[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const directionsFallbackUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query
  )}`;

  return (
    <div className="mt-3 rounded-2xl border border-indigo-200/80 dark:border-indigo-500/30 bg-white/95 dark:bg-[#0D1328]/95 overflow-hidden shadow-lg shadow-indigo-500/10">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-gradient-to-r from-blue-600/10 via-purple-600/10 to-pink-600/10 border-b border-indigo-200/60 dark:border-indigo-500/20">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Compass className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                Google Maps Live
              </span>
              {loading && (
                <Loader2 className="w-3 h-3 animate-spin text-purple-500 shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px] sm:max-w-[380px]">
              {query}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <a
            href={directionsFallbackUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-purple-400 transition-colors"
          >
            <Navigation className="w-3 h-3 text-purple-500" />
            Open Maps
          </a>
          {onOpenFullExplorer && (
            <button
              type="button"
              onClick={onOpenFullExplorer}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 hover:opacity-95 transition-opacity"
            >
              <MapPin className="w-3 h-3" />
              Full Explorer
            </button>
          )}
        </div>
      </div>

      {/* Interactive Map Canvas */}
      {apiKey && (
        <div className="w-full h-[250px] sm:h-[290px] bg-slate-100 dark:bg-slate-950 relative">
          <APIProvider apiKey={apiKey} language="en" region="IN">
            <InlineInteractiveMap
              query={query}
              places={resolvedPlaces}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onResolved={setResolvedPlaces}
              onLoadingChange={setLoading}
            />
          </APIProvider>
        </div>
      )}

      {/* Interactive Place Chips (from Places API New or AI Maps Grounding) */}
      {(resolvedPlaces.length > 0 || groundedPlaces.length > 0) && (
        <div className="p-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {resolvedPlaces.slice(0, 6).map((p, idx) => {
              const active = selectedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-all text-left ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 text-white border-transparent shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-purple-400'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                      active ? 'bg-white/20 text-white' : 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="truncate max-w-[160px]">{p.name}</span>
                  {typeof p.rating === 'number' && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] opacity-90">
                      <Star className="w-2.5 h-2.5 fill-current" />
                      {p.rating.toFixed(1)}
                    </span>
                  )}
                </button>
              );
            })}

            {resolvedPlaces.length === 0 &&
              groundedPlaces.slice(0, 6).map((gp, idx) => (
                <a
                  key={`${gp.title}-${idx}`}
                  href={
                    gp.uri ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(gp.title)}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-purple-400 transition-colors"
                >
                  <MapPin className="w-3 h-3 text-pink-500 shrink-0" />
                  <span className="truncate max-w-[180px]">{gp.title}</span>
                  <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                </a>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
