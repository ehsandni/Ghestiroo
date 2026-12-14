type Layout = "search" | "cards" | "routes" | "detail" | "listing";

export function LoadingPlaceholder({ label, layout, service }: {
  label: string;
  layout: Layout;
  service?: string;
}) {
  const page = layout === "detail" || layout === "listing";
  return (
    <div role="status" className={page ? "load-preview load-page container" : "load-preview"} data-layout={layout} data-service={service}>
      <span className="load-label">{label}</span>
      {layout === "search" ? (
        <div className="load-fields" aria-hidden="true">
          <i /><i /><i /><i />
        </div>
      ) : layout === "detail" ? (
        <div className="load-detail" aria-hidden="true"><i /><i /><i /><i /></div>
      ) : (
        <div className="load-row" aria-hidden="true">
          {[0, 1, 2].map(n => <div key={n}><i /><i /><i /></div>)}
        </div>
      )}
    </div>
  );
}
