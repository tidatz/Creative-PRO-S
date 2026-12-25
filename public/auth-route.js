// Preserve the original community recovery, OAuth and native bridge route.
const params = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.slice(1));
if (['code','error','error_description','token_hash','type','access_token','refresh_token'].some(k=>params.has(k)||hash.has(k))) location.replace('/community.html'+location.search+location.hash);
