/**
 * The two pages a client address shows instead of the app. Self-contained HTML written by the
 * proxy: no product name, no script, no sign-in form and no further request.
 */
function plainPage(title: string, message: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="icon" href="data:,">
<title>${title}</title>
<style>
:root { color-scheme: light dark; }
body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px; text-align: center; font-family: system-ui, sans-serif; background: Canvas; color: CanvasText; }
h1 { font-size: 1.25rem; margin: 0 0 8px; }
p { margin: 0; }
</style>
</head>
<body>
<main>
<h1>${title}</h1>
<p>${message}</p>
</main>
</body>
</html>`;
}

export const NOT_SET_UP_PAGE = plainPage(
  "This address isn't set up",
  "Check the address, or ask the person who gave it to you.",
);

export const UNAVAILABLE_PAGE = plainPage(
  "This page couldn't load",
  "Something went wrong on our side. Try again in a moment.",
);
