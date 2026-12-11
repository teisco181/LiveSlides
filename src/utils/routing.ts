export type AppRoute =
  | { view: 'home'; joinCode?: string }
  | { view: 'editor'; presentationId: string }
  | { view: 'host'; code: string }
  | { view: 'play'; code: string };

export function parseRoute(loc: Location = window.location): AppRoute {
  const params = new URLSearchParams(loc.search);
  const joinParam = params.get('join');
  const path = loc.pathname.replace(/\/+$/, '') || '/';

  if (path.startsWith('/editor/')) {
    const id = path.slice('/editor/'.length);
    if (id) return { view: 'editor', presentationId: id };
  }
  if (path.startsWith('/host/')) {
    const code = path.slice('/host/'.length);
    if (/^[0-9]{6}$/.test(code)) return { view: 'host', code };
  }
  if (path.startsWith('/play/')) {
    const code = path.slice('/play/'.length);
    if (/^[0-9]{6}$/.test(code)) return { view: 'play', code };
  }
  if (joinParam && /^[0-9]{6}$/.test(joinParam)) {
    return { view: 'home', joinCode: joinParam };
  }
  return { view: 'home' };
}

export function navigateTo(path: string) {
  if (window.location.pathname + window.location.search === path) return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
