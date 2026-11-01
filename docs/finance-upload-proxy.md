# Passenger document uploads behind Nginx

The finance bridge accepts a 10 MiB request, with each individual document limited
to 8 MiB. Nginx's default 1 MiB request limit previously returned HTML 413 before
the authenticated application received the upload. Server logs on 2026-10-27
confirmed this for passenger uploads between 1.6 and 2.2 MB.

Set `client_max_body_size 10m` on `/api/finance/` in the Ghestiroo HTTPS server
block. Keep its proxy headers identical to the main application location. Return
JSON with status 413 for requests above this limit. Back up the active Nginx
configuration, run `nginx -t`, and reload only after successful validation.

The browser checks individual and combined document sizes and preserves form
values after a failed upload. The bridge normalizes non-JSON upstream failures;
the browser also handles HTML errors from proxies outside the application.
