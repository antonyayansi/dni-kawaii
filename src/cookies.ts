export class CookieJar {
  private readonly cookies = new Map<string, string>();

  apply(response: Response) {
    const setCookies =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [response.headers.get("set-cookie")].filter(
            (value): value is string => Boolean(value),
          );

    for (const header of setCookies) {
      for (const part of splitSetCookie(header)) {
        const pair = part.split(";", 1)[0];
        if (!pair) continue;
        const eq = pair.indexOf("=");
        if (eq <= 0) continue;
        const name = pair.slice(0, eq).trim();
        const value = pair.slice(eq + 1).trim();
        if (!name || /^(Expires|Max-Age|Domain|Path|Secure|HttpOnly|SameSite)$/i.test(name)) {
          continue;
        }
        this.cookies.set(name, value);
      }
    }
  }

  header(): string {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
  }
}

function splitSetCookie(header: string): string[] {
  if (header.includes("\n")) {
    return header.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  }
  return [header];
}
