const paths = {
  book: "M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14",
  plane: "m3 13 3 1 4-4-7-5 2-2 9 3 4-4q4-2 4 2l-5 5 3 10-2 2-5-8-4 4 1 4-2 1-3-5-4-2Z",
  meal: "M3 2v6q0 3 4 3t4-3V2M7 2v20M20 2q-5 3-5 11h5V2v20",
  hotel: "M4 22h16M6 22V2h12v20M9 6h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1m-5 8v-4h4v4",
  map: "m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2Zm6-2v15m8-12v15",
  file: "M5 2h14v20H5Zm4 5h6m-6 5h6m-6 5h3",
  star: "M12 2q1 9 10 10-9 1-10 10Q11 13 2 12 11 11 12 2Z",
  shield: "m12 2 9 4v6q-1 6-9 10-8-4-9-10V6Zm-4 10 3 3 5-6",
  download: "M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5",
  share: "M8 11l8-5M8 13l8 5M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0m0 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  calendar: "M3 5h18v16H3Zm5-3v6m8-6v6M3 11h18",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 2m0 3h.1",
  yes: "m5 12 5 5L20 6", no: "m6 6 12 12M6 18 18 6",
  down: "m6 9 6 6 6-6",
};
export type SymbolName = keyof typeof paths;
export function TourSymbol({name, size=17}:{name:SymbolName;size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={name==="star"?"currentColor":"none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
