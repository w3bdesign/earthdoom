import Document, { Html, Head, Main, NextScript } from "next/document";

import type { DocumentContext } from "next/document";

/**
 * This is a React class that extends the Document class and sets some initial props for server-side rendering.
 * It also sets some meta tags for SEO and renders the Main component along with the NextScript component.
 */
class MyDocument extends Document {
  static async getInitialProps(ctx: DocumentContext) {
    const initialProps = await Document.getInitialProps(ctx);
    return { ...initialProps };
  }

  render = () => {
    return (
      <Html lang="en">
        <Head>
          <link
            rel="apple-touch-icon"
            sizes="180x180"
            href="/apple-touch-icon.png"
          />
          <link
            rel="icon"
            type="image/png"
            sizes="32x32"
            href="/favicon-32x32.png"
          />
          <link
            rel="icon"
            type="image/png"
            sizes="16x16"
            href="/favicon-16x16.png"
          />
          <link rel="manifest" href="/site.webmanifest" />
          <link rel="mask-icon" href="/safari-pinned-tab.svg" color="#4cc3f2" />
          <meta name="msapplication-TileColor" content="#0a0f16" />
          <meta name="theme-color" content="#0a0f16" />

          <meta property="og:title" content="Earth Doom - www.earthdoom.com" />
          <meta name="author" content="Daniel" />
          <meta property="og:locale" content="en_US" />
          <meta name="description" content="Earth Doom - www.earthdoom.com" />
          <meta
            property="og:description"
            content="Earth Doom - www.earthdoom.com"
          />

          <meta property="og:url" content="https://www.earthdoom.com" />
          <meta property="og:site_name" content="earthdoom.com" />
        </Head>
        <body>
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  };
}

export default MyDocument;
