import {useEffect,useRef} from 'react';
import L from 'leaflet';
import type {Stop} from './model';
import 'leaflet/dist/leaflet.css';
export default function RouteMap({stops}:{stops:Stop[]}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   const map=L.map(root.current!);
   const positions: L.LatLngTuple[]=[];
   const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
   tiles.once('tileerror',()=>root.current?.setAttribute('data-tile-error','true'));
   for(const stop of stops){
     if(stop.latitude===null||stop.longitude===null)continue;
     const point:L.LatLngTuple=[stop.latitude,stop.longitude];positions.push(point);
     const label=document.createElement('span');label.textContent=stop.name;
     L.circleMarker(point,{radius:7,color:'#064e3b',fillColor:'#10b981',fillOpacity:1}).addTo(map).bindTooltip(label);
   }
   L.polyline(positions,{color:'#064e3b',dashArray:'5 8'}).addTo(map);
   if(positions.length)map.fitBounds(L.latLngBounds(positions),{padding:[28,28],maxZoom:11});
   else map.setView([0,0],2);
   return ()=>{map.remove()};
 },[stops]);
 return <section className="card map-panel"><div ref={root} className="map" aria-label="Map of itinerary stops"/><p className="map-error notice">Map tiles are unavailable. Stop coordinates and the itinerary remain available.</p><p className="muted">Dashed lines show schematic connections between plotted stops. Use the itinerary for the full stop order.</p></section>;
}
