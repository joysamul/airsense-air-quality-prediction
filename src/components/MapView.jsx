import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

function markerColor(aqi) {
  if (aqi == null) return '#82948a'
  if (aqi <= 50) return '#398663'
  if (aqi <= 100) return '#86a342'
  if (aqi <= 200) return '#d9a13b'
  if (aqi <= 300) return '#d77645'
  if (aqi <= 400) return '#975c81'
  return '#754345'
}

function MapBounds({ cities }) {
  const map = useMap()
  const points = cities.filter((city) => city.latitude != null && city.longitude != null)
  if (points.length) {
    const bounds = points.map((city) => [city.latitude, city.longitude])
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 5 })
  }
  return null
}

export default function MapView({ cities, selectedCity, onSelect }) {
  return (
    <div className="map-frame" aria-label="Map of historical air-quality readings across India">
      <MapContainer center={[22.7, 80.4]} zoom={4} minZoom={3} maxZoom={9} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapBounds cities={cities} />
        {cities.filter((city) => city.latitude != null && city.longitude != null).map((city) => (
          <CircleMarker
            key={city.city}
            center={[city.latitude, city.longitude]}
            radius={selectedCity === city.city ? 10 : 7}
            pathOptions={{
              color: '#ffffff',
              weight: selectedCity === city.city ? 3 : 2,
              fillColor: markerColor(city.aqi),
              fillOpacity: 0.94,
            }}
            eventHandlers={{ click: () => onSelect(city.city) }}
          >
            <Popup>
              <div className="map-popup">
                <strong>{city.city}</strong>
                <span>{city.aqi == null ? 'No AQI reading' : `AQI ${Math.round(city.aqi)} · ${city.category}`}</span>
                <small>{city.date ? `Historical reading · ${city.date}` : 'No date available'}</small>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
