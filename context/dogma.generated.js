// GENERADO por scripts/sync-dogma.mjs desde el CV base (el dogma). No editar a mano:
// los cambios se pierden en la próxima sincronización. Para cambiar un dato, tocá el dogma.
export const dogmaHash = '0fca9b0a17b0';
export const dogmaContext = `
# Pedro Díaz
Desarrollador Full-Stack Senior · PHP · Laravel · TypeScript · SvelteKit · Integraciones de IA y pagos
Ubicación: La Plata, Buenos Aires, Argentina
Sitio: https://josepedrodiaz.com
LinkedIn: https://www.linkedin.com/in/josepedrodiaz
GitHub: https://github.com/josepedrodiaz

## Perfil profesional
Desarrollador full-stack con más de 15 años construyendo sitios y aplicaciones web en producción con PHP, Laravel, WordPress y JavaScript. En el frontend llevo diseños de Figma a interfaces responsive y accesibles (SCSS, JavaScript ES6+, WCAG AA), optimizadas para Core Web Vitals. En el backend desarrollo plugins a medida e integraciones: pasarelas de pago, HubSpot, Mailchimp, APIs REST, webhooks, OAuth y servicios de IA (OpenAI, Claude, Gemini, búsqueda vectorial).

Durante casi 5 años desarrollé en Radish Lab (Nueva York) plataformas para organizaciones como Clinton Foundation, (RED) y Women's Refugee Commission. En el Ministerio de Producción bonaerense fui uno de los 3 desarrolladores del sistema en Laravel que reemplazó la mesa de entradas manual de expedientes del ministerio, con validación de identidad y pagos, y construí por mi cuenta un administrador de formularios que triplicó el ritmo de altas. En ProZ.com trabajé sobre una plataforma de suscripción con 1,6 millones de usuarios en más de 200 países.

Hoy construyo y opero productos propios con TypeScript, SvelteKit y Supabase (PostgreSQL), con CI/CD en GitHub Actions, tests automatizados y deploy serverless en Vercel. Integro IA en proyectos reales: búsqueda semántica con embeddings, lectura de imágenes con modelos de visión y asistentes conversacionales. Trabajo de punta a punta, del relevamiento a producción, en español, inglés y portugués.

## Experiencia
### Freelance
Full-Stack Developer · Integraciones de IA · 2026-02 a presente
- Top Rated en [Upwork](https://www.upwork.com/freelancers/~010a217d92819171b3) (5.0, 100% de éxito) con clientes de EE.UU. y Reino Unido.
- Construí para un cliente el MVP de una web app mobile que lee una posición de ajedrez desde una foto y sugiere la mejor jugada: un modelo de visión (Gemini vía OpenRouter) reconoce el tablero y Stockfish, compilado a WebAssembly, hace el análisis en el navegador. (SvelteKit, TypeScript, Vercel)
- Armé un banco de evaluación en Python con fotos reales para medir la precisión del modelo de visión.
- Desarrollo plugins custom de WordPress y tiendas WooCommerce, incluidas farmacias online del Reino Unido.
- Uso a diario herramientas de desarrollo agéntico (Claude Code, Cline) en código de clientes en producción, incluidos proyectos para Reino Unido y un MVP con visión por computadora, y reviso y pruebo cada cambio antes de entregarlo.
- Implemento integraciones de IA (OpenAI, Claude), documento APIs y optimizo SEO en sitios en producción.

### Radish Lab
Full-Stack Developer · Brooklyn, NY (remoto) · 2021-04 a 2026-02
Agencia digital de Nueva York especializada en fundaciones y organizaciones de impacto.
- Desarrollé el rediseño de la plataforma digital de Clinton Foundation (WordPress, PHP, JavaScript), con accesibilidad WCAG AA y SEO.
- Desarrollé funcionalidades de la plataforma de (RED), la alianza global de salud, incluidos sus sistemas de donación.
- Migré el sitio de Women's Refugee Commission de Joomla a WordPress y reconstruí su biblioteca de recursos.
- Desarrollé temas de WordPress sobre Sage 10 (Roots), con plantillas Blade y Acorn, que lleva componentes de Laravel a WordPress.
- Trabajé los 5 años con diseños en Figma, que implementé en los temas de WordPress.
- Usé ACF, custom post types y taxonomías en todos los proyectos.
- Integré HubSpot y Mailchimp en sitios de WordPress.
- Optimicé Core Web Vitals midiendo con Lighthouse: compresión de scripts, lazy load de imágenes y caché con W3 Total Cache.
- Refactoricé código legacy, resolví incidentes y optimicé consultas en sitios con tráfico real.
- Trabajé a diario en inglés con equipos remotos de EE.UU., llevando varios proyectos en simultáneo.

### ProZ.com
Full-Stack Developer · La Plata, Argentina · Full-time · 2020-03 a 2021-04
La mayor comunidad mundial de traductores profesionales: 1,6 millones de usuarios en más de 200 países.
- Desarrollé nuevas funcionalidades en PHP y MySQL sobre una plataforma de suscripción en producción.
- Optimicé consultas y base de datos para acompañar el crecimiento de usuarios.
- Mantuve código legacy y resolví incidencias sin afectar a los usuarios activos.

### Ministerio de Producción de la Provincia de Buenos Aires
Full-Stack Developer · La Plata, Argentina · Part-time durante 2020 · 2019-03 a 2020-12
- Formé parte del equipo de 3 desarrolladores que construyó en Laravel el sistema de trámites digitales que reemplazó la mesa de entradas manual de expedientes del ministerio, integrado con RENAPER (validación de identidad), AFIP (hoy ARCA), GDEBA, pasarelas de pago y firma digital.
- Desarrollé e implementé por mi cuenta un administrador de formularios (alta, activación y monitoreo de uso), validado por el equipo legal, que reemplazó las altas manuales en base de datos: pasamos de 8 a 24 formularios nuevos por mes.
- Implementé control de acceso por rol y un modelo de datos con trazabilidad completa, en un entorno regulado.
- Los formularios guardaban el avance de cada paso para que el trámite se pudiera retomar. El procesamiento en segundo plano corría con colas y tareas programadas (cron), que configuré en muchas partes del sistema.
- Trabajé con un analista funcional, 2 project managers y un equipo legal que validaba el sistema; probé los trámites en los entornos de homologación y participé en los despliegues a producción.

### Optimous
Full-Stack Developer · 2018-01 a 2019-02
E-commerce a medida para clientes de EE.UU. y Canadá.
- Desarrollé tiendas WooCommerce y PrestaShop según los requerimientos de cada cliente.
- Realicé migraciones de bases de datos y maquetación con HTML, CSS3 y JavaScript.

## Proyectos propios
### Sereno — SaaS de monitoreo de cultivos por suscripción
[sereno.josepedrodiaz.com](https://sereno.josepedrodiaz.com)
Una etiqueta con QR en la maceta abre un tablero en vivo con el clima de la ubicación de la planta: VPD, riego recomendado, balance hídrico de 30 días y alertas.
- SvelteKit 2 / Svelte 5 con TypeScript strict. La lógica de negocio (cálculos climáticos y alertas) está aislada del framework y la base de datos, en funciones puras testeadas con Vitest.
- Cobro recurrente con Mercado Pago Suscripciones y un webhook que valida la firma de cada notificación.
- Supabase con escrituras solo del lado del servidor y login passwordless por código de email (Resend).
- Alertas programadas con cron de Vercel y notificaciones Web Push.
- Hice una auditoría de seguridad propia y la remediación: secretos comparados en tiempo constante, códigos OTP generados con CSPRNG y verificación atómica por RPC.

### Árboles Gigantes — juego de riego comunitario de árboles de plaza
[arboles.josepedrodiaz.com](https://arboles.josepedrodiaz.com) · [GitHub](https://github.com/josepedrodiaz/barriotrees)
PWA en la que los vecinos escanean el QR de un árbol, registran el riego y suman puntos. La sed de cada árbol se calcula con datos climáticos reales.
- SvelteKit PWA con Supabase: PostgreSQL con RLS y funciones RPC. La lógica anti-trampa vive en la base de datos.
- CI en cada pull request con GitHub Actions (lint, type-check, tests y build) y CD que aplica las migraciones a producción solo si pasan los tests.
- Tarea horaria en GitHub Actions que sincroniza el clima desde Open-Meteo.
- Autenticación con Google y enlace mágico. Disponible en producción; desarrollado junto a las comisiones vecinales de Plaza Gigante del Oeste (La Plata).

### Conductores LP — mapa colaborativo de servicios para conductores de apps
[conductoreslp.josepedrodiaz.com](https://conductoreslp.josepedrodiaz.com)
App para conductores del Gran La Plata. La primera sección es un mapa de estaciones de servicio con aspiradora a fichas, con el precio de la ficha y los minutos. Los datos los carga la gente sin crear cuenta y los revisa un administrador.
- SvelteKit 2 / Svelte 5, MapLibre GL sobre datos de OpenStreetMap, PostgreSQL en Neon y deploy en Vercel.
- Desarrollada con Claude Code.

### VectorPulse — plugin de búsqueda semántica para WordPress
- Indexa posts y taxonomías como embeddings de OpenAI y combina búsqueda semántica con búsqueda por palabras clave, con pesos ajustables.
- Tiene endpoint REST, shortcode con AJAX y caché de consultas.
- El código está validado con PHPStan y WordPress Coding Standards.

### Chatbot de IA de josepedrodiaz.com
API serverless en Vercel con historial de conversación, rate limiting y CORS.

## Habilidades
- Backend: PHP 8.x, Laravel (colas, tareas programadas), WordPress (plugins y temas custom, Elementor, ACF, custom post types, taxonomías), Sage 10 y Acorn (Roots), Blade, sitios multilingües (WPML, TranslatePress), seguridad en WordPress (Solid Security, ex iThemes Security; limpieza de malware y recuperación de sitios comprometidos), TypeScript/Node, Python, APIs REST y SOAP, webhooks, OAuth
- Inteligencia artificial: OpenAI, Claude, Gemini · embeddings y búsqueda vectorial · modelos de visión · desarrollo asistido por IA (Claude Code, Cline)
- Pagos e integraciones: Mercado Pago Suscripciones, pasarelas de pago, HubSpot, Mailchimp, validación de identidad, APIs de gobierno (RENAPER, AFIP/ARCA, GDEBA)
- E-commerce: WooCommerce, PrestaShop
- Bases de datos: MySQL/MariaDB (diseño y optimización de consultas), PostgreSQL/Supabase (RLS, funciones RPC, migraciones)
- Frontend: TypeScript, SvelteKit / Svelte 5, PWA (Web Push), MapLibre GL, JavaScript (ES6+), HTML5, CSS3/SCSS, diseño responsive, optimización de Core Web Vitals (Lighthouse, W3 Total Cache), implementación de diseños de Figma, internacionalización (i18n), accesibilidad WCAG AA
- Hosting, DNS y correo: Cloudways, Cloudflare, gestión de DNS (registros A, CNAME, MX y TXT, nameservers, redirecciones), autenticación de correo (SPF, DKIM, DMARC), Google Analytics, Google Tag Manager
- Calidad y DevOps: GitHub Actions (CI/CD), pull requests y code review, Vitest, Postman, PHPStan, PHPCS, Git, Jira, ClickUp, Vercel (serverless), Docker

## Experiencia previa
- El Misti Hostels, Río de Janeiro — IT Manager: plataforma de e-commerce y 11 sitios web de una marca con el 80% de sus ventas online. Programé herramientas a medida para la central de reservas y trabajé en los canales de venta por redes sociales y el SEO.
- Le Utopik — E-commerce Manager: tienda online de venta directa.
- Universia / Grupo Santander, Uruguay — IT Manager: puesta en producción del portal en la red internacional de universidades.
- Universidad de la República — Docente de desarrollo web: líder del archivo digital "Archivo de Prensa" con la Biblioteca Nacional.
- Amnistía Internacional, Uruguay — Web Manager: sitio y campañas de donación online.
- Bit Sistemas, Montevideo — Redactor técnico: escribí la ayuda del producto (documentación de usuario) del CRM que vendía la empresa.
- Revista barrial — Reseñas de libros: reseñas publicadas mientras terminaba la Licenciatura en Comunicación.

## Idiomas
**Español:** Nativo · **Inglés:** Fluido · **Portugués:** Fluido

## Educación
**Licenciatura en Ciencias de la Comunicación** – Universidad de la República (Uruguay)
`;
