// Typed client for the TOD Optimizer REST API.
// Real data only: on failure it throws (buffer/amenities) or returns an
// unavailable result (regions/geocode). It never fabricates numbers.

export type LatLng = { lat: number; lng: number };

export type BufferResponse = {
  buffer: GeoJSON.FeatureCollection;
  landuse: {
    available: boolean;
    source?: string;
    stats: { category: string; percent: number; area_km2: number }[];
    other_percent: number;
  };
  score: {
    available: boolean;
    score: number;
    grade: "A" | "B" | "C" | "D" | "F";
    components: { key: string; label: string; weight: number; value: number }[];
    recommendations: string[];
  };
};

export type AmenitiesResponse = {
  available: boolean;
  error?: string;
  categories: { key: string; label: string; count: number; present: boolean }[];
  needs_met: number;
  needs_total: number;
  points: { lat: number; lng: number; category: string; name: string }[];
};

export type RegionsResponse = {
  provinces: string[];
  regions: { province: string; name: string; lat: number; lng: number }[];
};

export type GeocodeResponse = {
  available: boolean;
  error?: string;
  results: { name: string; lat: number; lng: number }[];
};

async function detailOf(res: Response): Promise<string | null> {
  const body = await res.json().catch(() => null);
  return body?.detail ?? null;
}

export async function fetchBuffer(p: LatLng & { radius: number }): Promise<BufferResponse> {
  let res: Response;
  try {
    res = await fetch("/api/buffer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(p),
    });
  } catch {
    throw new Error("Could not reach the server. Is the backend running?");
  }
  if (!res.ok) throw new Error((await detailOf(res)) ?? `Analysis failed (${res.status}).`);
  return (await res.json()) as BufferResponse;
}

export async function fetchAmenities(p: LatLng & { radius: number }): Promise<AmenitiesResponse> {
  let res: Response;
  try {
    res = await fetch("/api/amenities", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(p),
    });
  } catch {
    throw new Error("Could not reach the server. Is the backend running?");
  }
  if (!res.ok) throw new Error((await detailOf(res)) ?? `Amenity lookup failed (${res.status}).`);
  // The backend returns 200 with available:false when OpenStreetMap is
  // unreachable; the panel renders that honestly.
  return (await res.json()) as AmenitiesResponse;
}

export async function fetchRegions(): Promise<RegionsResponse> {
  try {
    const res = await fetch("/api/regions");
    if (!res.ok) throw new Error();
    return (await res.json()) as RegionsResponse;
  } catch {
    return { provinces: [], regions: [] };
  }
}

export async function geocode(q: string): Promise<GeocodeResponse> {
  try {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    if (!res.ok) {
      return { available: false, error: "Place search failed.", results: [] };
    }
    return (await res.json()) as GeocodeResponse;
  } catch {
    return { available: false, error: "Could not reach the place search.", results: [] };
  }
}
