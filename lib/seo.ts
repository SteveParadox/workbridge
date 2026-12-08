import { company } from "@/lib/content";

// Match the permanent apex-to-www redirect configured in Vercel.
export const siteOrigin = "https://www.workbridgeconsultingng.com";
export const publicRoutes = ["/", "/about", "/services", "/request-staff", "/apply", "/contact", "/jobs"] as const;

export function canonicalUrl(path: (typeof publicRoutes)[number]): string {
  return new URL(path, siteOrigin).href;
}

export function businessJsonLd(): string {
  const home = canonicalUrl("/");
  const organizationId = home + "#organization";
  const primaryPhone = "+234" + company.phonePrimary.replace(/\D/g, "").replace(/^0/, "");
  const secondaryPhone = "+234" + company.phoneSecondary.replace(/\D/g, "").replace(/^0/, "");

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: company.name,
        alternateName: "WorkBridge",
        url: home,
        logo: new URL("/logo.jpg", siteOrigin).href,
        description: "Staffing, recruitment and workforce placement services for businesses in Nigeria.",
        telephone: primaryPhone,
        email: company.email,
        location: {
          "@type": "Place",
          name: company.location,
          address: {
            "@type": "PostalAddress",
            addressLocality: "Port Harcourt",
            addressRegion: "Rivers State",
            addressCountry: "NG"
          }
        },
        areaServed: { "@type": "Country", name: "Nigeria" },
        contactPoint: [primaryPhone, secondaryPhone].map((telephone) => ({
          "@type": "ContactPoint",
          contactType: "customer service",
          telephone,
          email: company.email,
          areaServed: "NG",
          url: canonicalUrl("/contact")
        }))
      },
      {
        "@type": "WebSite",
        "@id": home + "#website",
        url: home,
        name: company.name,
        alternateName: "WorkBridge",
        inLanguage: "en-NG",
        publisher: { "@id": organizationId }
      }
    ]
  };

  // Prevent inline JSON from being interpreted as HTML.
  return JSON.stringify(schema).replace(/</g, "\\u003c");
}
