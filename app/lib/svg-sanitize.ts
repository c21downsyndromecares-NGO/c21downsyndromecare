const dangerousElements = /<\s*(script|foreignObject|iframe|object|embed|animate|set|use)\b[\s\S]*?(<\s*\/\s*\1\s*>|\/\s*>)/gi;
const dangerousOpenTags = /<\s*\/?\s*(script|foreignObject|iframe|object|embed)\b[^>]*>/gi;
const eventHandlers = /\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const scriptUrls = /\s+(?:xlink:)?href\s*=\s*("\s*(?:javascript|data|https?):[^"]*"|'\s*(?:javascript|data|https?):[^']*')/gi;

// Conservative allow-by-removal sanitiser: strips active content and external references from an SVG before it is served.
export function sanitizeSvg(source: string): string {
  let svg = source.replace(/<\?xml[\s\S]*?\?>/gi, "").replace(/<!DOCTYPE[\s\S]*?>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  let previous = "";
  while (previous !== svg) {
    previous = svg;
    svg = svg.replace(dangerousElements, "").replace(dangerousOpenTags, "").replace(eventHandlers, "").replace(scriptUrls, "");
  }
  svg = svg.replace(/url\(\s*["']?\s*(?:javascript|data|https?):[^)]*\)/gi, "none");
  return svg.trim();
}

export function isSafeSvg(svg: string): boolean {
  return /^<svg[\s>]/i.test(svg) && !/<\s*(script|foreignObject|iframe|object|embed)\b/i.test(svg) && !/\son[a-z]+\s*=/i.test(svg)
    && !/(?:javascript|data):/i.test(svg);
}
