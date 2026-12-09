const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
if (basePath && !/^\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/.test(basePath)) throw new Error('NEXT_PUBLIC_BASE_PATH invalido');
export default {output:'export',basePath,trailingSlash:true,images:{unoptimized:true},poweredByHeader:false};
