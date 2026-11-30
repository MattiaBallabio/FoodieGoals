'use client';
import { useEffect, useRef, useState } from 'react';
import { directionsUrl, type MapResult } from '@/lib/restaurant-map';

function MapCanvas({ data, zip, radius }: { data: MapResult; zip: string; radius: number }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!data.center || !container.current) return;
    let disposed = false;
    let map: import('leaflet').Map | undefined;
    let observer: ResizeObserver | undefined;
    setError('');
    import('leaflet').then(L => {
      if (disposed || !container.current || !data.center) return;
      const point: [number, number] = [data.center.latitude, data.center.longitude];
      map = L.map(container.current, { scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView(point, radius === 5 ? 12 : radius === 10 ? 11 : 10);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      }).on('tileerror', () => { if (!disposed) setError('Some map tiles could not load. Restaurant links below still work.'); }).addTo(map);
      L.circle(point, { radius: radius * 1609.344, color: '#55584f', weight: 1, dashArray: '5 6', fillOpacity: 0.025 }).addTo(map);
      L.circleMarker(point, { radius: 7, color: '#fff', weight: 2, fillColor: '#17678b', fillOpacity: 1 })
        .bindTooltip(`ZIP ${zip} center`, { permanent: true, direction: 'top' }).addTo(map);
      data.branches.forEach((branch, index) => {
        const popup = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = branch.name;
        const address = document.createElement('p');
        address.textContent = branch.address;
        const link = document.createElement('a');
        link.href = directionsUrl(branch); link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.textContent = 'Directions in Google Maps ↗';
        popup.appendChild(name); popup.appendChild(address); popup.appendChild(link);
        L.marker([branch.latitude, branch.longitude], {
          riseOnHover: true,
          title: `${branch.name} — ${branch.address}`,
          alt: `${branch.name}, location ${index + 1}`,
          icon: L.divIcon({ className: 'restaurant-pin', html: `<span>${index + 1}</span>`, iconSize: [32, 38], iconAnchor: [16, 38] }),
        }).bindPopup(popup).addTo(map!);
      });
      observer = new ResizeObserver(() => map?.invalidateSize());
      observer.observe(container.current);
    }).catch(() => { if (!disposed) setError('The map could not load. Use the restaurant links below.'); });
    return () => { disposed = true; observer?.disconnect(); map?.remove(); };
  }, [data, zip, radius]);
  return <>
    <div className="restaurant-map-canvas" ref={container} role="region" aria-label={`Restaurant map centered on ZIP ${zip}`} />
    {error && <p role="status" className="hint">{error}</p>}
  </>;
}

export function RestaurantMap({ zip, radius, data }: { zip: string; radius: number; data: MapResult }) {
  return <section className="restaurant-map-panel" aria-labelledby="restaurant-map-title">
    <div className="map-heading"><div><h2 id="restaurant-map-title">Find a restaurant</h2>
      <p>Near ZIP {zip} · {radius}-mile radius from the ZIP center</p></div>
      <a target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: `${zip} USA` })}`}>Open area in Google Maps ↗</a>
    </div>
    {data.center && <MapCanvas data={data} zip={zip} radius={radius} />}
    {!!data.branches.length && <>
      <p className="hint">{data.branches.length} mapped locations for chains in the meal catalog. Zoom in to separate nearby pins, or use the address list below. Check the listed source for hours and meal availability before traveling.</p>
      <details className="map-location-list"><summary>Restaurant addresses & directions ({data.branches.length})</summary>
        <ol>{data.branches.map((branch, index) => <li key={branch.id}>
          <strong>{index + 1}. {branch.name}</strong><span>{branch.address}</span>
          <span>{branch.distance.toFixed(1)} miles from ZIP center · straight-line estimate</span>
          <a href={directionsUrl(branch)} target="_blank" rel="noopener noreferrer">Directions to {branch.name} in Google Maps ↗</a>
          <a href={branch.source} target="_blank" rel="noopener noreferrer">Check location source ↗</a>
        </li>)}</ol>
      </details>
    </>}
    <p className="hint map-credit">{data.branchSource === 'openstreetmap' ? 'Map and location data © ' : 'Map data © '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors (ODbL)</a>. {data.branchSource === 'directory' && <>Branch directory: <a href="https://www.alltheplaces.xyz/" target="_blank" rel="noopener noreferrer">All the Places</a> ({data.checked}). </>}ZIP centers: <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a> and Zippopotam.us. Map providers receive the requested area; Google Maps opens only when you follow a link.</p>
  </section>;
}
