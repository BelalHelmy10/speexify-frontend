/**
 * app/robots.js
 * Controls how search engine crawlers access your site
 * Docs: https://nextjs.org/docs/app/api-reference/file-conventions/metadata/robots
 */

export default function robots() {
  const baseUrl = "https://speexify.com";
  const privatePaths = [
    "/api/",
    "/admin/",
    "/ar/admin/",
    "/dashboard/",
    "/ar/dashboard/",
    "/calendar/",
    "/ar/calendar/",
    "/teacher-availability",
    "/ar/teacher-availability",
    "/settings/",
    "/ar/settings/",
    "/classroom/",
    "/ar/classroom/",
    "/go/",
    "/lesson-maker",
    "/resources/",
    "/ar/lesson-maker",
    "/ar/resources/",
    "/assessment",
    "/ar/assessment",
    "/onboarding",
    "/ar/onboarding",
    "/needsanalysis",
    "/ar/needsanalysis",
    "/checkout/",
    "/ar/checkout/",
    "/payment/",
    "/ar/payment/",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privatePaths,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
