import { afterEach, expect, it, vi } from 'vitest';
import { catalogImage } from '@/lib/catalog-image';
import { GET } from '@/app/api/catalog/media/[id]/route';
const id='a'.repeat(32);
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it('sizes only managed photos, preserving external and static sources',()=>{
 expect(catalogImage(`/api/catalog/media/${id}`,96)).toBe(`/api/catalog/media/${id}?w=96`);
 for(const src of ['https://example.test/photo.jpg','/images/hero.webp','/api/private/document'])expect(catalogImage(src,640)).toBe(src);
});
it('forwards only a bounded width and public conditional header, preserving 304',async()=>{
 vi.stubEnv('ADMIN_API_ORIGIN','http://private.test');
 const fetch=vi.fn().mockResolvedValue(new Response(null,{status:304,headers:{ETag:'"version"','Cache-Control':'public, max-age=300, must-revalidate'}}));
 vi.stubGlobal('fetch',fetch);
 const response=await GET(new Request(`http://local.test/api/catalog/media/${id}?w=96`,{headers:{'If-None-Match':'"version"',cookie:'PRIVATE',authorization:'PRIVATE'}}),{params:Promise.resolve({id})});
 expect(response.status).toBe(304);
 expect(response.headers.get('cache-control')).toBe('public, max-age=300, must-revalidate');
 const [url,options]=fetch.mock.calls[0];
 expect(String(url)).toBe(`http://private.test/internal/public-files/${id}?w=96`);
 expect(options.headers).toEqual({'If-None-Match':'"version"'});
 expect(options.cache).toBe('no-store');
});
it.each(['?w=9999','?w=96&w=640','?w=../private'])('rejects invalid media dimensions %s',async query=>{
 vi.stubEnv('ADMIN_API_ORIGIN','http://private.test');const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 expect((await GET(new Request(`http://local.test/api/catalog/media/${id}${query}`),{params:Promise.resolve({id})})).status).toBe(400);
 expect(fetch).not.toHaveBeenCalled();
});
