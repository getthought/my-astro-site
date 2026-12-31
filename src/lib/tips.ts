// Gabe's Ko-fi page, such as https://ko-fi.com/name. While it's empty, the live site shows no tip links
// and the privacy page doesn't mention tips. When it's filled in, change that page's "Last updated" date too.
const kofiPage = '';

// Cloudflare's preview builds show the links anyway, going to Ko-fi's own front page.
const branch = process.env.WORKERS_CI_BRANCH;
const isPreview = !!branch && branch !== 'main';

export const tipLink = kofiPage || (isPreview ? 'https://ko-fi.com/' : undefined);
