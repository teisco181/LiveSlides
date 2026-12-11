export type AppRoute =
  | { view: 'home'; joinCode?: string }
  | { view: 'editor'; presentationId: string }
  | { view: 'host'; code: string }
  | { view: 'play'; code: string };

function matchAppPath(rawPath: string): AppRoute | null {
  const cleanPath = rawPath.split('?')[0].replace(/\/+$/, '');
  const editorMatch = cleanPath.match(/(?:^|\/)editor\/([^/?#]+)$/);
  if (editorMatch?.[1]) {
    return { view: 'editor', presentationId: decodeURIComponent(editorMatch[1]) };
  }
  const hostMatch = cleanPath.match(/(?:^|\/)host\/([0-9]{6})$/);
  if (hostMatch?.[1]) {
    return { view: 'host', code: hostMatch[1] };
  }
  const playMatch = cleanPath.match(/(?:^|\/)play\/([0-9]{6})$/);
  if (playMatch?.[1]) {
    return { view: 'play', code: playMatch[1] };
  }
  return null;
}

export function parseRoute(loc: Location = window.location): AppRoute {
  const hashRaw = (loc.hash || '').replace(/^#/, '');
  if (hashRaw) {
    const hashRoute = matchAppPath(hashRaw);
    if (hashRoute) return hashRoute;
    const hashQueryIdx = hashRaw.indexOf('?');
    if (hashQueryIdx >= 0) {
      const hashJoin = new URLSearchParams(hashRaw.slice(hashQueryIdx)).get('join');
      if (hashJoin && /^[0-9]{6}$/.test(hashJoin)) {
        return { view: 'home', joinCode: hashJoin };
      }
    }
  }

  const pathRoute = matchAppPath(loc.pathname || '/');
  if (pathRoute) return pathRoute;

  const params = new URLSearchParams(loc.search);
  const joinParam = params.get('join');
  if (joinParam && /^[0-9]{6}$/.test(joinParam)) {
    return { view: 'home', joinCode: joinParam };
  }

  return { view: 'home' };
}

export function navigateTo(path: string) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const basePath = window.location.pathname || '/';
  const targetUrl = normalized === '/' ? basePath : `${basePath}#${normalized}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (currentUrl === targetUrl) return;
  window.history.pushState({}, '', targetUrl);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function buildJoinUrl(code: string): string {
  const url = new URL(window.location.href);
  url.hash = '';
  url.search = `?join=${code}`;
  return url.toString();
}
