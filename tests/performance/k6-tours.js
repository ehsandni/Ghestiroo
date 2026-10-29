import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import execution from 'k6/execution';

const base = __ENV.PERF_BASE_URL || 'http://127.0.0.1:13333';
if (__ENV.STAGING_LOAD_TEST !== '1' || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) {
  throw new Error('This test requires an explicit staging opt-in and a loopback URL.');
}
const fixtures = new SharedArray('public tour cases', () => JSON.parse(open(__ENV.PERF_FIXTURE)).cases);
export const options = {
  stages: [{ duration: '30s', target: 50 }, { duration: '30s', target: 100 }, { duration: '30s', target: 250 }, { duration: '30s', target: 500 }, { duration: '120s', target: 500 }, { duration: '15s', target: 0 }],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{route:quote}': ['p(95)<1000'],
    'http_req_duration{route:configuration}': ['p(95)<1000'],
    'http_req_duration{route:quote,phase:500}': ['p(95)<1000'],
    'http_req_duration{route:configuration,phase:500}': ['p(95)<1000'],
    'http_req_failed{phase:500}': ['rate<0.01'],
    checks: ['rate>0.99'],
  },
  discardResponseBodies: true,
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};
function get(path, route, json = false) {
  const elapsed = Date.now() - execution.scenario.startTime;
  const phase = elapsed >= 120000 && elapsed < 240000 ? '500' : 'ramp';
  return http.get(base + path, { tags: { route, phase }, timeout: '15s', redirects: 0, responseType: json ? 'text' : 'none' });
}
export default function () {
  const item = fixtures[(__VU + __ITER) % fixtures.length];
  if (__ITER % 5 === 0) {
    const page = get('/tours/' + item.tour, 'tour-page', true);
    check(page, { 'tour renders': r => r.status === 200 && r.body.includes('id="choose-tour"') });
  }
  const config = get('/api/tours/' + item.tour + '/configuration', 'configuration', true);
  check(config, { 'configuration is valid': r => { try { return r.status === 200 && r.json('id') === item.tour && r.json('hotels').length > 0; } catch { return false; } } });
  const quote = get('/api/tours/' + item.tour + '/quote?' + item.query, 'quote', true);
  check(quote, { 'quote matches selected hotel': r => { try { return r.status === 200 && r.json('hotel.id') === item.rate && !!r.json('fingerprint') && !!r.json('settlement'); } catch { return false; } } });
  // Deliberately request origin media every visit: do not hide origin cost behind a simulated browser cache.
  for (const file of item.images.slice(0, 4)) {
    const image = get('/api/catalog/media/' + file, 'media');
    check(image, { 'image available': r => r.status === 200 });
  }
  sleep(2 + (__VU % 3));
}
