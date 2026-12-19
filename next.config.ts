import type { NextConfig } from 'next';
// Files in public/ have no content hash, so by default browsers revalidate every image on every
// visit. Images: reuse for a week and refresh in the background after that. Human Atlas is a
// build pinned to one upstream commit: hashed assets never change, models/learning data rarely.
const cache=(value:string)=>[{key:'Cache-Control',value}];
const images=cache('public, max-age=604800, stale-while-revalidate=2592000');
const config:NextConfig={allowedDevOrigins:['127.0.0.1'],async headers(){return [
 {source:'/announcement-sw.js',headers:[{key:'Cache-Control',value:'no-cache, no-store, must-revalidate'},{key:'Content-Type',value:'application/javascript; charset=utf-8'}]},
 {source:'/:file([^/]+\\.(?:webp|png|jpg|jpeg|svg))',headers:images},
 {source:'/:dir(gallery|racing|outfits|vehicles|facilities)/:path*',headers:images},
 {source:'/human-atlas/assets/:path*',headers:cache('public, max-age=31536000, immutable')},
 {source:'/human-atlas/:dir(models|learn)/:path*',headers:cache('public, max-age=2592000, stale-while-revalidate=2592000')},
]}};
export default config;
