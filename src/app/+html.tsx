import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { palette } from '@/theme/tokens';

// The web document, rendered on the server for every request. headNodes carries each route's
// generateMetadata (title, Open Graph, Twitter) so shared links preview with a cover and title.
// The wall background is set here so there's no white flash before the app's styles load.
const background = `
body { background-color: ${palette.light.wall}; }
@media (prefers-color-scheme: dark) { body { background-color: ${palette.dark.wall}; } }
`;

export default function Root({ children }: PropsWithChildren) {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: background }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
