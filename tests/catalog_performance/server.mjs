import http from "node:http";

let requests = [];
const pending = new Set();
const send = (res, data) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
};
const release = () => { for (const res of pending) send(res, { items: [], fields: [] }); pending.clear(); };
const server = http.createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/__requests") return send(res, requests);
  if (path === "/__reset") { release(); requests = []; return send(res, {}); }
  if (path === "/__release") { release(); return send(res, {}); }
  requests.push(path);
  if (path === "/internal/catalog/tours") {
    pending.add(res);
    res.on("close", () => pending.delete(res));
    return; // Controlled slow inventory: page navigation must not wait for it.
  }
  if (path === "/internal/home-search/tour") return send(res, { today: "2030-01-10", items: [
    { scope: "international", destination: "استانبول", origin: "تهران", carrier: "شرکت آزمون" },
  ] });
  if (path === "/internal/home-search/hotel") return send(res, { today: "2030-01-10",
    stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 }, items: [
      { scope: "international", city: "استانبول", country: "ترکیه", province: "" },
    ] });
  if (path === "/internal/hotels") return send(res, { items: [], today: "2030-01-10", stay: {} });
  if (path.startsWith("/internal/catalog/")) return send(res, { items: [], fields: [] });
  send(res, {});
});
server.listen(34571, "127.0.0.1");
