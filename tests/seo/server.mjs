import http from "node:http";

const stay = { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 };
const hotels = Array.from({ length: 370 }, (_, index) => ({
  id: `hotel-${index}`, version: 1, title: `هتل آزمون ${index}`, latin_title: "",
  scope: "domestic", country: "ایران", province: "هرمزگان", city: "کیش", district: "", address: "کیش",
  stars: 5, summary: "معرفی هتل", body: "توضیحات کامل هتل", image: "", alt: "", gallery: [],
  rules: "", refund_rules: "", amenities: "", check_in: "", check_out: "", local_charges: "",
  entry_requirements: "", passport_notes: "", reception_documents: "",
  rooms: [], tour_rates: index === 0 ? [] : [{ unused: "linked-rate".repeat(1000) }],
}));
http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const send = (body, status = 200) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (url.pathname === "/internal/public-magazine") return send({ items: [], nextCursor: null });
  if (url.pathname === "/internal/avina/tours") return send({ data: [] });
  if (url.pathname === "/internal/hotels") return send({ items: hotels, today: "2030-01-01", stay });
  if (url.pathname === "/internal/trains") return send({ offers: [], content: [], today: "2030-01-01", car_transport: false, default_months: 6 });
  if (url.pathname === "/internal/buses/catalog") return send({ offers: [], content: [] });
  if (url.pathname === "/internal/home-search/tour") return send({ items: [], today: "2030-01-01" });
  if (url.pathname === "/internal/home-search/hotel") return send({ items: [], today: "2030-01-01", stay });
  const profile = url.pathname.match(/^\/internal\/hotels\/(hotel-\d+)\/profile$/);
  if (profile) return send(hotels.find(hotel => hotel.id === profile[1]) || {}, hotels.some(hotel => hotel.id === profile[1]) ? 200 : 404);
  if (url.pathname === "/internal/catalog/hotels") return send({ items: hotels.map(hotel => ({ id: hotel.id, title: hotel.title, details: { scope: hotel.scope } })), fields: [] });
  if (url.pathname.startsWith("/internal/catalog/")) return send({ items: [], fields: [] });
  if (url.pathname.startsWith("/internal/search-boxes/")) return send({ enabled: true, hidden: [], version: 1 });
  send({});
}).listen(34681, "127.0.0.1");
