# Apon Bond homepage

## Layout

The page follows the brief’s six areas: header, image-left hero, service category carousel, service details, company information and booking, and footer. No wireframe attachment was available; the written section structure is the reference.

- **Desktop / 1440 px:** 1232 px maximum content width, horizontal navigation, two-column hero, four visible category cards, three service columns.
- **Tablet / 768 px:** 28 px page gutters, compact hamburger navigation, two-column hero, three visible categories, two service columns.
- **Mobile / 390 px:** 20 px page gutters, hamburger navigation, image-first stacked hero, touch-scroll categories, single-column services, full-width primary booking actions.
- Responsive breakpoints: 1200, 1000, and 640 px.

## Tokens and reusable patterns

- Primary: `#38BDF8`; deep blue: `#0284C7`; light blue: `#E0F2FE`; background: `#F0F9FF`.
- Text: `#0F172A`; secondary: `#64748B`; surface: `#FFFFFF`.
- Locally bundled variable Inter and Noto Sans Bengali.
- Shared logo, icon, and accessible dialog components.
- Consistent primary, outline, text, and icon button variants.
- Data-driven category and service cards.
- English/Bangla content switching updates the document language.
- Carousel supports automatic advancement, arrows, and native touch scrolling. Automatic movement pauses during interaction and respects reduced-motion preferences.
- Native modal dialogs provide keyboard focus containment and Escape dismissal.
- The Sun/Moon switch beside the language selector defaults to Light Mode. An explicit preference is saved under `apon-bond-theme` in localStorage and applied before first paint. Switching still works if browser storage is blocked.
- Semantic CSS variables define matching light and deep-navy palettes, glass surfaces, readable text, borders, and shadows without changing layout geometry.
- Selective glass surfaces use `blur(12px)` with restrained transparency on the header, category/service cards, floating care badge, login control, and booking CTA container.
- The top utility row is 52 px tall. Only the header wordmark receives the selected width/padding adjustment; the footer logo is unchanged. Only the selected header Call Us button is removed; footer phone contact remains.
- Login / Register is a 108 px control with a 15 px desktop label in locally bundled Konkhmer Sleokchher, with Noto Sans Bengali fallback. Its label font is subset to the English login text.

## Preview boundaries

Booking and account forms are interactive design previews only; they do not transmit or store personal information, create accounts, or place bookings. Contact numbers, full office address, legal policies, prices, and service claims require company verification before launch.

This project delivers a responsive React implementation, not an editable Figma Design file with frames or Auto Layout.
