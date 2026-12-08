# Search indexing checklist

Production canonical host: https://www.workbridgeconsultingng.com (www, HTTPS).
Vercel permanently redirects the apex host to www. Keep sitemap URLs, canonical tags and structured data on www. Ensure public duplicate deployment hosts do not compete in search. Confirm all seven main sitemap URLs and open vacancy URLs return HTTP 200 without a noindex header.

## Google Search Console
1. Add the domain property workbridgeconsultingng.com and verify ownership using the DNS TXT record supplied by Google at the authoritative DNS provider. Alternatively use a URL-prefix property and set GOOGLE_SITE_VERIFICATION to the HTML meta-tag token in the production environment.
2. Redeploy if a verification environment variable was added. Do not commit real verification tokens.
3. Submit https://www.workbridgeconsultingng.com/sitemap.xml.
4. Inspect the homepage and other sitemap URLs, test live URLs, and request indexing as appropriate.
5. Review Page indexing and Google-selected canonical in URL Inspection. A sitemap or indexing request is not a guarantee of indexing.

## Bing Webmaster Tools
Verify ownership using DNS, import the verified Google Search Console property, or set BING_SITE_VERIFICATION to the supplied meta-tag token and redeploy. Submit the same sitemap and inspect URL status.

## Validation
Check the deployed HTML for one self-referential canonical per page and the homepage Organization and WebSite JSON-LD. Validate the markup with https://validator.schema.org/ and Google Rich Results Test. Business street address, opening hours, social profiles and reviews are omitted until verified. Organization markup does not guarantee rich results or a local listing.

Run npm ci, npm run typecheck and npm run build before publishing. Confirm the production site is accessible to crawlers.
